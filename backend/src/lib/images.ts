import type { Response } from "express";
import { z } from "zod";
import { HttpError } from "./errors.js";

/** Taille maximale d'une image décodée. Le client envoie des carrés de 512 px, bien en dessous. */
export const MAX_IMAGE_BYTES = 512 * 1024;
/** Limite du corps JSON pour les routes d'envoi d'image (base64 ≈ +33 %). */
export const IMAGE_BODY_LIMIT = "800kb";

type ImageType = "image/jpeg" | "image/png" | "image/webp";

/** Signatures binaires : le type annoncé doit correspondre au contenu réel. */
function detectType(data: Buffer): ImageType | null {
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return "image/jpeg";
  if (data.length >= 8 && data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return "image/png";
  }
  if (data.length >= 12 && data.toString("latin1", 0, 4) === "RIFF" && data.toString("latin1", 8, 12) === "WEBP") {
    return "image/webp";
  }
  return null;
}

export const imageBodySchema = z.object({
  image: z.string().max(1_000_000).regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/, "Image invalide."),
});

/** Décode une data URL envoyée par le client et vérifie format et taille. */
export function parseImage(body: unknown): { mimeType: ImageType; data: Uint8Array<ArrayBuffer> } {
  const { image } = imageBodySchema.parse(body);
  const data = Buffer.from(image.slice(image.indexOf(",") + 1), "base64");
  if (data.length > MAX_IMAGE_BYTES) {
    throw new HttpError(413, "IMAGE_TOO_LARGE", "Image trop volumineuse (512 Ko maximum).");
  }
  const mimeType = detectType(data);
  if (!mimeType || !image.startsWith(`data:${mimeType};`)) {
    throw new HttpError(400, "INVALID_IMAGE", "Format d'image non pris en charge (JPEG, PNG ou WebP).");
  }
  return { mimeType, data: new Uint8Array(data) };
}

/** Envoie une image stockée. L'URL contient la version : on peut la garder en cache longtemps. */
export function sendImage(res: Response, image: { mimeType: string; data: Uint8Array }) {
  res.set({
    "Content-Type": image.mimeType,
    "Cache-Control": "private, max-age=31536000, immutable",
    // Chargée par <img> depuis le frontend (même site, autre port).
    "Cross-Origin-Resource-Policy": "same-site",
    "Content-Disposition": "inline",
  });
  res.send(Buffer.from(image.data));
}

export function avatarUrl(u: { id: string; avatarUpdatedAt: Date | null }) {
  return u.avatarUpdatedAt ? `/users/${u.id}/avatar?v=${u.avatarUpdatedAt.getTime()}` : null;
}

export function groupPhotoUrl(g: { id: string; photoUpdatedAt: Date | null }) {
  return g.photoUpdatedAt ? `/groups/${g.id}/photo?v=${g.photoUpdatedAt.getTime()}` : null;
}
