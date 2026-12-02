/** WhatsApp / email text for a payment link (shared by server and client components). */
export function linkMessage(o: { customerName: string; bookingRef: string; packageName: string; amountLabel: string; url: string; expires: string }) {
  const first = o.customerName.split(/\s+/)[0] || "there";
  return `Hello ${first}, here is your secure WiseAfrica payment link for booking ${o.bookingRef} (${o.packageName}): ${o.amountLabel}.\n${o.url}\nYou can pay by card. The link is valid until ${o.expires}. Thank you!`;
}
