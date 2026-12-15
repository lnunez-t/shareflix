/** Taille (en pixels) des photos envoyées : carré recadré au centre. */
const SIZE = 512;
/** Limite côté serveur : 512 Ko décodés. */
const MAX_BYTES = 512 * 1024;

export const ACCEPTED_IMAGE_TYPES = "image/jpeg,image/png,image/webp";

/**
 * Recadre l'image au centre, la réduit à 512×512 et la ré-encode (WebP, ou JPEG si le navigateur
 * ne sait pas produire de WebP). Le ré-encodage retire aussi les métadonnées (EXIF, position GPS…).
 */
export async function prepareImage(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Choisis une image (JPEG, PNG ou WebP).");
  if (file.size > 20 * 1024 * 1024) throw new Error("Image trop lourde (20 Mo maximum).");

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("Impossible de lire cette image.");
  }
  const side = Math.min(bitmap.width, bitmap.height);
  const out = Math.min(SIZE, side);
  const canvas = document.createElement("canvas");
  canvas.width = out;
  canvas.height = out;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, out, out);
  bitmap.close();

  let dataUrl = canvas.toDataURL("image/webp", 0.85);
  if (!dataUrl.startsWith("data:image/webp")) dataUrl = canvas.toDataURL("image/jpeg", 0.85);
  const bytes = Math.floor(((dataUrl.length - dataUrl.indexOf(",") - 1) * 3) / 4);
  if (bytes > MAX_BYTES) throw new Error("Image trop lourde après compression.");
  return dataUrl;
}
