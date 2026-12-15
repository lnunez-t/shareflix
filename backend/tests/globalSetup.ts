import { execSync } from "node:child_process";

export default function setup() {
  execSync("npx prisma migrate deploy", {
    stdio: "inherit",
    env: {
      ...process.env,
      DATABASE_URL: "postgresql://shareflix:shareflix@localhost:5432/shareflix_test?schema=public",
    },
  });
}
