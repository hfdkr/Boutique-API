import "dotenv/config";
import { defineConfig } from "prisma/config";

// Prisma 7 reads the database URL for migrations from this file
// (a "url" in schema.prisma is no longer allowed).
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // process.env (not Prisma's env() helper) so that "prisma generate"
    // also works before .env is filled in.
    url: process.env.DATABASE_URL,
  },
});
