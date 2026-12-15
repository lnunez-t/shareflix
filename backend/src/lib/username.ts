import { z } from "zod";
import { Prisma } from "../generated/prisma/client.js";
import { HttpError } from "./errors.js";

/** Pseudo public : 3–20 caractères, lettres minuscules, chiffres et « _ ». Saisi sans le « @ ». */
export const usernameSchema = z
  .string()
  .trim()
  .transform((u) => u.replace(/^@/, "").toLowerCase())
  .pipe(
    z
      .string()
      .min(3, "Pseudo trop court (3 caractères minimum).")
      .max(20, "Pseudo trop long (20 caractères maximum).")
      .regex(/^[a-z0-9_]+$/, "Lettres, chiffres et « _ » uniquement."),
  );

export const usernameTaken = () => new HttpError(409, "USERNAME_TAKEN", "Ce pseudo est déjà pris.");

/** Conflit d'unicité Prisma sur le pseudo (course entre deux inscriptions). */
export function isUsernameConflict(err: unknown) {
  return (
    err instanceof Prisma.PrismaClientKnownRequestError &&
    err.code === "P2002" &&
    JSON.stringify(err.meta ?? {}).includes("username")
  );
}
