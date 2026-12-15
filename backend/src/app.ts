import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "./config.js";
import { csrfGuard, rateLimiters } from "./middleware/security.js";
import { errorHandler, notFound } from "./middleware/error.js";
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
      origin: env.FRONTEND_URL,
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
      allowedHeaders: ["Content-Type"],
    }),
  );
  app.use(rateLimiters.global);
  app.use(express.json({ limit: "10kb" }));
  app.use(cookieParser());
  app.use(csrfGuard);

  app.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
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
