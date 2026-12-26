import "dotenv/config";
import path from "node:path";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";

async function main() {
  const url =
    process.env.DATABASE_URL_UNPOOLED?.trim() ||
    process.env.POSTGRES_URL_NON_POOLING?.trim() ||
    process.env.DATABASE_URL?.trim();

  if (!url) {
    console.log("Skipping db:migrate (DATABASE_URL is not set).");
    return;
  }

  const client = postgres(url, {
    max: 1,
    // Neon's pooler (PgBouncer, transaction mode) does not keep prepared statements across transactions.
    prepare: !url.includes("-pooler."),
  });

  try {
    const db = drizzle(client);
    const migrationsFolder = path.join(process.cwd(), "drizzle");
    await migrate(db, { migrationsFolder });
    console.log("✓ Database migrations are up to date.");
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("Database migration failed:", err);
  process.exit(1);
});
