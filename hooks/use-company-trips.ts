"use client"

import { useCallback, useEffect, useState } from "react"
import { authenticatedFetch, getGraphqlEndpoint } from "@/lib/auth-client"

const TRIPS_BY_COMPANY_QUERY = `#graphql
  query TripsByCompany($companyId: ID!) {
    tripsByCompany(companyId: $companyId) {
      id
      status
      createdAt
      carDriver {
        car {
          id
          plate
          serviceType
        }
        driver {
          id
          name
        }
      }
    }
  }
`

/** The four states a trip can be in. The report groups every other value as "unknown". */
export type TripReportStatus = "in_progress" | "scheduled" | "completed" | "cancelled" | "unknown"

export interface CompanyTrip {
  id: string
  status: TripReportStatus
  /** Raw status from the server, kept for the label. */
  rawStatus: string
  createdAt: number
  carId: string | null
  plate: string
  driverName: string
}

export interface TripReportCounts {
  total: number
  active: number
  pending: number
  completed: number
  cancelled: number
}

interface UseCompanyTripsOptions {
  companyId?: string | number | null
  /** Local date strings, YYYY-MM-DD. Trips outside the range are dropped. */
  startDate?: string
  endDate?: string
  enabled?: boolean
}

interface UseCompanyTripsResult {
  trips: CompanyTrip[]
  counts: TripReportCounts
  loading: boolean
  error: string | null
  refetch: () => Promise<void>
}

type ApiTrip = {
  id?: string | number | null
  status?: string | null
  createdAt?: string | number | null
  carDriver?: {
    car?: { id?: string | number | null; plate?: string | null } | null
    driver?: { id?: string | number | null; name?: string | null } | null
  } | null
}

function asId(value?: string | number | null): string | null {
  if (value === null || value === undefined || value === "") return null
  return String(value)
}

/** The backend uses lower-case enum values; the demo data uses upper case. */
function toReportStatus(status?: string | null): TripReportStatus {
  switch ((status ?? "").toUpperCase()) {
    case "IN_PROGRESS":
    case "ACTIVE":
      return "in_progress"
    case "SCHEDULED":
      return "scheduled"
    case "COMPLETED":
      return "completed"
    case "CANCELLED":
      return "cancelled"
    default:
      return "unknown"
  }
}

/** 1e12 ms is the year 2001, so a smaller number is seconds. */
const SECONDS_CUTOFF = 1e12

/**
 * Reads a trip time as milliseconds. The value can be seconds or milliseconds,
 * a number or a string. Zero means "no usable date": the caller drops the trip.
 */
function tripTimeToMillis(value?: string | number | null): number {
  if (value === null || value === undefined || value === "") return 0
  if (typeof value === "number") return fromNumber(value)

  const text = String(value).trim()
  if (!text) return 0

  const numeric = Number(text)
  if (Number.isFinite(numeric)) return fromNumber(numeric)

  const parsed = Date.parse(text)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0
}

function fromNumber(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0
  return Math.trunc(value < SECONDS_CUTOFF ? value * 1000 : value)
}

function normalizeTrip(trip: ApiTrip): CompanyTrip {
  const car = trip.carDriver?.car
  return {
    id: asId(trip.id) ?? "",
    status: toReportStatus(trip.status),
    rawStatus: trip.status ?? "",
    createdAt: tripTimeToMillis(trip.createdAt),
    carId: asId(car?.id),
    plate: car?.plate ?? "",
    driverName: trip.carDriver?.driver?.name ?? "",
  }
}

function countTrips(trips: CompanyTrip[]): TripReportCounts {
  return {
    total: trips.length,
    active: trips.filter((trip) => trip.status === "in_progress").length,
    pending: trips.filter((trip) => trip.status === "scheduled").length,
    completed: trips.filter((trip) => trip.status === "completed").length,
    cancelled: trips.filter((trip) => trip.status === "cancelled").length,
  }
}

const EMPTY_COUNTS: TripReportCounts = { total: 0, active: 0, pending: 0, completed: 0, cancelled: 0 }

function dayBounds(startDate?: string, endDate?: string): { from: number; to: number } {
  const from = startDate ? new Date(`${startDate}T00:00:00`).getTime() : Number.NEGATIVE_INFINITY
  const to = endDate ? new Date(`${endDate}T23:59:59.999`).getTime() : Number.POSITIVE_INFINITY
  return { from, to }
}

/**
 * The company's trips for a date range. `tripsByCompany` returns every trip, so
 * the range filter happens here. Counts always describe the whole range, which
 * keeps the headline numbers true whatever the table shows.
 */
export function useCompanyTrips({
  companyId,
  startDate,
  endDate,
  enabled = true,
}: UseCompanyTripsOptions): UseCompanyTripsResult {
  const [allTrips, setAllTrips] = useState<CompanyTrip[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fetchTrips = useCallback(async () => {
    if (!enabled || companyId === null || companyId === undefined || companyId === "") {
      setAllTrips([])
      setError(null)
      setLoading(false)
      return
    }

    setLoading(true)
    setError(null)

    try {
      const response = await authenticatedFetch(getGraphqlEndpoint(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: TRIPS_BY_COMPANY_QUERY,
          variables: { companyId: String(companyId) },
        }),
      })

      if (!response.ok) {
        throw new Error(`Failed to fetch trips: ${response.statusText}`)
      }

      const json = await response.json()
      if (json?.errors?.length) {
        throw new Error(json.errors[0]?.message || "GraphQL error")
      }

      const raw = json?.data?.tripsByCompany
      setAllTrips(Array.isArray(raw) ? raw.map(normalizeTrip) : [])
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unexpected error fetching trips")
      setAllTrips([])
    } finally {
      setLoading(false)
    }
  }, [enabled, companyId])

  useEffect(() => {
    void fetchTrips()
  }, [fetchTrips])

  const { from, to } = dayBounds(startDate, endDate)
  // A trip with no usable date cannot be placed in a period, so it is dropped
  // instead of being shown as 1970.
  const trips = allTrips.filter((trip) => trip.createdAt > 0 && trip.createdAt >= from && trip.createdAt <= to)

  return {
    trips,
    counts: trips.length ? countTrips(trips) : EMPTY_COUNTS,
    loading,
    error,
    refetch: fetchTrips,
  }
}
