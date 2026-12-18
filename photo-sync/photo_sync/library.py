"""Read the albums in the Photos folder (default "Website") with osxphotos. macOS only."""

from __future__ import annotations

import shutil
from collections.abc import Iterable
from pathlib import Path

from .formats import skip_reason
from .images import SETTINGS_VERSION
from .model import LibraryAlbum, LibraryError, LibraryPhoto


class FolderMissing(LibraryError):
    pass


class ExportError(Exception):
    pass


def _first(values: Iterable[str] | None) -> str | None:
    for v in values or []:
        if v and v.strip():
            return v.strip()
    return None


def _place(photo) -> str | None:
    """'Duluth, Minnesota' from the place Photos shows for the photo."""
    place = photo.place
    if not place:
        return None
    try:
        names = place.names
        city = _first(names.city) or _first(names.area_of_interest) or _first(names.sub_administrative_area)
        state = _first(names.state_province)
        text = ", ".join(x for x in (city, state) if x)
    except Exception:
        text = ""
    return text or (place.name or "").split(",")[0].strip() or None


def _camera(photo) -> str | None:
    """'Fujifilm X100V', 'iPhone 15 Pro'."""
    exif = photo.exif_info
    model = (exif.camera_model or "").strip() if exif else ""
    make = (exif.camera_make or "").strip() if exif else ""
    if not model:
        return None
    if not make or make.lower() in model.lower() or make.lower() == "apple":
        return model
    return f"{make.title() if make.isupper() else make} {model}"


def _fingerprint(photo) -> str:
    """Changes when the picture changes (a new edit), not when its caption or title does."""
    edit = "original"
    if photo.hasadjustments:
        stamp = None
        try:
            adj = photo.adjustments
            stamp = adj.timestamp if adj else None
        except Exception:
            stamp = None
        stamp = stamp or photo.date_modified
        edit = stamp.isoformat() if stamp else "edited"
    return f"{photo.fingerprint or photo.uuid}:{edit}:s{SETTINGS_VERSION}"


def _pillow_can_open(path: Path) -> bool:
    from PIL import Image

    from . import images  # noqa: F401  (registers the HEIC opener)

    try:
        with Image.open(path) as im:
            im.verify()
        return True
    except Exception:
        return False


def _exporter(photo):
    def export(dest: Path) -> Path:
        from osxphotos import ExportOptions, PhotoExporter

        folder = dest / photo.uuid
        shutil.rmtree(folder, ignore_errors=True)
        folder.mkdir(parents=True)

        def run(convert_to_jpeg: bool) -> Path:
            options = ExportOptions(
                edited=photo.hasadjustments,  # what you see in Photos, with your edits
                convert_to_jpeg=convert_to_jpeg,
                jpeg_quality=0.95,
                download_missing=True,  # fetch the full-size file from iCloud if needed
                overwrite=True,
                live_photo=False,
                raw_photo=False,
            )
            result = PhotoExporter(photo).export(str(folder), options=options)
            files = [Path(f) for f in result.exported]
            if not files:
                reason = result.error or ("not downloaded from iCloud" if result.missing else "nothing exported")
                raise ExportError(f"couldn't export {photo.original_filename}: {reason}")
            return files[0]

        path = run(False)
        if not _pillow_can_open(path):  # an edited version Pillow can't read: let Photos make a JPEG
            path = run(True)
        return path

    return export


def _photo(p) -> LibraryPhoto:
    return LibraryPhoto(
        uuid=p.uuid,
        fingerprint=_fingerprint(p),
        alt=(p.description or "").strip() or None,
        caption=(p.title or "").strip() or None,
        date=p.date,
        place=_place(p),
        camera=_camera(p),
        export=_exporter(p),
    )


def read_albums(folder_name: str) -> list[LibraryAlbum]:
    """Albums directly inside the top-level Photos folder `folder_name`, photos in album order."""
    try:
        import osxphotos

        db = osxphotos.PhotosDB()
    except Exception as err:
        raise LibraryError(
            f"Couldn't open the Photos library: {err}. macOS is blocking access: give "
            "\"Photo Sync for Website\" (the app ./try.sh and ./install.sh print) Full Disk Access, "
            "and use ./try.sh to run it by hand (a terminal would need Full Disk Access of its own)."
        ) from err

    folders = [f for f in db.folder_info if f.title == folder_name]
    if not folders:
        raise FolderMissing(f'There is no top-level folder named "{folder_name}" in Photos.')
    if len(folders) > 1:
        raise LibraryError(f'Photos has {len(folders)} top-level folders named "{folder_name}". Rename all but one.')

    albums = []
    for album in folders[0].album_info:
        photos, skipped, videos = [], [], 0
        for p in album.photos:
            if p.intrash:
                continue
            if p.ismovie:
                videos += 1
                continue
            # Judged by the original file, so an edited RAW photo is still a RAW photo.
            reason = skip_reason(p.uti_original, p.original_filename, is_raw=p.israw or p.raw_original)
            if reason:
                skipped.append(f"{p.original_filename} ({reason})")
            else:
                photos.append(_photo(p))
        albums.append(LibraryAlbum(album.uuid, (album.title or "Untitled").strip(), photos, skipped, videos))
    return albums
