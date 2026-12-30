import type { Role } from "@/db/schema";

export type Permission =
  | "dashboard:view"
  | "packages:view"
  | "packages:edit"
  | "packages:publish"
  | "packages:delete"
  | "categories:edit"
  | "content:view"
  | "content:edit"
  | "content:publish"
  | "content:delete"
  | "services:edit"
  | "media:manage"
  | "redirects:edit"
  | "seo:settings"
  | "bookings:view"
  | "bookings:edit"
  | "bookings:confirm_price"
  | "customers:view"
  | "customers:edit"
  | "payments:view"
  | "payments:create_link"
  | "payments:record"
  | "payments:refund"
  | "calendar:view"
  | "reports:view"
  | "staff:manage"
  | "settings:edit"
  | "audit:view"
  | "notifications:view"
  | "messages:view";

const ALL: Permission[] = [
  "dashboard:view",
  "packages:view",
  "packages:edit",
  "packages:publish",
  "packages:delete",
  "categories:edit",
  "content:view",
  "content:edit",
  "content:publish",
  "content:delete",
  "services:edit",
  "media:manage",
  "redirects:edit",
  "seo:settings",
  "bookings:view",
  "bookings:edit",
  "bookings:confirm_price",
  "customers:view",
  "customers:edit",
  "payments:view",
  "payments:create_link",
  "payments:record",
  "payments:refund",
  "calendar:view",
  "reports:view",
  "staff:manage",
  "settings:edit",
  "audit:view",
  "notifications:view",
  "messages:view",
];

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  super_admin: ALL,
  manager: ALL.filter((p) => p !== "staff:manage" && p !== "settings:edit"),
  seo_editor: [
    "dashboard:view",
    "packages:view",
    "packages:edit",
    "packages:publish",
    "categories:edit",
    "content:view",
    "content:edit",
    "content:publish",
    "services:edit",
    "media:manage",
    "redirects:edit",
    "seo:settings",
  ],
  sales: [
    "dashboard:view",
    "packages:view",
    "bookings:view",
    "bookings:edit",
    "customers:view",
    "customers:edit",
    "payments:view",
    "payments:create_link",
    "calendar:view",
    "notifications:view",
    "messages:view",
  ],
  accountant: [
    "dashboard:view",
    "packages:view",
    "bookings:view",
    "bookings:confirm_price",
    "customers:view",
    "payments:view",
    "payments:create_link",
    "payments:record",
    "payments:refund",
    "reports:view",
    "notifications:view",
  ],
  operations: [
    "dashboard:view",
    "packages:view",
    "bookings:view",
    "bookings:edit",
    "customers:view",
    "calendar:view",
    "notifications:view",
    "messages:view",
  ],
};

export const ROLE_LABEL: Record<Role, string> = {
  super_admin: "Super Admin",
  manager: "Manager",
  seo_editor: "SEO Editor",
  sales: "Sales",
  accountant: "Accountant",
  operations: "Operations",
};

/** Notifications repeat details from other pages, so each type needs that page's permission. */
export function visibleNotificationTypes(role: Role): string[] {
  const types = ["system"];
  if (can(role, "bookings:view")) types.push("booking");
  if (can(role, "payments:view")) types.push("payment");
  if (can(role, "messages:view")) types.push("contact");
  return types;
}

export function can(role: Role | undefined | null, permission: Permission): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}
