"""Build the site and push gallery changes to main, from a private checkout.

The script never commits in the repo folder you work in. It keeps its own checkout of
main (a git worktree under ~/Library/Application Support/brianvoit-photo-sync/site),
resets it to the latest main at the start of every run, and pushes from there.
"""

from __future__ import annotations

import hashlib
import logging
import shutil
import subprocess
from pathlib import Path

from .config import CONTENT_SUBDIR, REPO_DIR, Config

log = logging.getLogger("photo-sync")

GALLERY_FILES = f"{CONTENT_SUBDIR.as_posix()}/*/photos.json"


class PublishError(Exception):
    pass


def _run(cmd: list[str], cwd: Path, what: str) -> str:
    proc = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True)
    if proc.returncode != 0:
        tail = "\n".join((proc.stdout + proc.stderr).strip().splitlines()[-40:])
        raise PublishError(f"{what} failed:\n{tail}")
    return proc.stdout


class Publisher:
    def __init__(self, cfg: Config, repo: Path = REPO_DIR):
        self.cfg = cfg
        self.repo = repo
        self.tree = cfg.worktree
        self.upstream = f"{cfg.git_remote}/{cfg.git_branch}"

    def git(self, *args: str, cwd: Path | None = None) -> str:
        return _run(["git", *args], cwd or self.tree, f"git {args[0]}")

    def prepare(self) -> Path:
        """Bring the private checkout to the latest main. Returns its gallery folder."""
        self.git("fetch", "--quiet", self.cfg.git_remote, self.cfg.git_branch, cwd=self.repo)
        if not (self.tree / ".git").exists():
            shutil.rmtree(self.tree, ignore_errors=True)
            self.tree.parent.mkdir(parents=True, exist_ok=True)
            self.git("worktree", "prune", cwd=self.repo)
            self.git("worktree", "add", "--detach", str(self.tree), self.upstream, cwd=self.repo)
        else:
            self.git("checkout", "--quiet", "--detach", "--force", self.upstream)
            self.git("reset", "--quiet", "--hard", self.upstream)
            self.git("clean", "--quiet", "-fd")
        return self.tree / CONTENT_SUBDIR

    def _install(self) -> None:
        """npm ci, but only when package-lock.json changed since the last install."""
        lock = hashlib.sha256((self.tree / "package-lock.json").read_bytes()).hexdigest()
        marker = self.tree / "node_modules" / ".photo-sync-lock"
        if marker.exists() and marker.read_text() == lock:
            return
        log.info("Installing the site's dependencies (first run or package-lock.json changed)...")
        _run(["npm", "ci", "--no-audit", "--no-fund"], self.tree, "npm ci")
        marker.write_text(lock)

    def build(self) -> None:
        self._install()
        log.info("Building the site to check the new galleries...")
        _run(["npm", "run", "build"], self.tree, "The site build")

    def commit_and_push(self, summary: list[str]) -> bool:
        # Only the gallery files the script writes; nothing else in the checkout is committed.
        if not list(self.tree.glob(GALLERY_FILES)):
            return False
        self.git("add", "--all", "--", GALLERY_FILES)
        staged = subprocess.run(["git", "diff", "--cached", "--quiet"], cwd=self.tree).returncode
        if staged == 0:
            return False
        subject = "Photos: " + "; ".join(summary)
        if len(subject) > 72:
            subject = f"Photos: sync {len(summary)} galleries"
        body = "\n".join(f"- {line}" for line in summary)
        self.git("commit", "--quiet", "-m", subject, "-m", f"{body}\n\nPublished by photo-sync from Apple Photos.")
        try:
            self.git("push", "--quiet", self.cfg.git_remote, f"HEAD:refs/heads/{self.cfg.git_branch}")
        except PublishError as err:
            raise PublishError(f"{err}\nNothing went live. The next run starts again from the latest main.") from err
        return True
