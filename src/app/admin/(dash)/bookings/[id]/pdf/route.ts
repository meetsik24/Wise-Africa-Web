import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { buildBookingPdf, loadBookingOrder } from "@/lib/server/booking-pdf";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Downloads the booking order as a PDF file. ?inline=1 opens it in the browser instead. */
export async function GET(req: NextRequest, ctx: RouteContext<"/admin/bookings/[id]/pdf">) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL(`/admin/login?next=${encodeURIComponent(req.nextUrl.pathname)}`, req.url));
  if (!can(user.role, "bookings:view")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const order = await loadBookingOrder(id);
  if (!order) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const pdf = await buildBookingPdf(order);
  const filename = `booking-${order.b.reference}.pdf`.replace(/[^\w.-]/g, "_");
  const disposition = req.nextUrl.searchParams.get("inline") === "1" ? "inline" : "attachment";
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${disposition}; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
