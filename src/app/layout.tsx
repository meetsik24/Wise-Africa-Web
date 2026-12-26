import type { Metadata } from "next";
import { Inter, Urbanist, Dancing_Script } from "next/font/google";
import { getSettings } from "@/lib/server/common";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const urbanist = Urbanist({ variable: "--font-urbanist", subsets: ["latin"] });
const dancing = Dancing_Script({ variable: "--font-dancing", subsets: ["latin"] });

export async function generateMetadata(): Promise<Metadata> {
  let googleVerification: string | null = null;
  try {
    const s = await getSettings();
    googleVerification = s.googleSiteVerification;
  } catch {
    // Allow static build steps without a live database connection
  }

  return {
    metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
    title: {
      default: "WiseAfrica Travel & Tours | Zanzibar Tours & Tanzania Safaris",
      template: "%s | WiseAfrica Travel & Tours",
    },
    description:
      "Zanzibar day tours, airport transfers, car hire and Tanzania national-park safaris from a Zanzibar-based tour company. Shared and private tours with clear prices.",
    icons: { icon: [{ url: "/brand/favicon-64.png", type: "image/png" }], apple: "/brand/apple-touch-icon.png" },
    ...(googleVerification ? { verification: { google: googleVerification } } : {}),
  };
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${urbanist.variable} ${dancing.variable} h-full`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
