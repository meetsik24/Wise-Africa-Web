"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import {
  LayoutDashboard,
  CalendarCheck,
  CreditCard,
  Users,
  Map,
  Tags,
  Car,
  FileText,
  BookOpen,
  Compass,
  Images,
  Type,
  SearchCheck,
  CalendarDays,
  BarChart3,
  UserCog,
  Bell,
  Settings,
  ScrollText,
  Menu,
  X,
  Mail,
  LogOut,
} from "lucide-react";
import type { Permission } from "@/lib/permissions";

type NavItem = {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  perm: Permission;
  matchKind?: string;
};

const WORKSPACE: NavItem[] = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard, perm: "dashboard:view" },
  { href: "/admin/bookings", label: "Bookings", icon: CalendarCheck, perm: "bookings:view" },
  { href: "/admin/payments", label: "Payments", icon: CreditCard, perm: "payments:view" },
  { href: "/admin/customers", label: "Customers", icon: Users, perm: "customers:view" },
  { href: "/admin/packages", label: "Tours & Packages", icon: Map, perm: "packages:view" },
  { href: "/admin/categories", label: "Categories", icon: Tags, perm: "packages:view" },
  { href: "/admin/services", label: "Services", icon: Car, perm: "services:edit" },
  { href: "/admin/calendar", label: "Calendar", icon: CalendarDays, perm: "calendar:view" },
  { href: "/admin/reports", label: "Reports", icon: BarChart3, perm: "reports:view" },
  { href: "/admin/messages", label: "Messages", icon: Mail, perm: "messages:view" },
];

const CONTENT_SEO: NavItem[] = [
  { href: "/admin/content?kind=blog", label: "Blog Posts", icon: BookOpen, perm: "content:view", matchKind: "blog" },
  { href: "/admin/content?kind=destination", label: "Destinations", icon: Compass, perm: "content:view", matchKind: "destination" },
  { href: "/admin/content", label: "All Pages & SEO", icon: FileText, perm: "content:view" },
  { href: "/admin/media", label: "Media Library", icon: Images, perm: "media:manage" },
  { href: "/admin/page-text", label: "Page Text", icon: Type, perm: "content:publish" },
  { href: "/admin/seo", label: "SEO & Redirects", icon: SearchCheck, perm: "redirects:edit" },
];

const ADMIN: NavItem[] = [
  { href: "/admin/staff", label: "Staff", icon: UserCog, perm: "staff:manage" },
  { href: "/admin/notifications", label: "Notifications", icon: Bell, perm: "notifications:view" },
  { href: "/admin/settings", label: "Settings", icon: Settings, perm: "settings:edit" },
  { href: "/admin/audit", label: "Audit Log", icon: ScrollText, perm: "audit:view" },
];

export function AdminSidebar({
  permissions,
  user,
  unread,
  logout,
}: {
  permissions: Permission[];
  user: { name: string; roleLabel: string };
  unread: number;
  logout: () => Promise<void>;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentKind = searchParams.get("kind");
  const [open, setOpen] = useState(false);

  const isActive = (item: NavItem) => {
    if (item.href === "/admin") return pathname === "/admin";
    if (item.matchKind) return pathname.startsWith("/admin/content") && currentKind === item.matchKind;
    if (item.href === "/admin/content") return pathname.startsWith("/admin/content") && currentKind !== "blog" && currentKind !== "destination";
    return pathname.startsWith(item.href);
  };

  const renderGroup = (title: string, items: NavItem[]) => {
    const visible = items.filter((i) => permissions.includes(i.perm));
    if (!visible.length) return null;
    return (
      <div className="mt-4">
        <p className="px-3 text-[11px] font-semibold tracking-wider text-navy-100/60 uppercase">{title}</p>
        <nav className="mt-1.5 space-y-0.5">
          {visible.map((i) => (
            <Link
              key={i.href}
              href={i.href}
              onClick={() => setOpen(false)}
              className={`flex items-center gap-3 rounded-lg px-3 py-1.5 text-sm transition ${
                isActive(i) ? "bg-white/10 font-semibold text-white" : "text-navy-100/80 hover:bg-white/5 hover:text-white"
              }`}
            >
              <i.icon className="h-4 w-4 shrink-0" />
              <span className="flex-1">{i.label}</span>
              {i.href === "/admin/notifications" && unread > 0 && (
                <span className="rounded-full bg-gold-500 px-1.5 text-xs font-bold text-navy-900">{unread}</span>
              )}
            </Link>
          ))}
        </nav>
      </div>
    );
  };

  const navContent = (
    <>
      <div className="flex items-center justify-between px-2">
        <Link href="/admin" className="flex items-center gap-2">
          <Image src="/brand/logo-mark.png" alt="" width={36} height={36} className="rounded-full bg-white" />
          <div className="leading-tight">
            <div className="text-sm font-bold text-white">WISEAFRICA</div>
            <div className="text-[10px] tracking-widest text-gold-500">TRAVEL &amp; TOURS</div>
          </div>
        </Link>
        <button className="text-white lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu">
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto pr-1">
        {renderGroup("Workspace", WORKSPACE)}
        {renderGroup("Content & SEO", CONTENT_SEO)}
        {renderGroup("Administration", ADMIN)}
      </div>
      <div className="mt-4 rounded-lg bg-white/5 p-3">
        <div className="text-sm font-semibold text-white">{user.name}</div>
        <div className="text-xs text-navy-100/70">{user.roleLabel}</div>
        <div className="mt-3 flex gap-2">
          <Link href="/" target="_blank" className="text-xs text-gold-400 hover:underline">
            Website ↗
          </Link>
          <Link href="/admin/account" onClick={() => setOpen(false)} className="text-xs text-navy-100/80 hover:text-white">
            My account
          </Link>
          <form action={logout} className="ml-auto">
            <button className="flex items-center gap-1 text-xs text-navy-100/80 hover:text-white">
              <LogOut className="h-3 w-3" /> Sign out
            </button>
          </form>
        </div>
      </div>
    </>
  );

  return (
    <>
      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
        <button className="btn btn-ghost px-2" onClick={() => setOpen(true)} aria-label="Open menu">
          <Menu className="h-5 w-5" />
        </button>
        <span className="font-semibold text-navy-900">WiseAfrica Admin</span>
        {permissions.includes("notifications:view") ? (
          <Link href="/admin/notifications" className="relative p-2" aria-label="Notifications">
            <Bell className="h-5 w-5 text-slate-600" />
            {unread > 0 && <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-red-500" />}
          </Link>
        ) : (
          <span className="w-9" />
        )}
      </header>

      {/* Mobile slide-over drawer */}
      {open && <div className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden" onClick={() => setOpen(false)} />}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-navy-900 px-3 py-5 transition-transform lg:hidden ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {navContent}
      </aside>

      {/* Desktop full-height column with sticky viewport-tall nav */}
      <div className="hidden lg:block lg:w-64 lg:shrink-0 lg:bg-navy-900">
        <aside className="sticky top-0 flex h-screen w-64 flex-col bg-navy-900 px-3 py-5">{navContent}</aside>
      </div>
    </>
  );
}
