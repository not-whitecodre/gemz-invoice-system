import { Building2, Gauge, Mail, Package, Palette, type LucideIcon } from "lucide-react";

export type NavItem = { label: string; href: string; icon: LucideIcon; adminOnly?: boolean };
export type NavGroup = { label?: string; items: NavItem[] };

// Only built pages are listed. Agreements, Invoices and Payments are added as they are built.
export const NAV: NavGroup[] = [
  {
    items: [
      { label: "Overview", href: "/admin", icon: Gauge },
      { label: "Clients", href: "/admin/clients", icon: Building2 },
      { label: "Products", href: "/admin/products", icon: Package },
    ],
  },
  {
    label: "Settings",
    items: [{ label: "Email sender", href: "/admin/settings/email", icon: Mail, adminOnly: true }],
  },
  { label: "Reference", items: [{ label: "Design system", href: "/admin/design-system", icon: Palette }] },
];
