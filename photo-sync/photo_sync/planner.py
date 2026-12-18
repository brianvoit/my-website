"""Decide what a run does, by comparing the albums in Photos with the gallery files.

Pure logic: no Photos, no network, no files. core.py carries the plan out.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from .formats import ALLOWED, ALLOWED_OR
from .manifest import slugify
from .model import LibraryAlbum, LibraryPhoto


@dataclass
class PhotoStep:
    photo: LibraryPhoto
    # The already-published entry for this exact picture, if any (no export or upload needed).
    reuse: dict | None


@dataclass
class GalleryStep:
    slug: str
    album: LibraryAlbum
    previous: dict | None  # the gallery's current photos.json, if it has one
    photos: list[PhotoStep]

    @property
    def is_new(self) -> bool:
        return self.previous is None

    @property
    def is_restored(self) -> bool:
        return bool(self.previous and self.previous.get("hidden"))

    @property
    def to_process(self) -> list[LibraryPhoto]:
        return [s.photo for s in self.photos if s.reuse is None]


@dataclass
class Plan:
    galleries: list[GalleryStep] = field(default_factory=list)
    hide: list[str] = field(default_factory=list)  # slugs to mark hidden
    empty_albums: list[str] = field(default_factory=list)  # album titles with nothing to publish
    # Photos left out because of their format, by album title.
    skipped: dict[str, list[str]] = field(default_factory=dict)
    # Videos left out (the site only shows photos), by album title.
    videos: dict[str, int] = field(default_factory=dict)

    def describe(self) -> list[str]:
        lines = []
        for g in self.galleries:
            todo = len(g.to_process)
            state = "new" if g.is_new else "back" if g.is_restored else "check"
            lines.append(
                f"[{state}] {g.album.title} -> /photography/{g.slug}/ "
                f"({len(g.photos)} photos, {todo} to process)"
            )
        lines += [f"[hide] /photography/{slug}/ (album removed from the folder)" for slug in self.hide]
        for title in self.empty_albums:
            why = f"no {ALLOWED_OR} photos" if title in self.skipped else "no photos in the album"
            lines.append(f"[skip] {title} ({why})")
        for title, files in self.skipped.items():
            shown = ", ".join(files[:5]) + (f" and {len(files) - 5} more" if len(files) > 5 else "")
            lines.append(f"[skip] {title}: {len(files)} photo(s) not published (only {ALLOWED} are): {shown}")
        for title, count in self.videos.items():
            lines.append(f"[skip] {title}: {count} video(s) not published (the site only shows photos)")
        return lines


def _published(manifests: dict[str, dict]) -> dict[tuple[str, str], dict]:
    """Every published photo entry, by (photo id, fingerprint)."""
    found: dict[tuple[str, str], dict] = {}
    for data in manifests.values():
        for entry in data.get("photos", []):
            found.setdefault((entry["id"], entry["fingerprint"]), entry)
    return found


def build_plan(albums: list[LibraryAlbum], manifests: dict[str, dict]) -> Plan:
    plan = Plan()
    published = _published(manifests)
    slug_for_album = {
        data["album"]["uuid"]: slug for slug, data in manifests.items() if data.get("album")
    }
    taken = set(manifests)
    live_albums: set[str] = set()

    for album in albums:
        if album.skipped:
            plan.skipped[album.title] = list(album.skipped)
        if album.videos:
            plan.videos[album.title] = album.videos
        if not album.photos:
            plan.empty_albums.append(album.title)
            continue
        live_albums.add(album.uuid)

        # A gallery keeps its URL for life, even if the album is renamed later.
        slug = slug_for_album.get(album.uuid)
        if slug is None:
            base = slugify(album.title)
            slug, n = base, 2
            while slug in taken:
                slug, n = f"{base}-{n}", n + 1
            taken.add(slug)

        steps = [PhotoStep(p, published.get((p.uuid, p.fingerprint))) for p in album.photos]
        plan.galleries.append(GalleryStep(slug, album, manifests.get(slug), steps))

    for slug, data in manifests.items():
        album = data.get("album")
        if album and album["uuid"] not in live_albums and not data.get("hidden"):
            plan.hide.append(slug)

    return plan
