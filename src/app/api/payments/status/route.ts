import type { NextRequest } from "next/server";
import { rateLimit } from "@/lib/server/common";
import { isValidPublicToken } from "@/lib/gateway/util";
import { getLinkByToken, publicStatus, reconcilePayment } from "@/lib/gateway/service";
import { GATEWAY_DB_PROVIDER } from "@/lib/gateway";

export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });

/**
 * Public poll endpoint for /pay/return. Returns ONLY a status word. Reads our DB; while a checkout
 * is still pending it triggers a server-to-server re-query, throttled to one PayGrid call per
 * attempt every 15 s (PayGrid allows 60 requests/min per API key).
 */
export async function GET(req: NextRequest) {
  if (!(await rateLimit("pay-status", 40, 60))) return json({ status: "rate_limited" }, 429);
  const token = req.nextUrl.searchParams.get("token");
  if (!isValidPublicToken(token)) return json({ status: "not_found" }, 404);
  const link = await getLinkByToken(token);
  if (!link) return json({ status: "not_found" }, 404);

  let status = publicStatus(link.payment);
  if (status === "pending" && link.payment.provider === GATEWAY_DB_PROVIDER) {
    try {
      await reconcilePayment(link.payment.id, "return_page", { allowRefresh: true });
      const fresh = await getLinkByToken(token);
      if (fresh) status = publicStatus(fresh.payment);
    } catch (e) {
      console.warn("[payments] status re-query failed", e);
    }
  }
  return json({ status });
}
