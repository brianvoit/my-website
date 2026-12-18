"""What the sync reads from Photos, independent of osxphotos (so tests can fake it)."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Callable


class LibraryError(Exception):
    """Photos can't be read safely; the run stops without changing the site."""


@dataclass
class LibraryPhoto:
    uuid: str
    # Changes whenever the picture changes (a new edit), but not for caption/title edits.
    fingerprint: str
    alt: str | None  # the photo's caption in Photos
    caption: str | None  # the photo's title in Photos
    date: datetime | None
    place: str | None
    camera: str | None
    # Writes the picture into a folder and returns the file. Raises if it can't.
    export: Callable[[Path], Path] = field(repr=False, compare=False)


@dataclass
class LibraryAlbum:
    uuid: str
    title: str
    photos: list[LibraryPhoto]  # only the publishable ones (see formats.py)
    # Photos left out because of their format, e.g. "DSC0042.ARW (RAW)".
    skipped: list[str] = field(default_factory=list)
    # Videos in the album: never published, only counted for the log.
    videos: int = 0
