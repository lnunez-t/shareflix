import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env, frontendOrigins } from "./config.js";
import { clientIp, csrfGuard, rateLimiters } from "./middleware/security.js";
import { errorHandler, notFound } from "./middleware/error.js";
import { IMAGE_BODY_LIMIT } from "./lib/images.js";
import { authRouter } from "./routes/auth.routes.js";
import { catalogRouter } from "./routes/catalog.routes.js";
import { groupsRouter } from "./routes/groups.routes.js";
import { listsRouter } from "./routes/lists.routes.js";
import { meRouter, usersRouter } from "./routes/me.routes.js";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", env.TRUST_PROXY);

  app.use(helmet());
  app.use(
    cors({
      origin: frontendOrigins,
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
      allowedHeaders: ["Content-Type"],
    }),
  );
  app.use(rateLimiters.global);
  // Corps JSON limité à 10 Ko, sauf pour l'envoi d'une photo (profil ou groupe).
  const smallJson = express.json({ limit: "10kb" });
  const imageJson = express.json({ limit: IMAGE_BODY_LIMIT });
  const isImageUpload = (method: string, path: string) =>
    method === "PUT" && (path === "/me/avatar" || /^\/groups\/[^/]+\/photo$/.test(path));
  app.use((req, res, next) => (isImageUpload(req.method, req.path) ? imageJson : smallJson)(req, res, next));
  app.use(cookieParser());
  app.use(csrfGuard);

  app.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });
  // Diagnostic : l'IP que l'API attribue à la personne qui appelle (la sienne, rien d'autre).
  // Deux appareils sur deux réseaux différents doivent obtenir deux IP différentes.
  app.get("/health/ip", (req, res) => {
    res.json(clientIp(req));
  });
  app.use("/auth", authRouter);
  app.use("/catalog", catalogRouter);
  app.use("/groups", groupsRouter);
  app.use("/lists", listsRouter);
  app.use("/me", meRouter);
  app.use("/users", usersRouter);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
