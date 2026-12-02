import { isTestMode } from "@/lib/gateway";

/** Visible warning whenever the simulated gateway is active (no real money moves). */
export function TestModeBanner({ className = "" }: { className?: string }) {
  if (!isTestMode()) return null;
  return (
    <div role="status" className={`rounded-lg border-2 border-dashed border-amber-400 bg-amber-50 px-4 py-2 text-sm text-amber-900 ${className}`}>
      <strong className="mr-1 tracking-wide">TEST MODE</strong>
      PayGrid credentials are not configured — payments use the local simulator. No real money is charged.
    </div>
  );
}
