import type { UserRole } from "./types";

export type Permission =
  | "dashboard:read"
  | "properties:read"
  | "properties:write"
  | "calendar:read"
  | "calendar_blocks:write"
  | "calendar_blocks:write_maintenance"
  | "bookings:read"
  | "bookings:write"
  | "guests:read"
  | "guests:write"
  | "payments:read"
  | "payments:record"
  | "payments:verify"
  | "reports:revenue"
  | "staff:manage"
  | "settings:manage";

const ROLE_PERMISSIONS: Record<UserRole, Set<Permission>> = {
  owner: new Set<Permission>([
    "dashboard:read",
    "properties:read",
    "properties:write",
    "calendar:read",
    "calendar_blocks:write",
    "calendar_blocks:write_maintenance",
    "bookings:read",
    "bookings:write",
    "guests:read",
    "guests:write",
    "payments:read",
    "payments:record",
    "payments:verify",
    "reports:revenue",
    "staff:manage",
    "settings:manage",
  ]),
  property_manager: new Set<Permission>([
    "dashboard:read",
    "properties:read",
    "properties:write",
    "calendar:read",
    "calendar_blocks:write",
    "calendar_blocks:write_maintenance",
    "bookings:read",
    "bookings:write",
    "guests:read",
    "guests:write",
    "payments:read",
    "payments:record",
    "payments:verify",
    "reports:revenue",
  ]),
  booking_staff: new Set<Permission>([
    "dashboard:read",
    "properties:read",
    "calendar:read",
    "bookings:read",
    "bookings:write",
    "guests:read",
    "guests:write",
    "payments:read",
    "payments:record",
  ]),
  finance_staff: new Set<Permission>([
    "dashboard:read",
    "properties:read",
    "calendar:read",
    "bookings:read",
    "guests:read",
    "payments:read",
    "payments:record",
    "payments:verify",
    "reports:revenue",
  ]),
  cleaner: new Set<Permission>([
    "dashboard:read",
    "properties:read",
    "calendar:read",
  ]),
  maintenance_staff: new Set<Permission>([
    "dashboard:read",
    "properties:read",
    "calendar:read",
    "calendar_blocks:write_maintenance",
  ]),
};

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.has(permission) ?? false;
}

export function getPermissionsForRole(role: UserRole): Permission[] {
  return Array.from(ROLE_PERMISSIONS[role] ?? []);
}
