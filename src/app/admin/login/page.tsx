import Image from "next/image";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Staff sign in", robots: { index: false, follow: false } };

export default async function LoginPage({ searchParams }: PageProps<"/admin/login">) {
  if (await getCurrentUser()) redirect("/admin");
  const { next } = await searchParams;
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-navy-900 to-navy-700 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-xl">
        <div className="mb-6 flex flex-col items-center text-center">
          <Image src="/brand/logo-mark.png" alt="WiseAfrica" width={72} height={72} />
          <h1 className="mt-3 text-xl font-bold text-navy-900">Staff sign in</h1>
          <p className="text-sm text-slate-500">WiseAfrica Travel & Tours admin</p>
        </div>
        <LoginForm next={typeof next === "string" ? next : undefined} />
      </div>
    </div>
  );
}
