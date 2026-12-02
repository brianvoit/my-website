"""The git side: a private checkout of main, committing only gallery files, pushing.

Uses throwaway repositories in a temp folder, never the real repo or GitHub.
"""

import subprocess
from pathlib import Path

import pytest

from photo_sync.config import CONTENT_SUBDIR, Config
from photo_sync.publish import Publisher, PublishError


def git(cwd: Path, *args: str) -> str:
    return subprocess.run(["git", *args], cwd=cwd, check=True, capture_output=True, text=True).stdout.strip()


@pytest.fixture(autouse=True)
def git_identity(monkeypatch):
    for key in ("AUTHOR", "COMMITTER"):
        monkeypatch.setenv(f"GIT_{key}_NAME", "Test")
        monkeypatch.setenv(f"GIT_{key}_EMAIL", "test@example.com")


@pytest.fixture
def repos(tmp_path):
    """A 'GitHub' bare repo with one commit on main, and your working clone of it."""
    remote = tmp_path / "remote.git"
    git(tmp_path, "init", "--quiet", "--bare", "--initial-branch=main", str(remote))
    mine = tmp_path / "mine"
    git(tmp_path, "clone", "--quiet", str(remote), str(mine))
    (mine / CONTENT_SUBDIR / "lake").mkdir(parents=True)
    (mine / CONTENT_SUBDIR / "lake" / "index.md").write_text("intro\n")
    (mine / "README.md").write_text("site\n")
    git(mine, "add", ".")
    git(mine, "commit", "--quiet", "-m", "start")
    git(mine, "push", "--quiet", "origin", "HEAD:main")
    return remote, mine


def publisher(tmp_path: Path, mine: Path) -> Publisher:
    cfg = Config("Website", "https://photos.example.com", "", "", "", "b", "origin", "main", tmp_path / "home")
    return Publisher(cfg, repo=mine)


def test_publishes_only_gallery_files_from_a_private_checkout(tmp_path, repos):
    remote, mine = repos
    pub = publisher(tmp_path, mine)
    content = pub.prepare()
    assert content == tmp_path / "home" / "site" / CONTENT_SUBDIR

    (content / "lake" / "photos.json").write_text("{}\n")
    (content.parents[2] / "README.md").write_text("stray edit\n")  # anything else must not be committed
    assert pub.commit_and_push(["add Lake (3 photos)"]) is True

    assert git(remote, "log", "-1", "--format=%s", "main") == "Photos: add Lake (3 photos)"
    changed = git(remote, "show", "--name-only", "--format=", "main").splitlines()
    assert changed == [f"{CONTENT_SUBDIR.as_posix()}/lake/photos.json"]
    # Your own checkout was left alone: same branch, same commit, no new files.
    assert git(mine, "status", "--porcelain") == ""
    assert not (mine / CONTENT_SUBDIR / "lake" / "photos.json").exists()


def test_nothing_to_commit_means_no_push(tmp_path, repos):
    remote, mine = repos
    pub = publisher(tmp_path, mine)
    pub.prepare()
    before = git(remote, "rev-parse", "main")
    assert pub.commit_and_push(["update Lake"]) is False
    assert git(remote, "rev-parse", "main") == before


def test_each_run_starts_from_the_latest_main(tmp_path, repos):
    remote, mine = repos
    pub = publisher(tmp_path, mine)
    content = pub.prepare()
    (content / "lake" / "photos.json").write_text("{}\n")  # left over from a failed run

    (mine / "NEW.md").write_text("pushed from elsewhere\n")
    git(mine, "add", ".")
    git(mine, "commit", "--quiet", "-m", "elsewhere")
    git(mine, "push", "--quiet", "origin", "HEAD:main")

    content = pub.prepare()
    assert (content.parents[2] / "NEW.md").exists()
    assert not (content / "lake" / "photos.json").exists(), "leftovers are cleared"


def test_a_rejected_push_publishes_nothing(tmp_path, repos):
    remote, mine = repos
    pub = publisher(tmp_path, mine)
    content = pub.prepare()
    # Someone else pushes after this run started.
    (mine / "OTHER.md").write_text("x\n")
    git(mine, "add", ".")
    git(mine, "commit", "--quiet", "-m", "race")
    git(mine, "push", "--quiet", "origin", "HEAD:main")
    before = git(remote, "rev-parse", "main")

    (content / "lake" / "photos.json").write_text("{}\n")
    with pytest.raises(PublishError, match="Nothing went live"):
        pub.commit_and_push(["add Lake"])
    assert git(remote, "rev-parse", "main") == before


def test_long_summaries_get_a_short_subject(tmp_path, repos):
    remote, mine = repos
    pub = publisher(tmp_path, mine)
    content = pub.prepare()
    (content / "lake" / "photos.json").write_text("{}\n")
    pub.commit_and_push([f"add Album number {i} (12 photos)" for i in range(6)])
    assert git(remote, "log", "-1", "--format=%s", "main") == "Photos: sync 6 galleries"
    assert "add Album number 5" in git(remote, "log", "-1", "--format=%b", "main")

