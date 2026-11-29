// Validación y reducción de la foto en el navegador, antes de enviarla.
// El servidor vuelve a validar todo; esto solo evita esperas y rechazos evitables.

export const MAX_BYTES = 5 * 1024 * 1024;
export const MIN_SIDE = 512;
export const TARGET_SIDE = 2048;

const NOT_JPEG_PNG = "Usa una foto JPG o PNG.";
const TOO_SMALL = "La foto debe medir al menos 512 × 512 píxeles. Acércate un poco más.";
const UNREADABLE = "No pudimos leer la imagen. Prueba con otra foto.";

function isJpegOrPng(file: File) {
  if (file.type) return file.type === "image/jpeg" || file.type === "image/png";
  return /\.(jpe?g|png)$/i.test(file.name);
}

/**
 * Devuelve la foto lista para subir: la misma si pesa 5 MB o menos, o una
 * copia JPEG con el lado mayor en 2.048 px si pesa más. Lanza `Error` con un
 * mensaje para la persona si no es JPG/PNG, no se puede leer o es muy pequeña.
 */
export async function prepareImage(file: File): Promise<Blob> {
  if (!isJpegOrPng(file)) throw new Error(NOT_JPEG_PNG);

  let bitmap: ImageBitmap;
  try {
    // "from-image" aplica la orientación EXIF, así las medidas son las reales.
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error(UNREADABLE);
  }

  try {
    const { width, height } = bitmap;
    if (Math.min(width, height) < MIN_SIDE) throw new Error(TOO_SMALL);
    if (file.size <= MAX_BYTES) return file;

    // Reducir sin dejar el lado menor por debajo del mínimo que exige el servidor.
    const scale = Math.min(
      1,
      Math.max(TARGET_SIDE / Math.max(width, height), MIN_SIDE / Math.min(width, height)),
    );
    const w = Math.round(width * scale);
    const h = Math.round(height * scale);
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error(UNREADABLE);
    ctx.fillStyle = "#fff"; // JPEG no tiene transparencia: fondo blanco como en el servidor
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bitmap, 0, 0, w, h);

    for (const quality of [0.9, 0.8, 0.7]) {
      const blob = await canvas.convertToBlob({ type: "image/jpeg", quality });
      if (blob.size <= MAX_BYTES) return blob;
    }
    throw new Error(UNREADABLE);
  } finally {
    bitmap.close();
  }
}
