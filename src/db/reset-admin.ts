/* Reset (or create) a super admin's password.
 * Usage: ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='new-password' pnpm admin:reset
 * Also clears failed login attempts and signs out existing sessions for that user.
 */
import "dotenv/config";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import bcrypt from "bcryptjs";
import { eq, sql } from "drizzle-orm";
import * as s from "./schema";

async function main() {
  const email = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || "";
  if (!email || password.length < 10) {
    console.error("Set ADMIN_EMAIL and ADMIN_PASSWORD (10+ characters).");
    process.exit(1);
  }
  const client = postgres(process.env.DATABASE_URL!, { max: 1 });
  const db = drizzle(client, { schema: s });
  const passwordHash = await bcrypt.hash(password, 12);
  const [existing] = await db.select().from(s.users).where(eq(s.users.email, email));
  if (existing) {
    await db
      .update(s.users)
      .set({ passwordHash, active: true, sessionVersion: sql`${s.users.sessionVersion} + 1` })
      .where(eq(s.users.id, existing.id));
    console.log(`✓ password reset for ${email} (role: ${existing.role}); account active; old sessions signed out`);
  } else {
    await db.insert(s.users).values({ name: "Administrator", email, passwordHash, role: "super_admin" });
    console.log(`✓ super admin created: ${email}`);
  }
  await db.delete(s.loginAttempts).where(eq(s.loginAttempts.key, `email:${email}`));
  await client.end();
}
main();
