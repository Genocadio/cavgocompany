/** Vehicle and service lists shared by every vehicle form, so they cannot drift. */

export const VEHICLE_TYPES = ["SEDAN", "SUV", "TRUCK", "VAN", "MOTORCYCLE", "BUS", "MINIBUS"] as const

export type VehicleType = (typeof VEHICLE_TYPES)[number]

export const SERVICE_TYPES = [
  { value: "PASSENGER", label: "Passenger" },
  { value: "CARGO", label: "Cargo" },
  { value: "PASSENGER_CARGO", label: "Passenger + Cargo" },
] as const

export function isVehicleType(value?: string | null): value is VehicleType {
  return (VEHICLE_TYPES as readonly string[]).includes((value ?? "").toUpperCase())
}

/** A cargo-only vehicle sells no passenger seats. */
export function canCarryPassengers(serviceType?: string | null): boolean {
  return (serviceType ?? "PASSENGER_CARGO") !== "CARGO"
}

/** A passenger-only vehicle carries no packages. */
export function canCarryCargo(serviceType?: string | null): boolean {
  return (serviceType ?? "PASSENGER_CARGO") !== "PASSENGER"
}

/** BUS becomes "Bus", MOTORCYCLE becomes "Motorcycle", SUV stays "SUV". */
export function vehicleTypeLabel(value?: string | null): string {
  const type = (value ?? "").toUpperCase()
  if (!type) return ""
  if (type === "SUV") return "SUV"
  return type.charAt(0) + type.slice(1).toLowerCase()
}
