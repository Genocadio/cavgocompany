"use client"

import { useEffect, useState } from "react"
import { authenticatedFetch, getGatewayBaseUrl } from "@/lib/auth-client"

export interface SuperAdminCompany {
  id: number
  companyName: string
  companyCode: string
  email?: string
  phone?: string
  address?: string
  city?: string
  status?: "ACTIVE" | "INACTIVE" | "SUSPENDED" | string
}

/**
 * Loads one company from the super-admin company list. Shared by the company
 * overview and its fleet dashboard drill-down.
 */
export function useSuperAdminCompany(companyId: number, enabled = true) {
  const [company, setCompany] = useState<SuperAdminCompany | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    if (!enabled) return
    if (!companyId || Number.isNaN(companyId)) {
      setError("Invalid company")
      setLoading(false)
      return
    }

    let cancelled = false
    setLoading(true)
    ;(async () => {
      try {
        const res = await authenticatedFetch(`${getGatewayBaseUrl()}/main/super-admin/companies`)
        if (!res.ok) throw new Error("Could not load company")
        const data = (await res.json()) as SuperAdminCompany[]
        const found = data.find((entry) => entry.id === companyId) ?? null
        if (cancelled) return
        setCompany(found)
        setError(found ? null : "Company not found")
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Could not load company")
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [companyId, enabled, reloadKey])

  return { company, loading, error, refetch: () => setReloadKey((key) => key + 1) }
}
