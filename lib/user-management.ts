"use client"

import { authenticatedFetch, getGatewayBaseUrl, RequestTimeoutError } from "@/lib/auth-client"

/** Company membership roles (SUPER_ADMIN is a global role, never a membership). */
export type CompanyRole =
  | "ADMIN"
  | "DRIVER"
  | "FLEET_MANAGER"
  | "SUPERVISOR"
  | "WORKER"

export type CompanyUserStatus = "ACTIVE" | "INACTIVE" | "SUSPENDED" | "PENDING_VERIFICATION" | string

export interface CompanyStaff {
  id: number
  firstName?: string
  lastName?: string
  email?: string
  phone?: string
  status?: CompanyUserStatus
  role?: CompanyRole | null
  vehicle?: { id: number; licensePlate?: string; vehicleType?: string } | null
}

export interface CompanyRequest {
  id: number
  nexxauthUserId: number
  firstName?: string
  lastName?: string
  email?: string
  phone?: string
  role?: CompanyRole | null
  status?: string
}

export interface AdminRequest extends CompanyRequest {
  companyCode?: string
  companyId?: number
  companyName?: string
}

/**
 * Ordered privilege ladder. A manager may only hand out roles at or below
 * their own level, which is what stops a company admin from minting super
 * admins or supervisors they are not allowed to manage.
 */
export const ROLE_RANK: Record<CompanyRole, number> = {
  ADMIN: 4,
  SUPERVISOR: 3,
  FLEET_MANAGER: 2,
  DRIVER: 1,
  WORKER: 0,
}

/** Every role that can be assigned to a company user, highest first. */
export const ASSIGNABLE_ROLES: CompanyRole[] = [
  "ADMIN",
  "SUPERVISOR",
  "FLEET_MANAGER",
  "DRIVER",
  "WORKER",
]

export function roleRank(role?: CompanyRole | null): number {
  return role && role in ROLE_RANK ? ROLE_RANK[role] : -1
}

export function roleLabel(role?: CompanyRole | null): string {
  if (!role) return "No role"
  return role
    .split("_")
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(" ")
}

/**
 * Roles the viewer is allowed to assign. SUPER_ADMINs can assign every company
 * role except SUPER_ADMIN itself. Company admins can assign at or below ADMIN,
 * but supervisors remain a separately managed role.
 */
export function assignableRolesFor(options: {
  isSuperAdmin: boolean
  viewerRole?: CompanyRole | string | null
}): CompanyRole[] {
  if (options.isSuperAdmin) return ASSIGNABLE_ROLES
  const viewer = normalizeRole(options.viewerRole)
  const viewerRank = roleRank(viewer)
  return ASSIGNABLE_ROLES.filter(
    (role) => role !== "SUPERVISOR" && roleRank(role) <= viewerRank,
  )
}

export function normalizeRole(role?: string | null): CompanyRole | null {
  if (!role) return null
  const normalized = role.replace(/^ROLE_/, "").toUpperCase()
  if (normalized === "SUPER_ADMIN") return null
  return normalized in ROLE_RANK ? (normalized as CompanyRole) : null
}

export function displayName(
  person: { firstName?: string; lastName?: string; email?: string; phone?: string },
  id: number,
): string {
  const name = [person.firstName, person.lastName].filter(Boolean).join(" ").trim()
  return name || person.email || person.phone || `User ${id}`
}

export function initials(
  person: { firstName?: string; lastName?: string; email?: string },
  id: number,
): string {
  const value = `${person.firstName?.[0] ?? ""}${person.lastName?.[0] ?? ""}`.toUpperCase()
  return value || String(id).slice(-2)
}

export function statusVariant(
  status?: string,
): "default" | "secondary" | "destructive" | "outline" {
  if (status === "ACTIVE" || status === "APPROVED") return "default"
  if (status === "SUSPENDED" || status === "REJECTED" || status === "INACTIVE") return "destructive"
  return "secondary"
}

export async function managementApi<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await authenticatedFetch(`${getGatewayBaseUrl()}${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...init?.headers },
    })
  } catch (error) {
    // Keep the clear timeout message instead of calling it a connection fault.
    if (error instanceof RequestTimeoutError) throw error
    throw new Error("Could not reach Cavgo. Check your connection and try again.")
  }

  if (!response.ok) {
    const body = await response.text()
    let message = `Request failed (HTTP ${response.status})`
    if (body) {
      try {
        const parsed = JSON.parse(body) as { message?: unknown; error?: unknown }
        if (typeof parsed.message === "string") message = parsed.message
        else if (typeof parsed.error === "string") message = parsed.error
      } catch {
        message = body
      }
    }
    throw new Error(message)
  }
  if (response.status === 204) return undefined as T
  const text = await response.text()
  if (!text) return undefined as T
  return JSON.parse(text) as T
}

export type PerformManagementAction = (
  key: string,
  action: () => Promise<void>,
  successMessage: string,
) => Promise<void>
