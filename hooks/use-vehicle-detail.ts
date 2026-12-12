"use client"

import { useCallback, useEffect, useState } from "react"
import { authenticatedFetch, getGatewayBaseUrl, RequestTimeoutError } from "@/lib/auth-client"
import type { VehicleServiceType } from "@/lib/data"

export type VehicleStatus = "AVAILABLE" | "OCCUPIED" | "MAINTENANCE" | "OUT_OF_SERVICE"
export type VehicleType = "SEDAN" | "SUV" | "TRUCK" | "VAN" | "MOTORCYCLE" | "BUS" | "MINIBUS"

export interface VehicleDriver {
  id: string | number
  firstName?: string
  lastName?: string
  email?: string
  phone?: string
  phoneNumber?: string
  role?: string
  status?: string
}

export interface VehicleDetail {
  id: string
  companyId?: number
  companyName?: string
  make?: string
  model?: string
  capacity?: number
  licensePlate: string
  vehicleType?: VehicleType
  serviceType?: VehicleServiceType
  status?: VehicleStatus
  isOnline?: boolean
  lastOnlineAt?: string | null
  driver?: VehicleDriver | null
}

export interface VehicleSettings {
  id?: number
  vehicleId?: number
  logout: boolean
  devmode: boolean
  deactivate: boolean
  appmode: boolean
  simulate: boolean
}

export interface VehicleDetailUpdate {
  make: string
  model: string
  licensePlate: string
  capacity: number
  vehicleType: VehicleType
  serviceType: VehicleServiceType
  status?: VehicleStatus
}

interface RawVehicle {
  id?: string | number
  companyId?: number
  companyName?: string
  make?: string
  model?: string
  capacity?: number
  licensePlate?: string
  plate?: string
  vehicleType?: VehicleType
  serviceType?: VehicleServiceType
  status?: VehicleStatus | string
  isOnline?: boolean
  lastOnlineAt?: string | null
  driver?: VehicleDriver | null
}

function normalizeVehicle(raw: RawVehicle): VehicleDetail {
  return {
    id: String(raw.id ?? ""),
    companyId: raw.companyId,
    companyName: raw.companyName,
    make: raw.make,
    model: raw.model,
    capacity: raw.capacity,
    licensePlate: raw.licensePlate ?? raw.plate ?? "",
    vehicleType: raw.vehicleType,
    serviceType: raw.serviceType,
    status: raw.status as VehicleStatus | undefined,
    isOnline: raw.isOnline,
    lastOnlineAt: raw.lastOnlineAt ?? null,
    driver: raw.driver ?? null,
  }
}

async function vehicleApi<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await authenticatedFetch(`${getGatewayBaseUrl()}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...init?.headers,
      },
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

export function useVehicleDetail(vehicleId: string | null | undefined, enabled = true) {
  const [vehicle, setVehicle] = useState<VehicleDetail | null>(null)
  const [settings, setSettings] = useState<VehicleSettings | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fetchVehicle = useCallback(async () => {
    if (!vehicleId) {
      setVehicle(null)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const raw = await vehicleApi<RawVehicle>(`/main/vehicles/${vehicleId}`)
      setVehicle(normalizeVehicle(raw))
    } catch (fetchError) {
      setError(fetchError instanceof Error ? fetchError.message : "Could not load vehicle details")
      setVehicle(null)
    } finally {
      setLoading(false)
    }
  }, [vehicleId])

  const fetchSettings = useCallback(async () => {
    if (!vehicleId) {
      setSettings(null)
      return
    }
    try {
      const raw = await vehicleApi<Partial<VehicleSettings>>(`/main/vehicles/${vehicleId}/settings`)
      setSettings({
        id: raw.id,
        vehicleId: raw.vehicleId,
        logout: raw.logout ?? false,
        devmode: raw.devmode ?? false,
        deactivate: raw.deactivate ?? false,
        appmode: raw.appmode ?? false,
        simulate: raw.simulate ?? false,
      })
    } catch {
      setSettings(null)
    }
  }, [vehicleId])

  useEffect(() => {
    if (!enabled || !vehicleId) {
      setVehicle(null)
      setSettings(null)
      return
    }
    void fetchVehicle()
    void fetchSettings()
  }, [enabled, vehicleId, fetchVehicle, fetchSettings])

  const updateVehicle = useCallback(
    async (input: VehicleDetailUpdate) => {
      if (!vehicleId) throw new Error("Vehicle is not ready")
      const raw = await vehicleApi<RawVehicle>(`/main/vehicles/${vehicleId}`, {
        method: "PUT",
        body: JSON.stringify(input),
      })
      const next = normalizeVehicle(raw)
      setVehicle(next)
      return next
    },
    [vehicleId],
  )

  const updateStatus = useCallback(
    async (status: VehicleStatus) => {
      if (!vehicleId) throw new Error("Vehicle is not ready")
      const raw = await vehicleApi<RawVehicle>(
        `/main/vehicles/${vehicleId}/status?status=${encodeURIComponent(status)}`,
        { method: "PUT" },
      )
      const next = normalizeVehicle(raw)
      setVehicle(next)
      return next
    },
    [vehicleId],
  )

  const saveSettings = useCallback(
    async (nextSettings: Partial<VehicleSettings>) => {
      if (!vehicleId) throw new Error("Vehicle is not ready")
      const raw = await vehicleApi<Partial<VehicleSettings>>(`/main/vehicles/${vehicleId}/settings`, {
        method: "PUT",
        body: JSON.stringify(nextSettings),
      })
      setSettings({
        id: raw.id,
        vehicleId: raw.vehicleId,
        logout: raw.logout ?? nextSettings.logout ?? false,
        devmode: raw.devmode ?? nextSettings.devmode ?? false,
        deactivate: raw.deactivate ?? nextSettings.deactivate ?? false,
        appmode: raw.appmode ?? nextSettings.appmode ?? false,
        simulate: raw.simulate ?? nextSettings.simulate ?? false,
      })
      return raw
    },
    [vehicleId],
  )

  const assignDriver = useCallback(
    async (driverId: string | number, options?: { swap?: boolean }) => {
      if (!vehicleId) throw new Error("Vehicle is not ready")
      const method = vehicle?.driver || options?.swap ? "PUT" : "POST"
      const path =
        method === "PUT"
          ? `/main/vehicles/${vehicleId}/swap/${driverId}`
          : `/main/vehicles/${vehicleId}/assign/${driverId}`
      await vehicleApi(path, { method })
      await fetchVehicle()
    },
    [vehicleId, vehicle?.driver, fetchVehicle],
  )

  const unassignDriver = useCallback(async () => {
    if (!vehicleId) throw new Error("Vehicle is not ready")
    await vehicleApi(`/main/vehicles/${vehicleId}/unassign`, { method: "DELETE" })
    await fetchVehicle()
  }, [vehicleId, fetchVehicle])

  return {
    vehicle,
    settings,
    loading,
    error,
    refetch: fetchVehicle,
    refetchSettings: fetchSettings,
    updateVehicle,
    updateStatus,
    saveSettings,
    assignDriver,
    unassignDriver,
  }
}
