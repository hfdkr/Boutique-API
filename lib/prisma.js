import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

// Single Prisma Client shared by every route, so the app opens one PostgreSQL
// connection pool instead of one per router.
// Prisma 7 connects through a driver adapter (the "pg" package).
// DATABASE_URL comes from .env locally (loaded first in server.js) and from the
// project's Environment Variables on Vercel.
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });

const prisma = new PrismaClient({ adapter });

export default prisma;
