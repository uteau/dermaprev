"""Validación de la foto en memoria. Nada de lo que pasa por aquí se escribe en disco."""

import io

from PIL import Image, ImageOps, UnidentifiedImageError

MAX_BYTES = 5 * 1024 * 1024
MIN_SIDE = 512
MAX_PIXELS = 40_000_000
FORMATS = {"JPEG", "PNG"}

UNREADABLE = "No pudimos leer la imagen. Usa una foto JPG o PNG."


class ImageError(Exception):
    def __init__(self, status: int, detail: str):
        super().__init__(detail)
        self.status = status
        self.detail = detail


def load_image(data: bytes) -> Image.Image:
    """Devuelve la foto en RGB, derecha según EXIF y con al menos MIN_SIDE por lado."""
    if len(data) > MAX_BYTES:
        raise ImageError(413, "La foto pesa más de 5 MB.")
    try:
        img = Image.open(io.BytesIO(data), formats=sorted(FORMATS))
    except Image.DecompressionBombError:
        raise ImageError(413, "La foto tiene demasiados píxeles.") from None
    except (UnidentifiedImageError, OSError, ValueError):
        raise ImageError(415, UNREADABLE) from None

    # Antes de decodificar: solo se han leído las cabeceras.
    if img.width * img.height > MAX_PIXELS:
        raise ImageError(413, "La foto tiene demasiados píxeles.")

    try:
        img.load()
        img = ImageOps.exif_transpose(img)
        img = _to_rgb(img)
    except Image.DecompressionBombError:
        raise ImageError(413, "La foto tiene demasiados píxeles.") from None
    except (OSError, ValueError, SyntaxError):
        raise ImageError(415, UNREADABLE) from None

    if min(img.size) < MIN_SIDE:
        raise ImageError(422, "La foto debe medir al menos 512 × 512 píxeles.")
    return img


def _to_rgb(img: Image.Image) -> Image.Image:
    if img.mode == "P" and "transparency" in img.info:
        img = img.convert("RGBA")
    if img.mode in ("RGBA", "LA", "PA"):
        rgba = img.convert("RGBA")
        background = Image.new("RGB", rgba.size, (255, 255, 255))
        background.paste(rgba, mask=rgba.getchannel("A"))
        return background
    return img.convert("RGB")
