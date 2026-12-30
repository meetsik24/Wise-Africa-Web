import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users, type Role, type User } from "@/db/schema";
import { can, type Permission } from "@/lib/permissions";
import { AuthError } from "@/lib/errors";
import { SESSION_COOKIE, SESSION_TTL_SECONDS, signSession, verifySession } from "@/lib/session";

export { AuthError };

export type CurrentUser = Pick<User, "id" | "name" | "email" | "role" | "active">;

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 12);
}
export async function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

export async function createSession(user: Pick<User, "id" | "role" | "sessionVersion" | "name">) {
  const token = await signSession({ uid: user.id, role: user.role, ver: user.sessionVersion, name: user.name });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function destroySession() {
  (await cookies()).delete(SESSION_COOKIE);
}

/** Current user, validated against the DB (active + session version). Cached per request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const jar = await cookies();
  const session = await verifySession(jar.get(SESSION_COOKIE)?.value);
  if (!session) return null;
  const [u] = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      active: users.active,
      sessionVersion: users.sessionVersion,
    })
    .from(users)
    .where(eq(users.id, session.uid))
    .limit(1);
  if (!u || !u.active || u.sessionVersion !== session.ver) return null;
  return { id: u.id, name: u.name, email: u.email, role: u.role, active: u.active };
});

/** For pages: redirect to login if not signed in. */
export async function requireUser(): Promise<CurrentUser> {
  const u = await getCurrentUser();
  if (!u) redirect("/admin/login");
  return u;
}

/** For pages: render a forbidden page instead of the content. */
export async function requirePermission(permission: Permission): Promise<CurrentUser> {
  const u = await requireUser();
  if (!can(u.role, permission)) redirect("/admin/forbidden");
  return u;
}

/** For server actions any signed-in user may use on their own account. */
export async function assertUser(): Promise<CurrentUser> {
  const u = await getCurrentUser();
  if (!u) throw new AuthError("Your session has expired. Please sign in again.");
  return u;
}

/** For server actions / route handlers: throws instead of redirecting. */
export async function assertPermission(permission: Permission): Promise<CurrentUser> {
  const u = await getCurrentUser();
  if (!u) throw new AuthError("Your session has expired. Please sign in again.");
  if (!can(u.role, permission)) throw new AuthError();
  return u;
}

export async function assertRole(roles: Role[]): Promise<CurrentUser> {
  const u = await getCurrentUser();
  if (!u) throw new AuthError("Your session has expired. Please sign in again.");
  if (!roles.includes(u.role)) throw new AuthError();
  return u;
}

export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}
