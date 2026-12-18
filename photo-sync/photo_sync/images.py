"""Turn one exported photo into the files the website serves.

Every photo becomes:
- WebP copies at a few widths, so each screen downloads the smallest one that fits
- one "full size" WebP no wider than FULL_SIZE (the "open full size" link)
and the album cover also gets a 1200x630 JPEG for link previews.

All of them are rotated the right way up, converted to sRGB, and carry no camera
metadata (EXIF, GPS, XMP or color profiles). verify_webp / verify_jpeg check the
bytes before anything is uploaded, so a bad file never reaches the site.
"""

from __future__ import annotations

import hashlib
import io
import struct
from dataclasses import dataclass
from pathlib import Path

from PIL import Image, ImageCms, ImageOps

from .formats import ALLOWED, ALLOWED_PILLOW_FORMATS

try:  # HEIC files from iPhones. Optional so the tests run on Linux CI without it.
    from pillow_heif import register_heif_opener

    register_heif_opener()
except ImportError:  # pragma: no cover
    pass

# Bump this when any setting below changes: every photo is then processed again.
SETTINGS_VERSION = 1

WIDTHS = (400, 800, 1200, 1600, 2000)
# Longest side of the "open full size" copy, whether the photo is landscape or portrait.
FULL_SIZE = 2400
QUALITY = 78
# If a WebP comes out heavier than the limits, try again at these lower qualities...
FALLBACK_QUALITIES = (70, 62, 55, 48)
# ...and if it's still too heavy (very detailed photos), make it this much smaller and repeat.
SHRINK_STEP = 0.85
MAX_BYTES_PER_PIXEL = 0.4
MAX_FILE_BYTES = int(1.5 * 1024 * 1024)

SHARE_SIZE = (1200, 630)
SHARE_QUALITY = 80
MAX_SHARE_BYTES = 300 * 1024

_ALLOWED_WEBP_CHUNKS = {b"VP8 ", b"VP8L", b"VP8X", b"ALPH"}


class ImageCheckError(Exception):
    """A processed file failed a check and must not be uploaded."""


@dataclass(frozen=True)
class Variant:
    key: str  # path in the bucket, e.g. "p/3f9c0a1b2c3d4e5f-800.webp"
    width: int
    height: int
    data: bytes
    content_type: str


@dataclass(frozen=True)
class ProcessedPhoto:
    srcset: list[Variant]  # ascending widths
    full: Variant


def source_hash(path: Path) -> str:
    """Short content hash of the exported file plus the settings, used in file names.

    File names change whenever the picture or the settings change, so browsers and
    the CDN can cache every file forever.
    """
    h = hashlib.sha256(f"v{SETTINGS_VERSION}:".encode())
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()[:16]


def load(path: Path) -> Image.Image:
    """Open a photo upright, in sRGB RGB, with no metadata attached.

    Only JPG, PNG and HEIC files are accepted. This backs up the check on the original's
    format in library.py: Pillow can open many RAW files (as TIFF) and would otherwise
    publish the preview embedded in them.
    """
    with Image.open(path) as im:
        if im.format not in ALLOWED_PILLOW_FORMATS:
            raise ImageCheckError(f"{path.name} is a {im.format or 'unknown'} file; only {ALLOWED} photos are published")
        im.load()
        upright = ImageOps.exif_transpose(im)
        icc = im.info.get("icc_profile")
    rgb = _to_srgb(upright, icc)
    clean = Image.new("RGB", rgb.size)
    clean.paste(rgb)
    return clean


def _to_srgb(im: Image.Image, icc: bytes | None) -> Image.Image:
    if im.mode not in ("RGB", "RGBA", "L", "LA", "P", "CMYK", "I;16", "I"):
        im = im.convert("RGB")
    if icc:
        try:
            src = ImageCms.ImageCmsProfile(io.BytesIO(icc))
            dst = ImageCms.createProfile("sRGB")
            base = im if im.mode in ("RGB", "CMYK") else im.convert("RGB")
            return ImageCms.profileToProfile(base, src, dst, outputMode="RGB")
        except (ImageCms.PyCMSError, OSError, ValueError):
            pass
    if im.mode in ("I;16", "I"):
        im = im.point(lambda v: v / 256).convert("L")
    return im.convert("RGB")


def _resize(im: Image.Image, width: int) -> Image.Image:
    if width >= im.width:
        out = im.copy()
    else:
        height = max(1, round(im.height * width / im.width))
        out = im.resize((width, height), Image.Resampling.LANCZOS)
    out.info = {}
    return out


def _fits(data: bytes, im: Image.Image) -> bool:
    return len(data) / (im.width * im.height) <= MAX_BYTES_PER_PIXEL and len(data) <= MAX_FILE_BYTES


def _encode_webp(im: Image.Image) -> bytes | None:
    """WebP at QUALITY, dropping quality only if the file would break the size limits.
    None if even the lowest quality is too heavy."""
    for quality in (QUALITY, *FALLBACK_QUALITIES):
        buf = io.BytesIO()
        im.save(buf, "WEBP", quality=quality, method=5)
        data = buf.getvalue()
        if _fits(data, im):
            return data
    return None


def _webp_within_limits(im: Image.Image, width: int) -> tuple[Image.Image, bytes]:
    """Resize to `width` and encode; shrink further, step by step, until the file fits."""
    while True:
        small = _resize(im, width)
        data = _encode_webp(small)
        if data is not None:
            return small, data
        width = max(1, int(small.width * SHRINK_STEP))


def full_width(width: int, height: int) -> int:
    """Width of the full-size copy: its longest side is at most FULL_SIZE."""
    if width >= height:
        return min(width, FULL_SIZE)
    return min(width, max(1, round(FULL_SIZE * width / height)))


def widths_for(source_width: int) -> list[int]:
    """The srcset widths for a photo, never wider than the photo itself."""
    widths = [w for w in WIDTHS if w <= source_width]
    if not widths or widths[-1] < min(source_width, WIDTHS[-1]):
        widths.append(min(source_width, WIDTHS[-1]))
    return sorted(set(widths))


def process(path: Path) -> ProcessedPhoto:
    """Make and check every WebP for one photo."""
    im = load(path)
    digest = source_hash(path)
    made: dict[int, Variant] = {}

    def variant(width: int) -> Variant:
        if width not in made:
            small, data = _webp_within_limits(im, width)
            v = Variant(f"p/{digest}-{small.width}.webp", small.width, small.height, data, "image/webp")
            verify_webp(v)
            made[width] = v
        return made[width]

    srcset = [variant(w) for w in widths_for(im.width)]
    full = variant(full_width(im.width, im.height))
    return ProcessedPhoto(srcset=srcset, full=full)


def share_image(path: Path) -> Variant:
    """The 1200x630 link-preview JPEG, cropped from the middle of the cover."""
    im = load(path)
    crop = ImageOps.fit(im, SHARE_SIZE, Image.Resampling.LANCZOS)
    crop.info = {}
    buf = io.BytesIO()
    crop.save(buf, "JPEG", quality=SHARE_QUALITY, optimize=True, progressive=True)
    v = Variant(f"p/{source_hash(path)}-share.jpg", *SHARE_SIZE, buf.getvalue(), "image/jpeg")
    verify_jpeg(v)
    return v


# ---------------------------------------------------------------- checks


def webp_size(data: bytes) -> tuple[int, int]:
    """Width and height from a WebP header (lossy, lossless or extended)."""
    if data[:4] != b"RIFF" or data[8:12] != b"WEBP":
        raise ImageCheckError("not a WebP file")
    chunk = data[12:16]
    if chunk == b"VP8X":
        return 1 + int.from_bytes(data[24:27], "little"), 1 + int.from_bytes(data[27:30], "little")
    if chunk == b"VP8 ":
        w, h = struct.unpack("<HH", data[26:30])
        return w & 0x3FFF, h & 0x3FFF
    if chunk == b"VP8L":
        bits = int.from_bytes(data[21:25], "little")
        return (bits & 0x3FFF) + 1, ((bits >> 14) & 0x3FFF) + 1
    raise ImageCheckError(f"unknown WebP chunk {chunk!r}")


def webp_chunks(data: bytes) -> list[bytes]:
    chunks, pos = [], 12
    while pos + 8 <= len(data):
        fourcc = data[pos : pos + 4]
        size = int.from_bytes(data[pos + 4 : pos + 8], "little")
        chunks.append(fourcc)
        pos += 8 + size + (size & 1)
    return chunks


def verify_webp(v: Variant) -> None:
    w, h = webp_size(v.data)
    if (w, h) != (v.width, v.height):
        raise ImageCheckError(f"{v.key}: header says {w}x{h}, expected {v.width}x{v.height}")
    extra = [c.decode("latin1") for c in webp_chunks(v.data) if c not in _ALLOWED_WEBP_CHUNKS]
    if extra:
        raise ImageCheckError(f"{v.key}: carries metadata chunks {extra}")
    per_pixel = len(v.data) / (w * h)
    if per_pixel > MAX_BYTES_PER_PIXEL:
        raise ImageCheckError(f"{v.key}: {per_pixel:.2f} bytes per pixel is too heavy")
    if len(v.data) > MAX_FILE_BYTES:
        raise ImageCheckError(f"{v.key}: {len(v.data) / 1048576:.1f} MB is too big")


def verify_jpeg(v: Variant) -> None:
    data = v.data
    if data[:2] != b"\xff\xd8":
        raise ImageCheckError(f"{v.key}: not a JPEG")
    pos, size = 2, None
    while pos + 4 <= len(data):
        if data[pos] != 0xFF:
            break
        marker = data[pos + 1]
        length = int.from_bytes(data[pos + 2 : pos + 4], "big")
        if marker == 0xE1 or marker == 0xE2:  # APP1 = EXIF/XMP, APP2 = ICC profile
            raise ImageCheckError(f"{v.key}: carries metadata (APP{marker - 0xE0})")
        if marker in (0xC0, 0xC2):
            h, w = struct.unpack(">HH", data[pos + 5 : pos + 9])
            size = (w, h)
        if marker == 0xDA:  # start of scan: image data follows
            break
        pos += 2 + length
    if size != (v.width, v.height):
        raise ImageCheckError(f"{v.key}: is {size}, expected {(v.width, v.height)}")
    if len(data) > MAX_SHARE_BYTES:
        raise ImageCheckError(f"{v.key}: {len(data) // 1024} KB is too big for a link preview")
