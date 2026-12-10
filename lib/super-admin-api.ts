"use client"

import { authenticatedFetch, getGatewayBaseUrl } from "@/lib/auth-client"

export interface Company {
  id: number
  companyName: string
  companyCode: string
  email?: string
  phone?: string
  address?: string
  city?: string
  status?: string
}

export interface AdminRequest {
  id: number
  nexxauthUserId: number
  firstName?: string
  lastName?: string
  email?: string
  phone?: string
  role?: string | null
  status?: string
  companyCode?: string
  companyId?: number
  companyName?: string
}

export interface NexxUserLookup {
  userId: number
  roles?: string[]
  email?: string
  phone?: string
  firstName?: string
  lastName?: string
  enabled?: boolean
}

export type SuperAdminUser = NexxUserLookup

/** Shared super-admin API helper. */
export async function superAdminApi<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await authenticatedFetch(`${getGatewayBaseUrl()}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  })
  if (!res.ok) {
    const body = await res.text()
    let message = `Request failed (HTTP ${res.status})`
    if (body) {
      try {
        const parsed = JSON.parse(body) as { message?: string; error?: string }
        message = parsed.message || parsed.error || message
      } catch {
        message = body
      }
    }
    throw new Error(message)
  }
  if (res.status === 204) return undefined as T
  const text = await res.text()
  return text ? (JSON.parse(text) as T) : (undefined as T)
}

export function displayName(
  person: { firstName?: string; lastName?: string; email?: string; phone?: string },
  id: number,
) {
  const name = [person.firstName, person.lastName].filter(Boolean).join(" ").trim()
  return name || person.email || person.phone || `User ${id}`
}

export function statusVariant(status?: string): "default" | "secondary" | "destructive" | "outline" {
  if (status === "ACTIVE") return "default"
  if (status === "SUSPENDED") return "destructive"
  return "secondary"
}
