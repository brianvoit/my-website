"""Carry out a plan: export, process, upload, and write the gallery files."""

from __future__ import annotations

import logging
from collections import Counter
from dataclasses import dataclass, field
from datetime import date
from pathlib import Path

from . import images, manifest
from .model import LibraryPhoto
from .planner import GalleryStep, Plan
from .storage import Storage

log = logging.getLogger("photo-sync")


@dataclass
class RunResult:
    changed: list[str] = field(default_factory=list)  # slugs whose photos.json changed
    summary: list[str] = field(default_factory=list)  # one line per change, for the commit message
    uploaded: list[str] = field(default_factory=list)  # keys uploaded this run
    warnings: list[str] = field(default_factory=list)


class Exports:
    """Exports each photo at most once per run."""

    def __init__(self, folder: Path):
        self.folder = folder
        self._done: dict[str, Path] = {}

    def get(self, photo: LibraryPhoto) -> Path:
        if photo.uuid not in self._done:
            self._done[photo.uuid] = photo.export(self.folder)
        return self._done[photo.uuid]


def _upload(storage: Storage, variant: images.Variant, result: RunResult) -> str:
    if not storage.exists(variant.key):
        storage.put(variant.key, variant.data, variant.content_type)
        result.uploaded.append(variant.key)
    return storage.url(variant.key)


def _most_common(values: list[str | None]) -> str | None:
    counts = Counter(v for v in values if v)
    return counts.most_common(1)[0][0] if counts else None


def gallery_data(
    step: GalleryStep, storage: Storage, exports: Exports, result: RunResult, today: date | None = None
) -> dict | None:
    """The photos.json contents for one album, or None if nothing in it could be published."""
    title = step.album.title
    published: list[tuple[LibraryPhoto, dict]] = []

    for s in step.photos:
        photo = s.photo
        if s.reuse is not None:
            published.append((photo, s.reuse))
            continue
        try:
            done = images.process(exports.get(photo))
            urls = [_upload(storage, v, result) for v in done.srcset]
            full_url = _upload(storage, done.full, result)
        except Exception as err:  # one bad photo shouldn't stop the rest of the album
            result.warnings.append(f"{title}: skipped a photo ({photo.uuid}): {err}")
            continue
        published.append(
            (
                photo,
                {
                    "width": done.full.width,
                    "height": done.full.height,
                    "srcset": [{"src": u, "width": v.width} for u, v in zip(urls, done.srcset)],
                    "full": {"src": full_url, "width": done.full.width, "height": done.full.height},
                },
            )
        )

    if not published:
        result.warnings.append(f"{title}: no photo could be published, so the gallery was left as it was")
        return None

    entries, placeholder_alt = [], 0
    for n, (photo, entry) in enumerate(published, 1):
        if not photo.alt:
            placeholder_alt += 1
        entries.append(
            {
                "id": photo.uuid,
                "fingerprint": photo.fingerprint,
                # Captions and titles are re-read every run, so editing them never re-uploads a photo.
                "alt": photo.alt or f"Photo {n} of {title}",
                "caption": photo.caption,
                "width": entry["width"],
                "height": entry["height"],
                "srcset": entry["srcset"],
                "full": entry["full"],
            }
        )
    if placeholder_alt:
        result.warnings.append(
            f'{title}: {placeholder_alt} photo(s) have no caption in Photos, so they use "Photo N of {title}" '
            "as their description for screen readers. Add a caption in Photos to fix it."
        )

    cover_photo, cover = published[0][0], entries[0]
    previous_share = (step.previous or {}).get("share")
    if previous_share and previous_share.get("from") == cover["fingerprint"]:
        share = previous_share
    else:
        try:
            v = images.share_image(exports.get(cover_photo))
            share = {"src": _upload(storage, v, result), "width": v.width, "height": v.height, "from": cover["fingerprint"]}
        except Exception as err:
            if not previous_share:
                result.warnings.append(f"{title}: couldn't make the link-preview image ({err}); gallery not published yet")
                return None
            result.warnings.append(f"{title}: couldn't update the link-preview image ({err}); kept the old one")
            share = previous_share

    dates = [p.date for p, _ in published if p.date]
    when = min(dates).date().isoformat() if dates else (step.previous or {}).get("date") or (today or date.today()).isoformat()

    return {
        "title": title,
        "album": {"uuid": step.album.uuid, "name": step.album.title},
        "date": when,
        "location": _most_common([p.place for p, _ in published]),
        "camera": _most_common([p.camera for p, _ in published]),
        "hidden": False,
        "share": share,
        "photos": entries,
    }


def apply_plan(plan: Plan, manifests: dict[str, dict], content_dir: Path, storage: Storage, export_dir: Path) -> RunResult:
    result = RunResult()
    exports = Exports(export_dir)

    for step in plan.galleries:
        data = gallery_data(step, storage, exports, result)
        if data is None:
            continue
        if manifest.write(content_dir, step.slug, data):
            result.changed.append(step.slug)
            if step.is_new:
                verb = "add"
            elif step.is_restored:
                verb = "bring back"
            else:
                verb = "update"
            result.summary.append(f"{verb} {data['title']} ({len(data['photos'])} photos)")
            log.info("%s /photography/%s/", verb.capitalize(), step.slug)

    for slug in plan.hide:
        data = {**manifests[slug], "hidden": True}
        if manifest.write(content_dir, slug, data):
            result.changed.append(slug)
            result.summary.append(f"hide {data['title']}")
            log.info("Hid /photography/%s/", slug)

    for warning in result.warnings:
        log.warning(warning)
    return result
