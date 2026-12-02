"""The gallery files the website reads: src/content/photography/<slug>/photos.json.

The sync script owns photos.json. People own the optional index.md next to it
(intro text and overrides); the script never touches that file.
"""

from __future__ import annotations

import json
import re
import unicodedata
from pathlib import Path

MANIFEST = "photos.json"


def slugify(title: str) -> str:
    """'North Shore, Winter!' -> 'north-shore-winter'."""
    ascii_title = unicodedata.normalize("NFKD", title).encode("ascii", "ignore").decode()
    slug = re.sub(r"[^a-z0-9]+", "-", ascii_title.lower()).strip("-")
    return slug or "gallery"


def read_all(content_dir: Path) -> dict[str, dict]:
    """Every gallery's photos.json, keyed by folder name (the URL slug)."""
    out: dict[str, dict] = {}
    if not content_dir.is_dir():
        return out
    for path in sorted(content_dir.glob(f"*/{MANIFEST}")):
        out[path.parent.name] = json.loads(path.read_text())
    return out


def dumps(data: dict) -> str:
    return json.dumps(data, indent=2, ensure_ascii=False) + "\n"


def write(content_dir: Path, slug: str, data: dict) -> bool:
    """Write one gallery file. Returns True only if its contents changed."""
    path = content_dir / slug / MANIFEST
    text = dumps(data)
    if path.exists() and path.read_text() == text:
        return False
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text)
    return True
