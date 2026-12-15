import { Router, type CookieOptions, type Request, type Response } from "express";
import { z } from "zod";
import { authConfig, env, isProd } from "../config.js";
import { PASSWORD_MAX_LENGTH } from "../lib/passwordPolicy.js";
import { usernameSchema } from "../lib/username.js";
import { requireAuth } from "../middleware/auth.js";
import { rateLimiters } from "../middleware/security.js";
import * as auth from "../services/auth.service.js";

export const authRouter = Router();

// ---------- Validation des entrées ----------

const email = z.email("Adresse e-mail invalide.").max(254);
const password = z.string().min(1, "Mot de passe requis.").max(PASSWORD_MAX_LENGTH);
const token = z.string().min(20).max(200);

const registerSchema = z
  .object({
    name: z.string().trim().min(2, "Nom trop court.").max(60, "Nom trop long."),
    username: usernameSchema,
    email,
    password,
    confirmPassword: z.string(),
    acceptTerms: z.literal(true, { error: "Tu dois accepter les conditions d'utilisation." }),
  })
  .refine((d) => d.password === d.confirmPassword, {
    path: ["confirmPassword"],
    message: "Les mots de passe ne correspondent pas.",
  });

const loginSchema = z.object({ email, password });
const forgotSchema = z.object({ email });
const resetSchema = z
  .object({ token, password, confirmPassword: z.string() })
  .refine((d) => d.password === d.confirmPassword, {
    path: ["confirmPassword"],
    message: "Les mots de passe ne correspondent pas.",
  });

// ---------- Cookies ----------

/** Chemin vu par le navigateur : /auth, ou /api/auth quand le frontend relaie l'API. */
const REFRESH_COOKIE_PATH = `${env.API_PUBLIC_PATH}/auth`;

const baseCookie: CookieOptions = {
  httpOnly: true,
  secure: isProd,
  sameSite: "strict",
};

function setSessionCookies(res: Response, session: auth.Session) {
  res.cookie(authConfig.cookies.access, session.accessToken, {
    ...baseCookie,
    path: "/",
    maxAge: authConfig.accessTokenTtlSeconds * 1000,
  });
  res.cookie(authConfig.cookies.refresh, session.refreshToken, {
    ...baseCookie,
    path: REFRESH_COOKIE_PATH, // n'est envoyé qu'aux routes d'authentification
    maxAge: authConfig.refreshTokenTtlSeconds * 1000,
  });
  res.cookie(authConfig.cookies.session, "1", { ...sessionHintCookie, maxAge: authConfig.refreshTokenTtlSeconds * 1000 });
}

/** Lax (et non Strict) : un lien d'invitation ouvert depuis une autre appli doit voir l'indicateur. */
const sessionHintCookie: CookieOptions = {
  httpOnly: false,
  secure: isProd,
  sameSite: "lax",
  path: "/",
  domain: env.COOKIE_DOMAIN,
};

export function clearSessionCookies(res: Response) {
  res.clearCookie(authConfig.cookies.access, { ...baseCookie, path: "/" });
  res.clearCookie(authConfig.cookies.refresh, { ...baseCookie, path: REFRESH_COOKIE_PATH });
  res.clearCookie(authConfig.cookies.session, sessionHintCookie);
}

function meta(req: Request): auth.ClientMeta {
  return { ip: req.ip, userAgent: req.get("user-agent") };
}

// ---------- Routes ----------

authRouter.post("/register", rateLimiters.register, async (req, res) => {
  const body = registerSchema.parse(req.body);
  const session = await auth.register(body, meta(req));
  setSessionCookies(res, session);
  res.status(201).json({ user: session.user });
});

authRouter.post("/login", rateLimiters.login, async (req, res) => {
  const body = loginSchema.parse(req.body);
  const session = await auth.login(body, meta(req));
  setSessionCookies(res, session);
  res.json({ user: session.user });
});

authRouter.post("/refresh", rateLimiters.refresh, async (req, res) => {
  const raw = req.cookies?.[authConfig.cookies.refresh];
  if (typeof raw !== "string" || !raw) {
    clearSessionCookies(res);
    return res.status(401).json({ error: { code: "INVALID_REFRESH_TOKEN", message: "Session expirée." } });
  }
  try {
    const session = await auth.refresh(raw, meta(req));
    setSessionCookies(res, session);
    res.json({ user: session.user });
  } catch (err) {
    // En cas de course entre onglets, on garde les cookies (l'autre onglet vient de les renouveler).
    if (!(err instanceof Error && "code" in err && err.code === "REFRESH_RACE")) clearSessionCookies(res);
    throw err;
  }
});

authRouter.post("/logout", async (req, res) => {
  await auth.logout(req.cookies?.[authConfig.cookies.refresh]);
  clearSessionCookies(res);
  res.status(204).end();
});

authRouter.get("/me", requireAuth, async (req, res) => {
  const user = await auth.getUser(req.userId!);
  res.json({ user });
});

authRouter.post("/forgot-password", rateLimiters.forgotPassword, async (req, res) => {
  const { email } = forgotSchema.parse(req.body);
  await auth.forgotPassword(email);
  // Toujours la même réponse, que le compte existe ou non.
  res.status(202).json({
    message: "Si un compte existe avec cette adresse, un lien de réinitialisation vient d'être envoyé.",
  });
});

authRouter.post("/reset-password/verify", rateLimiters.resetPassword, async (req, res) => {
  const { token: raw } = z.object({ token }).parse(req.body);
  const result = await auth.checkResetToken(raw);
  res.json({ valid: true, expiresAt: result.expiresAt });
});

authRouter.post("/reset-password", rateLimiters.resetPassword, async (req, res) => {
  const body = resetSchema.parse(req.body);
  await auth.resetPassword(body.token, body.password);
  clearSessionCookies(res);
  res.json({ message: "Mot de passe réinitialisé." });
});

authRouter.post("/verify-email", rateLimiters.resetPassword, async (req, res) => {
  const { token: raw } = z.object({ token }).parse(req.body);
  await auth.verifyEmail(raw);
  res.json({ message: "Adresse e-mail confirmée." });
});

authRouter.post("/resend-verification", rateLimiters.forgotPassword, requireAuth, async (req, res) => {
  const result = await auth.resendVerification(req.userId!);
  res.status(result.alreadyVerified ? 200 : 202).json(result);
});

const changeSchema = z
  .object({ currentPassword: password, password, confirmPassword: z.string() })
  .refine((d) => d.password === d.confirmPassword, {
    path: ["confirmPassword"],
    message: "Les mots de passe ne correspondent pas.",
  });

authRouter.post("/change-password", rateLimiters.resetPassword, requireAuth, async (req, res) => {
  const body = changeSchema.parse(req.body);
  const session = await auth.changePassword(req.userId!, body.currentPassword, body.password, meta(req));
  setSessionCookies(res, session);
  res.json({ user: session.user });
});
