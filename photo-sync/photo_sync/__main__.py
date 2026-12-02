"""Publish the albums in the Photos "Website" folder to brianvoit.com.

    python -m photo_sync             sync and publish (what launchd runs)
    python -m photo_sync --dry-run   show what would change; touches nothing
    python -m photo_sync --preview   upload photos and write the gallery files into
                                     this checkout so you can look with `npm run dev`;
                                     nothing is committed or pushed
"""

from __future__ import annotations

import argparse
import fcntl
import logging
import shutil
import sys

from . import manifest
from .config import CONTENT_SUBDIR, REPO_DIR, Config, ConfigError
from .core import apply_plan
from .library import FolderMissing, read_albums
from .model import LibraryError
from .planner import build_plan
from .publish import Publisher, PublishError
from .storage import R2Storage, StorageError, check_public

log = logging.getLogger("photo-sync")


def run(dry_run: bool, preview: bool) -> int:
    cfg = Config.load()
    cfg.home.mkdir(parents=True, exist_ok=True)

    lock = open(cfg.lock_file, "w")
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        log.info("Another sync is still running; skipping this one.")
        return 0

    publisher = Publisher(cfg)
    content_dir = REPO_DIR / CONTENT_SUBDIR if preview else publisher.prepare()
    manifests = manifest.read_all(content_dir)

    try:
        albums = read_albums(cfg.folder)
    except FolderMissing as err:
        live = [s for s, m in manifests.items() if m.get("album") and not m.get("hidden")]
        if live:
            # Never hide every gallery because the folder was renamed or Photos misread.
            raise LibraryError(f"{err} Refusing to hide the {len(live)} published galleries. Restore the folder.") from err
        log.info("%s Nothing to do.", err)
        return 0

    plan = build_plan(albums, manifests)
    for line in plan.describe() or ["No albums in the folder yet."]:
        log.info(line)
    if dry_run:
        log.info("Dry run: nothing was exported, uploaded or published.")
        return 0

    cfg.require_r2()
    storage = R2Storage(cfg.r2_account_id, cfg.r2_access_key_id, cfg.r2_secret_access_key, cfg.r2_bucket, cfg.base_url)
    shutil.rmtree(cfg.export_dir, ignore_errors=True)
    try:
        result = apply_plan(plan, manifests, content_dir, storage, cfg.export_dir)
    finally:
        shutil.rmtree(cfg.export_dir, ignore_errors=True)  # exports can be large

    if result.uploaded:
        log.info("Uploaded %d files to R2.", len(result.uploaded))
        check_public(storage.url(result.uploaded[0]))
    if not result.changed:
        log.info("Nothing changed.")
        return 0
    if preview:
        log.info("Wrote %d gallery file(s) into %s. Run `npm run dev` to look. Nothing was committed.", len(result.changed), content_dir)
        return 0

    publisher.build()
    if publisher.commit_and_push(result.summary):
        log.info("Pushed to %s: %s. Vercel will deploy it in a minute or two.", cfg.git_branch, "; ".join(result.summary))
    return 0


def main() -> None:
    parser = argparse.ArgumentParser(prog="photo_sync", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--dry-run", action="store_true", help="show what would change; touch nothing")
    mode.add_argument("--preview", action="store_true", help="write gallery files into this checkout; don't commit or push")
    args = parser.parse_args()

    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)-7s %(message)s", datefmt="%Y-%m-%d %H:%M:%S")
    try:
        code = run(args.dry_run, args.preview)
    except (ConfigError, LibraryError, StorageError, PublishError) as err:
        log.error("%s", err)
        code = 1
    sys.exit(code)


if __name__ == "__main__":
    main()
