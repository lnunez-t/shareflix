# syntax=docker/dockerfile:1

# ---------- Dépendances (dev incluses : TypeScript, Prisma CLI) ----------
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY prisma.config.ts tsconfig.json ./
COPY prisma ./prisma
COPY src ./src
# prisma generate n'a pas besoin de base, mais prisma.config.ts lit DATABASE_URL.
RUN DATABASE_URL="postgresql://build@localhost/build" npx prisma generate && npx tsc

# ---------- Migrations (image avec la CLI Prisma, lancée une fois avant l'API) ----------
FROM build AS migrate
CMD ["npx", "prisma", "migrate", "deploy"]

# ---------- Exécution : dépendances de production uniquement ----------
FROM node:22-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4000)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/index.js"]
