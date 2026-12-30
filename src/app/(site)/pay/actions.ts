"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { rateLimit } from "@/lib/server/common";
import { getBaseUrl, GatewayNotConfiguredError } from "@/lib/gateway";
import { isIsoCountry } from "@/lib/gateway/countries";
import { isValidPublicToken, normalizePhone } from "@/lib/gateway/util";
import { startCheckoutCore } from "@/lib/gateway/service";

export type CheckoutState = { error?: string; fieldErrors?: Record<string, string>; values?: Record<string, string> };

const text = (max: number, label: string) => z.string().trim().min(1, `${label} is required`).max(max);

const base = z.object({
  token: z.string().refine(isValidPublicToken, "Invalid link"),
  firstname: text(60, "First name"),
  lastname: text(60, "Last name"),
  email: z.string().trim().email("Enter a valid email").max(200),
  phone: text(30, "Phone"),
});
const cardSchema = base.extend({
  method: z.literal("card"),
  address: text(120, "Address"),
  city: text(60, "City"),
  state: text(60, "State / region"),
  postcode: text(20, "Postcode"),
  country: z
    .string()
    .trim()
    .toUpperCase()
    .refine((c) => isIsoCountry(c), "Choose your country"),
});
const mobileSchema = base.extend({ method: z.literal("mobile") });
/** One hosted page for every method: the provider asks for card or mobile money details itself. */
const onlineSchema = base.extend({ method: z.literal("online") });
const schema = z.discriminatedUnion("method", [cardSchema, mobileSchema, onlineSchema]);

/** Customer clicked "Pay securely": create (or reuse) the provider payment just-in-time. */
export async function startCheckoutAction(_prev: CheckoutState, fd: FormData): Promise<CheckoutState> {
  if (!(await rateLimit("pay-start", 10, 300))) return { error: "Too many attempts. Please wait a few minutes and try again." };
  const raw = Object.fromEntries(
    ["token", "method", "firstname", "lastname", "email", "phone", "address", "city", "state", "postcode", "country"].map((k) => [k, String(fd.get(k) ?? "").slice(0, 200)]),
  );
  const values = { ...raw, token: "" }; // echoed back so the form keeps what the customer typed
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0] ?? "_")] ??= i.message;
    return { error: "Please check the highlighted fields.", fieldErrors, values };
  }
  const d = parsed.data;
  const phone = normalizePhone(d.phone);
  if (!phone) return { error: "Please check the highlighted fields.", fieldErrors: { phone: "Enter your phone number with country code, e.g. +44 7700 900123" }, values };

  let result;
  try {
    result = await startCheckoutCore({
      token: d.token,
      method: d.method,
      baseUrl: await getBaseUrl(),
      billing:
        d.method === "card"
          ? { firstname: d.firstname, lastname: d.lastname, email: d.email, phone, address: d.address, city: d.city, state: d.state, postcode: d.postcode, country: d.country }
          : { firstname: d.firstname, lastname: d.lastname, email: d.email, phone },
    });
  } catch (e) {
    if (e instanceof GatewayNotConfiguredError) return { error: e.message, values };
    console.error("[payments] start checkout failed", e);
    return { error: "The payment could not be started. Please try again in a few minutes or contact us.", values };
  }
  if (!result.ok) return { error: result.error, values };
  redirect(result.redirectTo);
}
