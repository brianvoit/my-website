"""The files the site serves: resized WebP, no camera/GPS metadata, light enough."""

import io
from pathlib import Path

import pytest
from PIL import Image

from photo_sync import images

FIXTURES = Path(__file__).parent / "fixtures"
GPS_PHOTO = FIXTURES / "example-one" / "01.jpg"  # carries fake camera ("ExampleCam") and GPS data


def test_the_fixture_really_has_camera_and_gps_data():
    exif = Image.open(GPS_PHOTO).getexif()
    assert exif[271] == "ExampleCam"
    assert exif.get_ifd(0x8825), "GPS block present"


def test_webp_copies_have_no_metadata_and_stay_light():
    done = images.process(GPS_PHOTO)
    for v in [*done.srcset, done.full]:
        assert v.content_type == "image/webp"
        assert images.webp_size(v.data) == (v.width, v.height)
        assert set(images.webp_chunks(v.data)) <= {b"VP8 ", b"VP8L", b"VP8X", b"ALPH"}
        assert b"ExampleCam" not in v.data and b"Exif" not in v.data
        assert len(v.data) / (v.width * v.height) <= images.MAX_BYTES_PER_PIXEL


def test_widths_never_exceed_the_photo():
    done = images.process(GPS_PHOTO)  # 1800 px wide
    assert [v.width for v in done.srcset] == [400, 800, 1200, 1600, 1800]
    assert done.full.width == 1800
    assert images.widths_for(5000) == [400, 800, 1200, 1600, 2000]
    assert images.widths_for(300) == [300]


def test_full_size_is_capped(tmp_path):
    big = tmp_path / "big.jpg"
    Image.new("RGB", (4000, 3000), (120, 90, 60)).save(big, quality=90)
    done = images.process(big)
    assert (done.full.width, done.full.height) == (2400, 1800)
    assert done.srcset[-1].width == 2000


def test_photos_are_turned_upright(tmp_path):
    # A 600x400 picture stored sideways with "rotate 90°" in its EXIF.
    sideways = tmp_path / "sideways.jpg"
    exif = Image.Exif()
    exif[274] = 6
    Image.new("RGB", (600, 400), (200, 30, 30)).save(sideways, exif=exif)
    done = images.process(sideways)
    assert (done.full.width, done.full.height) == (400, 600)


def test_color_profiles_are_converted_to_srgb_and_dropped(tmp_path):
    from PIL import ImageCms

    p3ish = ImageCms.ImageCmsProfile(ImageCms.createProfile("LAB")).tobytes()  # any non-sRGB profile
    path = tmp_path / "profiled.jpg"
    Image.new("RGB", (800, 600), (10, 200, 90)).save(path, icc_profile=p3ish)
    done = images.process(path)
    assert b"ICCP" not in b"".join(images.webp_chunks(done.full.data))


def test_share_image_is_a_small_clean_1200x630_jpeg():
    v = images.share_image(GPS_PHOTO)
    assert (v.width, v.height) == (1200, 630)
    assert v.data[:2] == b"\xff\xd8" and b"ExampleCam" not in v.data
    assert Image.open(io.BytesIO(v.data)).size == (1200, 630)


def test_checks_reject_metadata_and_heavy_files():
    clean = images.process(GPS_PHOTO).srcset[0]
    with_exif = clean.data + b"EXIF" + (4).to_bytes(4, "little") + b"GPS!"
    with pytest.raises(images.ImageCheckError, match="metadata"):
        images.verify_webp(images.Variant(clean.key, clean.width, clean.height, with_exif, "image/webp"))
    # Random noise at quality 100 is far heavier than any photo should be.
    noise = Image.frombytes("RGB", (300, 300), __import__("os").urandom(300 * 300 * 3))
    buf = io.BytesIO()
    noise.save(buf, "WEBP", quality=100)
    with pytest.raises(images.ImageCheckError, match="too heavy"):
        images.verify_webp(images.Variant("noise.webp", 300, 300, buf.getvalue(), "image/webp"))


def test_file_names_change_when_the_picture_changes(tmp_path):
    a, b = tmp_path / "a.jpg", tmp_path / "b.jpg"
    Image.new("RGB", (500, 500), (1, 2, 3)).save(a)
    Image.new("RGB", (500, 500), (3, 2, 1)).save(b)
    assert images.source_hash(a) != images.source_hash(b)
    assert images.source_hash(a) == images.source_hash(a)


def test_portrait_full_size_is_capped_on_its_longest_side(tmp_path):
    tall = tmp_path / "tall.jpg"
    Image.new("RGB", (3000, 4500), (120, 90, 60)).save(tall, quality=90)
    done = images.process(tall)
    assert (done.full.width, done.full.height) == (1600, 2400)


def test_too_detailed_photos_are_shrunk_until_they_fit(tmp_path, monkeypatch):
    # Pure noise barely compresses, like a very detailed photo. With a tight limit,
    # lowering the quality isn't enough, so the copy must get smaller instead of failing.
    import os
    noisy = tmp_path / "noisy.png"
    Image.frombytes("RGB", (1200, 900), os.urandom(1200 * 900 * 3)).save(noisy)
    monkeypatch.setattr(images, "MAX_FILE_BYTES", 150 * 1024)
    done = images.process(noisy)
    for v in [*done.srcset, done.full]:
        assert len(v.data) <= 150 * 1024
        assert f"-{v.width}.webp" in v.key
    assert done.full.width < 1200
