import { Bell, Building2, Download, FileSignature, FileText, Gauge, History, Landmark, Mail, Package, Palette, UserRound, Users, type LucideIcon } from "lucide-react";

export type NavItem = { label: string; href: string; icon: LucideIcon; adminOnly?: boolean };
export type NavGroup = { label?: string; items: NavItem[] };

// Only built pages are listed.
export const NAV: NavGroup[] = [
  {
    items: [
      { label: "Overview", href: "/admin", icon: Gauge },
      { label: "Invoices", href: "/admin/invoices", icon: FileText },
      { label: "Clients", href: "/admin/clients", icon: Building2 },
      { label: "Agreements", href: "/admin/agreements", icon: FileSignature },
      { label: "Products", href: "/admin/products", icon: Package },
      { label: "Exports", href: "/admin/reports", icon: Download },
      { label: "Audit log", href: "/admin/audit", icon: History },
    ],
  },
  {
    label: "Settings",
    items: [
      { label: "Company details", href: "/admin/settings/company", icon: Landmark, adminOnly: true },
      { label: "Email sender", href: "/admin/settings/email", icon: Mail, adminOnly: true },
      { label: "Payment reminders", href: "/admin/settings/reminders", icon: Bell, adminOnly: true },
      { label: "Staff", href: "/admin/staff", icon: Users, adminOnly: true },
    ],
  },
  { label: "Account", items: [{ label: "My account", href: "/admin/account", icon: UserRound }] },
  { label: "Reference", items: [{ label: "Design system", href: "/admin/design-system", icon: Palette }] },
];
