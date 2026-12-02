"""Rebuild the three example galleries the website tests use.

    python -m photo_sync.fixtures

Each folder in photo-sync/tests/fixtures/ stands in for a Photos album (album.json lists
the photos in order, with their descriptions). They go through the same processing as
real albums, but the files land in public/photo-fixtures/ instead of R2, so the tests
work offline. Production builds leave that folder out (see astro.config.mjs).

Their photos.json has "album": null, so the real sync never hides, renames or reuses them.
"""

from __future__ import annotations

import json
import shutil
import tempfile
from datetime import datetime
from pathlib import Path

from . import images, manifest
from .config import CONTENT_SUBDIR, REPO_DIR, SYNC_DIR
from .core import Exports, RunResult, gallery_data
from .model import LibraryAlbum, LibraryPhoto
from .planner import GalleryStep, PhotoStep
from .storage import LocalStorage

FIXTURES = SYNC_DIR / "tests" / "fixtures"
PUBLIC_DIR = REPO_DIR / "public" / "photo-fixtures"
PUBLIC_URL = "/photo-fixtures"


def fixture_album(folder: Path) -> LibraryAlbum:
    spec = json.loads((folder / "album.json").read_text())
    when = datetime.fromisoformat(spec["date"])
    photos = []
    for item in spec["photos"]:
        path = folder / item["file"]
        photos.append(
            LibraryPhoto(
                uuid=f"{folder.name}-{path.stem}",
                fingerprint=f"fixture:{images.source_hash(path)}",
                alt=item.get("alt"),
                caption=item.get("caption"),
                date=when,
                place=None,
                camera=None,
                export=lambda dest, p=path: p,
            )
        )
    return LibraryAlbum(uuid=f"fixture-{folder.name}", title=spec["title"], photos=photos)


def build(content_dir: Path = REPO_DIR / CONTENT_SUBDIR, public_dir: Path = PUBLIC_DIR) -> list[str]:
    shutil.rmtree(public_dir, ignore_errors=True)
    storage = LocalStorage(public_dir, PUBLIC_URL)
    result = RunResult()
    built = []
    with tempfile.TemporaryDirectory() as tmp:
        for folder in sorted(p for p in FIXTURES.iterdir() if (p / "album.json").exists()):
            album = fixture_album(folder)
            step = GalleryStep(folder.name, album, None, [PhotoStep(p, None) for p in album.photos])
            data = gallery_data(step, storage, Exports(Path(tmp)), result)
            if data is None:
                raise SystemExit(f"{folder.name}: {result.warnings}")
            data["album"] = None
            manifest.write(content_dir, folder.name, data)
            built.append(folder.name)
    return built


if __name__ == "__main__":
    names = build()
    print(f"Rebuilt {', '.join(names)} into {PUBLIC_DIR.relative_to(REPO_DIR)}/")
