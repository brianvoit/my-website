"""Which photos may be published: only those whose original is a JPG, PNG or HEIC.

RAW photos are never published, even after editing them in Photos (Photos keeps a JPEG of
the edit, but the photo is still a RAW photo). A RAW+JPEG pair from the camera publishes its
JPEG, unless Photos is set to use the RAW as the original. Everything else (TIFF, GIF, ...)
is skipped too, and every skipped photo is named in the log.
"""

from __future__ import annotations

from pathlib import PurePath

ALLOWED = "JPG, PNG and HEIC"
ALLOWED_OR = "JPG, PNG or HEIC"

# Uniform Type Identifiers Photos reports for publishable originals.
ALLOWED_UTIS = {"public.jpeg", "public.png", "public.heic", "public.heif"}
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".heic", ".heif"}
# What Pillow calls those formats once a file is opened (pillow-heif reports "HEIF").
ALLOWED_PILLOW_FORMATS = {"JPEG", "PNG", "HEIF"}

RAW_EXTENSIONS = {
    ".dng", ".cr2", ".cr3", ".crw", ".nef", ".nrw", ".arw", ".srf", ".sr2", ".raf", ".orf",
    ".rw2", ".pef", ".srw", ".x3f", ".3fr", ".fff", ".iiq", ".mos", ".mrw", ".raw", ".rwl", ".erf",
}


def skip_reason(uti: str | None, filename: str | None, is_raw: bool = False) -> str | None:
    """None if the photo may be published, otherwise a short label for the log ('RAW', 'TIFF')."""
    ext = PurePath(filename or "").suffix.lower()
    uti = (uti or "").lower()
    if is_raw or "raw" in uti or ext in RAW_EXTENSIONS:
        return "RAW"
    if uti in ALLOWED_UTIS or (not uti and ext in ALLOWED_EXTENSIONS):
        return None
    if ext:
        return ext.lstrip(".").upper()
    return uti.rsplit(".", 1)[-1].upper() or "unknown format"
