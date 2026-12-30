import { z } from "zod";
import { AuthError, UserError } from "@/lib/errors";
import { describeError } from "@/lib/log-error";

/** Standard return shape for server actions used with useActionState. */
export type ActionResult<T = unknown> =
  | { ok: true; message?: string; data?: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

export const initialActionState: ActionResult = { ok: true };

/** Wrap a server action body: converts zod/auth errors into ActionResult. */
export async function runAction<T>(fn: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof z.ZodError) {
      const fieldErrors: Record<string, string[]> = {};
      for (const issue of e.issues) {
        const k = issue.path.join(".") || "_";
        (fieldErrors[k] ??= []).push(issue.message);
      }
      return { ok: false, error: e.issues[0]?.message ?? "Invalid input.", fieldErrors };
    }
    if (e instanceof AuthError || e instanceof UserError) return { ok: false, error: e.message };
    // Let Next.js redirect()/notFound() errors propagate
    if (e && typeof e === "object" && "digest" in e && typeof (e as { digest: unknown }).digest === "string") {
      const d = (e as { digest: string }).digest;
      if (d.startsWith("NEXT_REDIRECT") || d.startsWith("NEXT_HTTP_ERROR_FALLBACK")) throw e;
    }
    console.error("[action]", describeError(e));
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}
