import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { constantTimeEqual } from "@/lib/gateway/util";
import { reconcilePendingPayments } from "@/lib/gateway/service";
import { GatewayNotConfiguredError } from "@/lib/gateway";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Re-check pending online payments (attempts older than 2 minutes) with their provider and expire
 * stale links. Covers lost notifications. Runs daily (vercel.json) and when staff open the Dashboard or
 * Payments page. Protected by `Authorization: Bearer $CRON_SECRET` or a signed-in user with payments:view.
 */
async function handle(req: NextRequest) {
  const auth = req.headers.get("authorization") || "";
  const secret = process.env.CRON_SECRET;
  let allowed = !!secret && auth.startsWith("Bearer ") && constantTimeEqual(auth.slice(7).trim(), secret);
  if (!allowed) {
    const user = await getCurrentUser();
    allowed = !!user && can(user.role, "payments:view");
  }
  if (!allowed) return Response.json({ error: "unauthorized" }, { status: 401 });
  try {
    const result = await reconcilePendingPayments();
    return Response.json({ ok: true, ...result }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof GatewayNotConfiguredError) return Response.json({ ok: false, error: "gateway not configured" }, { status: 503 });
    console.error("[payments] reconcile sweep failed", e);
    return Response.json({ ok: false, error: "internal error" }, { status: 500 });
  }
}

export const GET = handle;
export const POST = handle;
