"""Only photos whose original is a JPG, PNG or HEIC are published. RAW never is."""

import pytest
from PIL import Image

from photo_sync import images
from photo_sync.formats import skip_reason


@pytest.mark.parametrize(
    "uti, filename",
    [
        ("public.jpeg", "IMG_0001.JPG"),
        ("public.png", "Screenshot.png"),
        ("public.heic", "IMG_0002.HEIC"),
        ("public.heif", "IMG_0003.HEIF"),
        (None, "scan.jpeg"),  # no type reported: judged by the file name
    ],
)
def test_jpg_png_and_heic_are_published(uti, filename):
    assert skip_reason(uti, filename) is None


@pytest.mark.parametrize(
    "uti, filename, is_raw",
    [
        ("com.adobe.raw-image", "IMG_0004.DNG", False),  # iPhone ProRAW
        ("com.sony.arw-raw-image", "DSC0042.ARW", False),
        ("com.canon.cr3-raw-image", "IMG_1.CR3", False),
        ("com.fuji.raw-image", "DSCF1.RAF", False),
        (None, "DSC_1.NEF", False),
        # Photos says it's RAW even though the type looks ordinary: trust Photos.
        ("public.jpeg", "IMG_5.JPG", True),
    ],
)
def test_raw_photos_are_never_published(uti, filename, is_raw):
    assert skip_reason(uti, filename, is_raw=is_raw) == "RAW"


def test_other_formats_are_skipped_with_their_name():
    assert skip_reason("public.tiff", "scan.tif") == "TIF"
    assert skip_reason("com.compuserve.gif", "loop.gif") == "GIF"
    assert skip_reason("public.webp", None) == "WEBP"


def test_the_image_step_refuses_anything_but_jpg_png_heic(tmp_path):
    # Pillow can open many RAW files as TIFF; that must never get through.
    tiff = tmp_path / "DSC0042.tif"
    Image.new("RGB", (800, 600), (40, 50, 60)).save(tiff)
    with pytest.raises(images.ImageCheckError, match="only JPG, PNG and HEIC"):
        images.process(tiff)
    with pytest.raises(images.ImageCheckError, match="only JPG, PNG and HEIC"):
        images.share_image(tiff)


def test_png_and_heic_files_are_processed(tmp_path):
    png = tmp_path / "a.png"
    Image.new("RGB", (900, 600), (10, 20, 30)).save(png)
    assert images.process(png).full.width == 900

    pillow_heif = pytest.importorskip("pillow_heif")
    heic = tmp_path / "b.heic"
    try:
        pillow_heif.from_pillow(Image.new("RGB", (900, 600), (90, 20, 30))).save(heic, quality=90)
    except Exception as err:  # some builds can read HEIC but not write it
        pytest.skip(f"can't write HEIC here: {err}")
    assert images.process(heic).full.width == 900
