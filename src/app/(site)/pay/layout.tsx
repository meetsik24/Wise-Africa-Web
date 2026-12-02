import type { Metadata } from "next";
import { TestModeBanner } from "@/components/admin/payments/test-mode-banner";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Secure payment",
  robots: { index: false, follow: false, nocache: true },
  // payment links carry a secret token: never leak it via Referer to the gateway or elsewhere
  referrer: "no-referrer",
};

export default function PayLayout({ children }: LayoutProps<"/pay">) {
  return (
    <div className="bg-sand-50/50 py-10">
      <div className="mx-auto max-w-2xl px-4">
        <TestModeBanner className="mb-6" />
        {children}
      </div>
    </div>
  );
}
