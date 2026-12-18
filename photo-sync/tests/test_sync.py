"""Planning and running a sync: new albums, reuse, renames, hiding and bringing back."""

from datetime import datetime, timezone
from pathlib import Path

from PIL import Image

from photo_sync import manifest
from photo_sync.core import apply_plan
from photo_sync.fixtures import FIXTURES, build as build_fixtures
from photo_sync.model import LibraryAlbum, LibraryPhoto
from photo_sync.planner import build_plan
from photo_sync.storage import LocalStorage


class FakeLibrary:
    """Stands in for Photos: albums of real image files, with export counts."""

    def __init__(self, tmp: Path):
        self.tmp = tmp
        self.exports: list[str] = []
        self.files: dict[str, Path] = {}

    def photo(self, uuid, color=(100, 120, 140), alt="A described photo", caption=None, edit="original", day=1, place=None, camera=None):
        path = self.files.get(f"{uuid}:{edit}")
        if path is None:
            path = self.tmp / f"{uuid}-{edit}.jpg"
            Image.new("RGB", (900, 600), color).save(path, quality=90)
            self.files[f"{uuid}:{edit}"] = path

        def export(dest, p=path, u=uuid):
            self.exports.append(u)
            return p

        return LibraryPhoto(
            uuid=uuid,
            fingerprint=f"{uuid}:{edit}:s1",
            alt=alt,
            caption=caption,
            date=datetime(2026, 9, day, 12, tzinfo=timezone.utc),
            place=place,
            camera=camera,
            export=export,
        )


def run(albums, content: Path, store: LocalStorage, tmp: Path):
    manifests = manifest.read_all(content)
    plan = build_plan(albums, manifests)
    return plan, apply_plan(plan, manifests, content, store, tmp / "exports")


def setup(tmp_path):
    content, public = tmp_path / "content", tmp_path / "public"
    return FakeLibrary(tmp_path), content, LocalStorage(public, "https://photos.example.com")


def test_a_new_album_becomes_a_gallery(tmp_path):
    lib, content, store = setup(tmp_path)
    album = LibraryAlbum(
        "A1",
        "North Shore, Winter!",
        [
            lib.photo("p1", day=5, place="Duluth, Minnesota", camera="X100V", caption="Ice"),
            lib.photo("p2", color=(9, 9, 9), day=3, place="Duluth, Minnesota", camera="X100V"),
        ],
    )
    plan, result = run([album], content, store, tmp_path)

    assert [g.slug for g in plan.galleries] == ["north-shore-winter"]
    assert result.changed == ["north-shore-winter"]
    assert result.summary == ["add North Shore, Winter! (2 photos)"]
    data = manifest.read_all(content)["north-shore-winter"]
    assert data["title"] == "North Shore, Winter!"
    assert data["album"] == {"uuid": "A1", "name": "North Shore, Winter!"}
    assert data["date"] == "2026-09-03"  # earliest photo
    assert (data["location"], data["camera"]) == ("Duluth, Minnesota", "X100V")
    assert [p["id"] for p in data["photos"]] == ["p1", "p2"]  # album order, first is the cover
    assert data["photos"][0]["caption"] == "Ice"
    assert data["photos"][0]["srcset"][0]["src"].startswith("https://photos.example.com/p/")
    assert data["share"]["from"] == data["photos"][0]["fingerprint"]
    for key in result.uploaded:
        assert (tmp_path / "public" / key).exists()


def test_a_second_run_with_nothing_changed_does_nothing(tmp_path):
    lib, content, store = setup(tmp_path)
    album = LibraryAlbum("A1", "Lake", [lib.photo("p1"), lib.photo("p2", color=(1, 1, 1))])
    run([album], content, store, tmp_path)
    lib.exports.clear()

    plan, result = run([album], content, store, tmp_path)
    assert all(s.reuse for s in plan.galleries[0].photos)
    assert (result.changed, result.uploaded, lib.exports) == ([], [], [])


def test_editing_a_caption_updates_the_text_without_reuploading(tmp_path):
    lib, content, store = setup(tmp_path)
    run([LibraryAlbum("A1", "Lake", [lib.photo("p1", alt="Old words")])], content, store, tmp_path)
    lib.exports.clear()

    _, result = run([LibraryAlbum("A1", "Lake", [lib.photo("p1", alt="New words")])], content, store, tmp_path)
    assert result.changed == ["lake"] and result.uploaded == [] and lib.exports == []
    assert manifest.read_all(content)["lake"]["photos"][0]["alt"] == "New words"


def test_editing_a_photo_republishes_just_that_photo(tmp_path):
    lib, content, store = setup(tmp_path)
    run([LibraryAlbum("A1", "Lake", [lib.photo("p1"), lib.photo("p2", color=(5, 5, 5))])], content, store, tmp_path)
    lib.exports.clear()

    edited = lib.photo("p2", color=(250, 5, 5), edit="2026-09-10")
    _, result = run([LibraryAlbum("A1", "Lake", [lib.photo("p1"), edited])], content, store, tmp_path)
    assert lib.exports == ["p2"]
    assert result.uploaded  # new file names for the new picture
    assert manifest.read_all(content)["lake"]["photos"][1]["fingerprint"] == "p2:2026-09-10:s1"


def test_reordering_changes_the_cover(tmp_path):
    lib, content, store = setup(tmp_path)
    p1, p2 = lib.photo("p1"), lib.photo("p2", color=(5, 5, 5))
    run([LibraryAlbum("A1", "Lake", [p1, p2])], content, store, tmp_path)
    run([LibraryAlbum("A1", "Lake", [p2, p1])], content, store, tmp_path)
    data = manifest.read_all(content)["lake"]
    assert [p["id"] for p in data["photos"]] == ["p2", "p1"]
    assert data["share"]["from"] == "p2:original:s1"


def test_renaming_an_album_keeps_its_url(tmp_path):
    lib, content, store = setup(tmp_path)
    run([LibraryAlbum("A1", "Lake", [lib.photo("p1")])], content, store, tmp_path)
    plan, _ = run([LibraryAlbum("A1", "Lake Superior", [lib.photo("p1")])], content, store, tmp_path)
    assert plan.galleries[0].slug == "lake"
    assert manifest.read_all(content)["lake"]["title"] == "Lake Superior"


def test_albums_with_the_same_name_get_separate_urls(tmp_path):
    lib, content, store = setup(tmp_path)
    plan, _ = run(
        [LibraryAlbum("A1", "Trip", [lib.photo("p1")]), LibraryAlbum("A2", "Trip", [lib.photo("p2", color=(1, 2, 3))])],
        content,
        store,
        tmp_path,
    )
    assert [g.slug for g in plan.galleries] == ["trip", "trip-2"]


def test_removing_an_album_hides_it_and_putting_it_back_restores_it(tmp_path):
    lib, content, store = setup(tmp_path)
    lake = LibraryAlbum("A1", "Lake", [lib.photo("p1")])
    woods = LibraryAlbum("A2", "Woods", [lib.photo("p2", color=(3, 4, 5))])
    run([lake, woods], content, store, tmp_path)

    plan, result = run([woods], content, store, tmp_path)
    assert plan.hide == ["lake"]
    assert result.summary == ["hide Lake"]
    hidden = manifest.read_all(content)["lake"]
    assert hidden["hidden"] is True and hidden["photos"], "photos are kept"

    lib.exports.clear()
    plan, result = run([lake, woods], content, store, tmp_path)
    assert plan.galleries[0].is_restored
    assert result.summary == ["bring back Lake (1 photos)"]
    assert manifest.read_all(content)["lake"]["hidden"] is False
    assert lib.exports == [] and result.uploaded == [], "nothing re-uploaded"


def test_an_empty_album_is_skipped_and_its_gallery_hidden(tmp_path):
    lib, content, store = setup(tmp_path)
    run([LibraryAlbum("A1", "Lake", [lib.photo("p1")])], content, store, tmp_path)
    plan, _ = run([LibraryAlbum("A1", "Lake", [])], content, store, tmp_path)
    assert plan.empty_albums == ["Lake"] and plan.hide == ["lake"]


def test_photos_without_a_caption_get_a_placeholder_description_and_a_warning(tmp_path):
    lib, content, store = setup(tmp_path)
    _, result = run([LibraryAlbum("A1", "Lake", [lib.photo("p1"), lib.photo("p2", alt=None)])], content, store, tmp_path)
    assert manifest.read_all(content)["lake"]["photos"][1]["alt"] == "Photo 2 of Lake"
    assert any("no caption" in w for w in result.warnings)


def test_a_photo_that_fails_to_export_is_skipped_not_fatal(tmp_path):
    lib, content, store = setup(tmp_path)
    broken = lib.photo("p2")

    def fail(dest):
        raise RuntimeError("not downloaded from iCloud")

    broken.export = fail
    _, result = run([LibraryAlbum("A1", "Lake", [lib.photo("p1"), broken])], content, store, tmp_path)
    assert [p["id"] for p in manifest.read_all(content)["lake"]["photos"]] == ["p1"]
    assert any("not downloaded" in w for w in result.warnings)


def test_example_galleries_are_never_touched_by_the_sync(tmp_path):
    lib, content, store = setup(tmp_path)
    build_fixtures(content, tmp_path / "fixture-public")
    examples = manifest.read_all(content)
    assert set(examples) == {p.name for p in FIXTURES.iterdir() if p.is_dir()}
    assert all(data["album"] is None for data in examples.values())

    plan, _ = run([LibraryAlbum("A1", "Example One", [lib.photo("p1")])], content, store, tmp_path)
    assert plan.hide == []  # examples aren't albums, so they're never hidden
    assert plan.galleries[0].slug == "example-one-2"  # and their URLs are never taken over


def test_skipped_raw_photos_are_listed_and_never_published(tmp_path):
    lib, content, store = setup(tmp_path)
    album = LibraryAlbum("A1", "Lake", [lib.photo("p1")], skipped=["DSC0042.ARW (RAW)", "IMG_9.DNG (RAW)"])
    plan, _ = run([album], content, store, tmp_path)
    assert plan.skipped == {"Lake": ["DSC0042.ARW (RAW)", "IMG_9.DNG (RAW)"]}
    assert any("2 photo(s) not published (only JPG, PNG and HEIC are): DSC0042.ARW (RAW), IMG_9.DNG (RAW)" in line for line in plan.describe())
    assert [p["id"] for p in manifest.read_all(content)["lake"]["photos"]] == ["p1"]


def test_an_album_of_only_raw_photos_publishes_nothing_and_hides_its_gallery(tmp_path):
    lib, content, store = setup(tmp_path)
    run([LibraryAlbum("A1", "Lake", [lib.photo("p1")])], content, store, tmp_path)
    plan, _ = run([LibraryAlbum("A1", "Lake", [], skipped=["DSC1.ARW (RAW)"])], content, store, tmp_path)
    assert plan.empty_albums == ["Lake"] and plan.hide == ["lake"]
    assert "[skip] Lake (no JPG, PNG or HEIC photos)" in plan.describe()

    plan, _ = run([LibraryAlbum("A2", "Woods", [], skipped=["DSC2.ARW (RAW)"])], content, store, tmp_path)
    assert plan.galleries == [] and "woods" not in manifest.read_all(content)


def test_videos_are_counted_in_the_log_and_never_published(tmp_path):
    lib, content, store = setup(tmp_path)
    album = LibraryAlbum("A1", "Lake", [lib.photo("p1")], videos=2)
    plan, _ = run([album], content, store, tmp_path)
    assert plan.videos == {"Lake": 2}
    assert "[skip] Lake: 2 video(s) not published (the site only shows photos)" in plan.describe()
    assert [p["id"] for p in manifest.read_all(content)["lake"]["photos"]] == ["p1"]
