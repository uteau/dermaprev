import io

import pytest
from PIL import Image

from app.images.validate import MAX_BYTES, ImageError, load_image


def encode(img, fmt, **kw):
    buf = io.BytesIO()
    img.save(buf, fmt, **kw)
    return buf.getvalue()


@pytest.mark.parametrize("fmt", ["JPEG", "PNG"])
def test_accepts_jpeg_and_png(fmt):
    assert load_image(encode(Image.new("RGB", (640, 512)), fmt)).size == (640, 512)


def test_applies_exif_orientation():
    exif = Image.Exif()
    exif[0x0112] = 6
    assert load_image(encode(Image.new("RGB", (640, 512)), "JPEG", exif=exif)).size == (512, 640)


def test_transparent_png_becomes_rgb_on_white():
    img = load_image(encode(Image.new("RGBA", (512, 512), (0, 0, 0, 0)), "PNG"))
    assert img.mode == "RGB" and img.getpixel((0, 0)) == (255, 255, 255)


def test_too_small_is_422():
    with pytest.raises(ImageError) as e:
        load_image(encode(Image.new("RGB", (511, 800)), "PNG"))
    assert (e.value.status, e.value.detail) == (422, "La foto debe medir al menos 512 × 512 píxeles.")


@pytest.mark.parametrize("data", [b"", b"no soy una imagen", encode(Image.new("RGB", (512, 512)), "JPEG")[:100]])
def test_corrupt_is_415(data):
    with pytest.raises(ImageError) as e:
        load_image(data)
    assert (e.value.status, e.value.detail) == (415, "No pudimos leer la imagen. Usa una foto JPG o PNG.")


@pytest.mark.parametrize("fmt", ["GIF", "WEBP"])
def test_other_formats_are_415(fmt):
    with pytest.raises(ImageError) as e:
        load_image(encode(Image.new("RGB", (512, 512)), fmt))
    assert e.value.status == 415


def test_over_5_mb_is_413():
    with pytest.raises(ImageError) as e:
        load_image(b"x" * (MAX_BYTES + 1))
    assert (e.value.status, e.value.detail) == (413, "La foto pesa más de 5 MB.")


def test_too_many_pixels_is_413(monkeypatch):
    monkeypatch.setattr("app.images.validate.MAX_PIXELS", 512 * 512)
    with pytest.raises(ImageError) as e:
        load_image(encode(Image.new("RGB", (513, 512)), "PNG"))
    assert e.value.status == 413
