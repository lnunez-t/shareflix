import { z } from "zod";
import { HttpError } from "./errors.js";

const uuid = z.uuid();

/** Valide un identifiant de ressource ; 404 s'il est mal formé (pas d'indice sur le format attendu). */
export function idParam(value: unknown): string {
  const parsed = uuid.safeParse(value);
  if (!parsed.success) throw new HttpError(404, "NOT_FOUND", "Ressource introuvable.");
  return parsed.data;
}
