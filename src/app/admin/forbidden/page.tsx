import Link from "next/link";

export const metadata = { title: "Access denied", robots: { index: false } };

export default function Forbidden() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <div className="card max-w-md p-8 text-center">
        <h1 className="text-xl font-bold text-navy-900">Access denied</h1>
        <p className="mt-2 text-sm text-slate-500">Your role does not have permission to open this page. Ask a Super Admin if you need access.</p>
        <Link href="/admin" className="btn btn-primary mt-6">
          Back to dashboard
        </Link>
      </div>
    </div>
  );
}
