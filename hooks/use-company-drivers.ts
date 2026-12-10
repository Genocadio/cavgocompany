"use client"

import { useCallback, useEffect, useState } from "react"
import { authenticatedFetch, getGatewayBaseUrl } from "@/lib/auth-client"

export interface CompanyDriver {
  id: string
  firstName?: string
  lastName?: string
  email?: string
  phone?: string
  role?: string
  status?: string
  vehicle?: { id: string; licensePlate?: string } | null
}

interface RawStaff {
  id?: string | number
  firstName?: string
  lastName?: string
  email?: string
  phone?: string
  role?: string
  status?: string
  vehicle?: { id?: string | number; licensePlate?: string } | null
}

export function useCompanyDrivers(companyId?: string | number | null) {
  const [drivers, setDrivers] = useState<CompanyDriver[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fetchDrivers = useCallback(async () => {
    if (!companyId) {
      setDrivers([])
      return
    }
    setIsLoading(true)
    setError(null)
    try {
      const response = await authenticatedFetch(
        `${getGatewayBaseUrl()}/main/company-admin/companies/${companyId}/staff`,
        { headers: { "Content-Type": "application/json" } },
      )
      if (!response.ok) {
        throw new Error(`Could not load drivers (HTTP ${response.status})`)
      }
      const staff = (await response.json()) as RawStaff[]
      setDrivers(
        staff
          .filter((member) => String(member.role ?? "").toUpperCase() === "DRIVER")
          .map((member) => ({
            id: String(member.id ?? ""),
            firstName: member.firstName,
            lastName: member.lastName,
            email: member.email,
            phone: member.phone,
            role: member.role,
            status: member.status,
            vehicle: member.vehicle?.id
              ? { id: String(member.vehicle.id), licensePlate: member.vehicle.licensePlate }
              : null,
          })),
      )
    } catch (fetchError) {
      setError(fetchError instanceof Error ? fetchError.message : "Could not load drivers")
      setDrivers([])
    } finally {
      setIsLoading(false)
    }
  }, [companyId])

  useEffect(() => {
    void fetchDrivers()
  }, [fetchDrivers])

  return { drivers, isLoading, error, refetch: fetchDrivers }
}
