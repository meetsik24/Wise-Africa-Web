import Link from "next/link";
import { isValidPublicToken } from "@/lib/gateway/util";

/** Customer pressed "cancel" on the hosted checkout. Nothing changes here; the link stays usable. */
export default async function PayCancelPage({ searchParams }: PageProps<"/pay/cancel">) {
  const sp = await searchParams;
  const token = typeof sp.token === "string" && isValidPublicToken(sp.token) ? sp.token : null;
  return (
    <div className="card p-6 text-center sm:p-8">
      <h1 className="font-display text-2xl font-bold text-navy-900">Payment cancelled</h1>
      <p className="mt-2 text-slate-600">You left the secure checkout before paying. You have not been charged.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        {token && (
          <Link href={`/pay/${token}`} className="btn btn-gold">
            Try again
          </Link>
        )}
        <Link href="/contact" className="btn btn-outline">
          Contact us
        </Link>
      </div>
    </div>
  );
}
