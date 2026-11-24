export type StaffRole = "ADMIN" | "FINANCE" | "VIEWER";

export const ROLE_LABEL: Record<StaffRole, string> = {
  ADMIN: "Admin",
  FINANCE: "Finance",
  VIEWER: "Viewer",
};

/** Admin and Finance can create and change billing records. Viewers only read. */
export function canEditBilling(role: StaffRole): boolean {
  return role === "ADMIN" || role === "FINANCE";
}

/** Settings, staff accounts and the email sender are Admin only. */
export function canManageSystem(role: StaffRole): boolean {
  return role === "ADMIN";
}
