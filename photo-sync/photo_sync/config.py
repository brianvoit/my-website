"""Settings, read from photo-sync/.env (never committed)."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

PACKAGE_DIR = Path(__file__).resolve().parent
SYNC_DIR = PACKAGE_DIR.parent  # photo-sync/
REPO_DIR = SYNC_DIR.parent  # the website repo
CONTENT_SUBDIR = Path("src/content/photography")

load_dotenv(SYNC_DIR / ".env")


class ConfigError(Exception):
    pass


def _env(name: str, default: str = "") -> str:
    return os.environ.get(name, default).strip()


@dataclass(frozen=True)
class Config:
    folder: str
    base_url: str
    r2_account_id: str
    r2_access_key_id: str
    r2_secret_access_key: str
    r2_bucket: str
    git_remote: str
    git_branch: str
    home: Path  # the script's own working space, outside the repo

    @staticmethod
    def load() -> "Config":
        home = Path(_env("PHOTO_SYNC_HOME") or "~/Library/Application Support/brianvoit-photo-sync")
        return Config(
            folder=_env("PHOTOS_FOLDER", "Website"),
            base_url=_env("PHOTOS_BASE_URL", "https://photos.brianvoit.com").rstrip("/"),
            r2_account_id=_env("R2_ACCOUNT_ID"),
            r2_access_key_id=_env("R2_ACCESS_KEY_ID"),
            r2_secret_access_key=_env("R2_SECRET_ACCESS_KEY"),
            r2_bucket=_env("R2_BUCKET", "brianvoit-photos"),
            git_remote=_env("GIT_REMOTE", "origin"),
            git_branch=_env("GIT_BRANCH", "main"),
            home=home.expanduser(),
        )

    def require_r2(self) -> None:
        missing = [
            name
            for name, value in [
                ("R2_ACCOUNT_ID", self.r2_account_id),
                ("R2_ACCESS_KEY_ID", self.r2_access_key_id),
                ("R2_SECRET_ACCESS_KEY", self.r2_secret_access_key),
            ]
            if not value
        ]
        if missing:
            raise ConfigError(
                f"Missing {', '.join(missing)} in {SYNC_DIR / '.env'}. "
                "Copy .env.example to .env and fill in the R2 token (see README)."
            )

    @property
    def worktree(self) -> Path:
        """A private checkout of main that the script commits from, so it never
        touches whatever you have checked out in the repo yourself."""
        return self.home / "site"

    @property
    def lock_file(self) -> Path:
        return self.home / "sync.lock"

    @property
    def export_dir(self) -> Path:
        return self.home / "exports"
