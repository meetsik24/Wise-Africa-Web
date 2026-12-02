"use server";

import { z } from "zod";
import { and, eq, gt, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { loginAttempts, users } from "@/db/schema";
import { clientIp, createSession, destroySession, getCurrentUser, verifyPassword } from "@/lib/auth";
import { audit } from "@/lib/server/common";

const LoginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email."),
  password: z.string().min(1, "Enter your password.").max(200),
  next: z.string().optional(),
});

export type LoginState = { error?: string };

const MAX_FAILS = 5;
const WINDOW_MIN = 15;

// Dummy hash so unknown emails take the same time as wrong passwords
const DUMMY_HASH = "$2b$12$ga47aklFHSXnmnV.VHbL4e6rvxNDieSoygMGIfTLXPO42JGL10W/q";

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = LoginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    next: formData.get("next") ?? undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { email, password, next } = parsed.data;
  const ip = await clientIp();

  const since = sql`now() - make_interval(mins => ${WINDOW_MIN})`;
  const [{ fails }] = await db
    .select({ fails: sql<number>`count(*)::int` })
    .from(loginAttempts)
    .where(
      and(
        eq(loginAttempts.success, false),
        gt(loginAttempts.createdAt, since),
        sql`${loginAttempts.key} in (${`email:${email}`}, ${`ip:${ip}`})`,
      ),
    );
  if (fails >= MAX_FAILS * 2) {
    return { error: `Too many failed attempts. Try again in ${WINDOW_MIN} minutes.` };
  }

  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  const ok = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);

  if (!user || !ok || !user.active) {
    await db.insert(loginAttempts).values([
      { key: `email:${email}`, success: false },
      { key: `ip:${ip}`, success: false },
    ]);
    return { error: "Incorrect email or password." };
  }

  await db.insert(loginAttempts).values({ key: `email:${email}`, success: true });
  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));
  await createSession(user);
  await audit(user.id, "login", "user", user.id);

  const dest = next && next.startsWith("/admin") && !next.startsWith("//") ? next : "/admin";
  redirect(dest);
}

export async function logoutAction() {
  const u = await getCurrentUser();
  if (u) await audit(u.id, "logout", "user", u.id);
  await destroySession();
  redirect("/admin/login");
}
