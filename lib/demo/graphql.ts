"use client"

import {
  demoActiveTrips,
  demoCarById,
  demoGraphqlCars,
  demoGraphqlCompanyTrips,
  demoGraphqlSnapshot,
  demoGraphqlTrip,
  demoPackageActivity,
  demoTripById,
  demoTripsByCar,
} from "./store"

interface GraphqlRequest {
  query?: string
  variables?: Record<string, unknown>
}

function asString(value: unknown): string | undefined {
  if (value === null || value === undefined) return undefined
  return String(value)
}

export function demoGraphql(request: GraphqlRequest): { data?: unknown; errors?: Array<{ message: string }> } {
  const query = request.query ?? ""
  const variables = request.variables ?? {}

  if (query.includes("carsByCompany")) {
    const companyId = Number(asString(variables.companyId))
    const limit = Number(variables.limit) || 50
    const offset = Number(variables.offset) || 0
    return { data: { carsByCompany: demoGraphqlCars(companyId, limit, offset) } }
  }

  if (query.includes("companyPackageActivity")) {
    return {
      data: {
        companyPackageActivity: demoPackageActivity({
          companyId: asString(variables.companyId) ?? "0",
          startDate: asString(variables.startDate),
          endDate: asString(variables.endDate),
          statuses: Array.isArray(variables.statuses) ? variables.statuses.map((status) => String(status)) : undefined,
          tripId: asString(variables.tripId),
          carId: asString(variables.carId),
          driverId: asString(variables.driverId),
        }),
      },
    }
  }

  if (query.includes("tripsByCompany")) {
    const companyId = Number(asString(variables.companyId))
    return {
      data: {
        tripsByCompany: demoGraphqlCompanyTrips(companyId, asString(variables.startDate), asString(variables.endDate)),
      },
    }
  }

  if (query.includes("tripsByCar")) {
    const carId = asString(variables.carId) ?? ""
    return { data: { tripsByCar: demoTripsByCar(carId).map(demoGraphqlTrip) } }
  }

  if (query.includes("getTripSnapshot")) {
    const tripId = asString(variables.tripId) ?? ""
    return { data: { getTripSnapshot: demoGraphqlSnapshot(tripId) } }
  }

  if (query.includes("activeCompanyTrips")) {
    const companyId = Number(asString(variables.companyId))
    return { data: { activeCompanyTrips: demoActiveTrips(companyId).map(demoGraphqlTrip) } }
  }

  if (query.includes("tripSnapshot")) {
    const tripId = asString(variables.tripId) ?? ""
    return { data: { tripSnapshot: demoGraphqlSnapshot(tripId) } }
  }

  if (query.includes("subscription Trip") || query.includes("trip(tripId")) {
    const tripId = asString(variables.tripId) ?? ""
    const trip = demoTripById(tripId)
    return { data: { trip: trip ? demoGraphqlTrip(trip) : null } }
  }

  // Fallback used by the trip dialog for a single car (defensive).
  if (query.includes("car(") || query.includes("carById")) {
    const carId = asString(variables.carId) ?? ""
    const car = demoCarById(carId)
    return { data: { car } }
  }

  return { data: {} }
}
