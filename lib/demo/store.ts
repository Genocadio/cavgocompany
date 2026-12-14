"use client"

/**
 * In-memory (and localStorage-backed) dummy dataset for the local demo build.
 *
 * Everything in here is intentionally plain data so the UI can be designed and
 * exercised end-to-end without touching the Cavgo gateway, Nexxauth or the
 * navigation service. Mutations are persisted so reloading keeps the state and
 * the "Reset demo data" action can restore the original seed.
 */

const STORAGE_KEY = "cavgo:demo:store:v2"
const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

export type DemoServiceType = "PASSENGER" | "CARGO" | "PASSENGER_CARGO"
export type DemoCompanyStatus = "ACTIVE" | "INACTIVE" | "SUSPENDED"
export type DemoVehicleStatus = "AVAILABLE" | "OCCUPIED" | "MAINTENANCE" | "OUT_OF_SERVICE"
export type DemoVehicleType = "SEDAN" | "SUV" | "TRUCK" | "VAN" | "MOTORCYCLE" | "BUS" | "MINIBUS"
export type DemoStaffRole = "ADMIN" | "DRIVER" | "FLEET_MANAGER" | "SUPERVISOR" | "WORKER"
export type DemoRequestStatus = "PENDING" | "APPROVED" | "REJECTED"
export type DemoTripStatus = "ACTIVE" | "SCHEDULED" | "COMPLETED" | "CANCELLED"

export interface DemoCompany {
  id: number
  companyName: string
  companyCode: string
  email?: string
  phone?: string
  address?: string
  city?: string
  status: DemoCompanyStatus
}

export interface DemoPlace {
  id: string
  addres: string
  lat: number
  lng: number
  fare?: number
  /** Position along the route, 0..1. */
  fraction?: number
}

export interface DemoTrip {
  id: string
  companyId: number
  carId: string
  driverId: number | null
  status: DemoTripStatus
  createdAt: number
  updatedAt: number
  totalDistance: number
  origin: DemoPlace
  destinations: DemoPlace[]
  progress: number
  speed: number
}

export interface DemoVehicleSettings {
  logout: boolean
  devmode: boolean
  deactivate: boolean
  appmode: boolean
  simulate: boolean
}

export interface DemoCar {
  id: string
  companyId: number
  plate: string
  model: string
  capacity: number
  serviceType: DemoServiceType
  isOnline: boolean
  driverId: number | null
  position: [number, number]
  /** Optional fields added by the vehicle settings editor. */
  make?: string
  vehicleType?: DemoVehicleType
  status?: DemoVehicleStatus
  settings?: DemoVehicleSettings
}

export interface DemoStaff {
  id: number
  companyId: number
  firstName: string
  lastName: string
  email: string
  phone: string
  role: DemoStaffRole
  status: string
  vehicleId?: string | null
}

export interface DemoAccessRequest {
  id: number
  companyId: number
  nexxauthUserId: number
  firstName: string
  lastName: string
  email: string
  phone: string
  role: DemoStaffRole
  status: DemoRequestStatus
}

export interface DemoAdminRequest extends DemoAccessRequest {
  companyCode: string
  companyName: string
}

export interface DemoPackageLeg {
  id: string
  driverId: number | null
  tripId: string | null
  companyId: number
  companyRefId: string
  vehicleId: string | null
  linkedAt: number
  fromStatus: string | null
  toStatus: string | null
}

export interface DemoPackage {
  id: string
  companyId: number
  trackingCode: string
  deliveryType: string
  packageOrigin: string
  status: string
  tripId: string | null
  createdAt: number
  updatedAt: number
  carrierLegs: DemoPackageLeg[]
}

export interface DemoUser {
  userId: number
  firstName: string
  lastName: string
  email: string
  phone: string
  roles: string[]
  enabled: boolean
}

export interface DemoStore {
  version: number
  companies: DemoCompany[]
  cars: DemoCar[]
  trips: DemoTrip[]
  packages: DemoPackage[]
  staff: DemoStaff[]
  accessRequests: DemoAccessRequest[]
  adminRequests: DemoAdminRequest[]
  users: DemoUser[]
}

/* -------------------------------------------------------------------------- */
/* Seed helpers                                                               */
/* -------------------------------------------------------------------------- */

const KIGALI = { lat: -1.9441, lng: 30.0619 }

function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const toRad = (value: number) => (value * Math.PI) / 180
  const earth = 6371
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const lat1 = toRad(a.lat)
  const lat2 = toRad(b.lat)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return 2 * earth * Math.asin(Math.sqrt(h))
}

function routeOf(name: string, places: Array<Omit<DemoPlace, "id" | "fraction"> & { id?: string }>): DemoPlace[] {
  const total = places.reduce((sum, place, index) => {
    if (index === 0) return 0
    return sum + haversineKm(places[index - 1], place)
  }, 0)
  let travelled = 0
  return places.map((place, index) => {
    if (index > 0) travelled += haversineKm(places[index - 1], place)
    return {
      id: place.id ?? `${name}-${index}`,
      addres: place.addres,
      lat: place.lat,
      lng: place.lng,
      fare: place.fare,
      fraction: total === 0 ? 0 : travelled / total,
    }
  })
}

const ROUTES = {
  kigaliMusanze: routeOf("kigali-musanze", [
    { addres: "Kigali Nyabugogo", ...KIGALI, fare: 0 },
    { addres: "Shyorongi", lat: -1.8422, lng: 29.9775, fare: 1500 },
    { addres: "Musanze Bus Park", lat: -1.4998, lng: 29.6346, fare: 4500 },
  ]),
  kigaliHuye: routeOf("kigali-huye", [
    { addres: "Kigali Nyabugogo", ...KIGALI, fare: 0 },
    { addres: "Muhanga", lat: -2.0848, lng: 29.7565, fare: 2500 },
    { addres: "Ruhango", lat: -2.154, lng: 29.78, fare: 1500 },
    { addres: "Huye Bus Terminal", lat: -2.5967, lng: 29.7394, fare: 3000 },
  ]),
  kigaliNyagatare: routeOf("kigali-nyagatare", [
    { addres: "Kigali Remera", ...KIGALI, fare: 0 },
    { addres: "Rwamagana", lat: -1.9487, lng: 30.4347, fare: 1800 },
    { addres: "Kayonza", lat: -1.8907, lng: 30.6219, fare: 1500 },
    { addres: "Nyagatare", lat: -1.2935, lng: 30.3271, fare: 3200 },
  ]),
  kigaliRubavu: routeOf("kigali-rubavu", [
    { addres: "Kigali Nyabugogo", ...KIGALI, fare: 0 },
    { addres: "Musanze", lat: -1.4998, lng: 29.6346, fare: 5000 },
    { addres: "Rubavu Gisenyi", lat: -1.6795, lng: 29.2607, fare: 4000 },
  ]),
  rubavuKigali: routeOf("rubavu-kigali", [
    { addres: "Rubavu Gisenyi", lat: -1.6795, lng: 29.2607, fare: 0 },
    { addres: "Musanze", lat: -1.4998, lng: 29.6346, fare: 4000 },
    { addres: "Kigali Nyabugogo", ...KIGALI, fare: 5000 },
  ]),
}

let tripSequence = 0

function makeTrip(options: {
  id: string
  companyId: number
  carId: string
  driverId: number | null
  route: DemoPlace[]
  progress: number
  status?: DemoTripStatus
  ageMs: number
  speed: number
}): DemoTrip {
  const { id, companyId, carId, driverId, route, progress, status = "ACTIVE", ageMs, speed } = options
  const [origin, ...destinations] = route
  const totalDistance = Math.round(
    route.reduce((sum, place, index) => (index === 0 ? 0 : sum + haversineKm(route[index - 1], place)), 0) * 1000,
  )
  const createdAt = Date.now() - ageMs
  return {
    id,
    companyId,
    carId,
    driverId,
    status,
    createdAt,
    updatedAt: createdAt + Math.round(ageMs * progress),
    totalDistance,
    origin: { ...origin, fraction: 0 },
    destinations: destinations.map((place, index) => ({
      ...place,
      fare: place.fare ?? 0,
      fraction: place.fraction ?? (index + 1) / destinations.length,
    })),
    progress,
    speed,
  }
}

let packageSequence = 0

function makePackage(options: {
  companyId: number
  trip: DemoTrip
  status: string
  ageMinutes: number
  deliveryType?: string
  origin?: string
}): DemoPackage {
  packageSequence += 1
  const { companyId, trip, status, ageMinutes, deliveryType = "STANDARD", origin = "Kigali" } = options
  const createdAt = Date.now() - ageMinutes * MINUTE
  return {
    id: `pkg-${packageSequence}`,
    companyId,
    trackingCode: `CVG-${new Date(createdAt).getFullYear()}-${String(1000 + packageSequence)}`,
    deliveryType,
    packageOrigin: origin,
    status,
    tripId: trip.id,
    createdAt,
    updatedAt: createdAt + MINUTE * 5,
    carrierLegs: [
      {
        id: `leg-${packageSequence}`,
        driverId: trip.driverId,
        tripId: trip.id,
        companyId,
        companyRefId: `ref-${packageSequence}`,
        vehicleId: trip.carId,
        linkedAt: createdAt + MINUTE,
        fromStatus: "CREATED",
        toStatus: status,
      },
    ],
  }
}

function seedStore(): DemoStore {
  tripSequence = 0
  packageSequence = 0

  const companies: DemoCompany[] = [
    {
      id: 1,
      companyName: "Kigali City Buses",
      companyCode: "KCB-001",
      email: "operations@kigalicitybuses.rw",
      phone: "+250 788 100 101",
      address: "Nyabugogo Bus Park",
      city: "Kigali",
      status: "ACTIVE",
    },
    {
      id: 2,
      companyName: "Virunga Cargo Express",
      companyCode: "VCG-002",
      email: "dispatch@virungacargo.rw",
      phone: "+250 788 100 202",
      address: "Gikondo Industrial Park",
      city: "Kigali",
      status: "ACTIVE",
    },
    {
      id: 3,
      companyName: "Lake Kivu Coaches",
      companyCode: "LKC-003",
      email: "hello@lakekivucoaches.rw",
      phone: "+250 788 100 303",
      address: "Gisenyi Beach Road",
      city: "Rubavu",
      status: "ACTIVE",
    },
    {
      id: 4,
      companyName: "Eastern Express",
      companyCode: "EEX-004",
      email: "fleet@easternexpress.rw",
      phone: "+250 788 100 404",
      address: "Nyagatare Main Street",
      city: "Nyagatare",
      status: "INACTIVE",
    },
    {
      id: 5,
      companyName: "Nyungwe Eco Tours",
      companyCode: "NET-005",
      email: "tours@nyungweeco.rw",
      phone: "+250 788 100 505",
      address: "Huye Tourism Centre",
      city: "Huye",
      status: "SUSPENDED",
    },
  ]

  const cars: DemoCar[] = [
    // Kigali City Buses — mixed fleet so both tickets and packages are visible.
    { id: "101", companyId: 1, plate: "RAD 123 A", model: "Toyota Coaster", capacity: 48, serviceType: "PASSENGER", isOnline: true, driverId: 3557955700000009, position: [-1.9441, 30.0619] },
    { id: "102", companyId: 1, plate: "RAD 456 B", model: "Yutong ZK6122", capacity: 52, serviceType: "PASSENGER", isOnline: true, driverId: 3557955700000002, position: [-1.9441, 30.0619] },
    { id: "103", companyId: 1, plate: "RAD 789 C", model: "Toyota Coaster", capacity: 48, serviceType: "PASSENGER", isOnline: false, driverId: null, position: [-1.9536, 30.0606] },
    { id: "104", companyId: 1, plate: "RAD 321 D", model: "Toyota Hiace", capacity: 30, serviceType: "PASSENGER_CARGO", isOnline: true, driverId: 3557955700000003, position: [-1.9441, 30.0619] },
    { id: "105", companyId: 1, plate: "RAD 654 E", model: "Isuzu FVR Cargo", capacity: 8000, serviceType: "CARGO", isOnline: true, driverId: 3557955700000004, position: [-1.9441, 30.0619] },

    // Virunga Cargo Express.
    { id: "201", companyId: 2, plate: "RDX 001 X", model: "Mitsubishi Fuso", capacity: 12000, serviceType: "CARGO", isOnline: true, driverId: 3557955700000021, position: [-1.9536, 30.0606] },
    { id: "202", companyId: 2, plate: "RDX 002 X", model: "Isuzu NQR", capacity: 25, serviceType: "PASSENGER_CARGO", isOnline: false, driverId: 3557955700000022, position: [-1.9536, 30.0606] },
    { id: "203", companyId: 2, plate: "RDX 003 X", model: "Sinotruk Howo", capacity: 10000, serviceType: "CARGO", isOnline: true, driverId: 3557955700000023, position: [-1.9536, 30.0606] },

    // Lake Kivu Coaches.
    { id: "301", companyId: 3, plate: "RDL 777 F", model: "Scania Touring", capacity: 46, serviceType: "PASSENGER", isOnline: true, driverId: 3557955700000031, position: [-1.6795, 29.2607] },
    { id: "302", companyId: 3, plate: "RDL 888 G", model: "Toyota Coaster", capacity: 48, serviceType: "PASSENGER", isOnline: false, driverId: null, position: [-1.6795, 29.2607] },

    // Inactive / suspended companies.
    { id: "401", companyId: 4, plate: "RDW 111 H", model: "Toyota Hiace", capacity: 30, serviceType: "PASSENGER", isOnline: false, driverId: null, position: [-1.2935, 30.3271] },
    { id: "501", companyId: 5, plate: "RDN 222 J", model: "Toyota Land Cruiser", capacity: 28, serviceType: "PASSENGER_CARGO", isOnline: false, driverId: null, position: [-2.5967, 29.7394] },
  ]

  const trips: DemoTrip[] = [
    makeTrip({ id: "t-1001", companyId: 1, carId: "101", driverId: 3557955700000009, route: ROUTES.kigaliMusanze, progress: 0.38, ageMs: 2 * HOUR, speed: 54 }),
    makeTrip({ id: "t-1002", companyId: 1, carId: "102", driverId: 3557955700000002, route: ROUTES.kigaliHuye, progress: 0.64, ageMs: 3 * HOUR, speed: 61 }),
    makeTrip({ id: "t-1003", companyId: 1, carId: "104", driverId: 3557955700000003, route: ROUTES.kigaliNyagatare, progress: 0.27, ageMs: 90 * MINUTE, speed: 47 }),
    makeTrip({ id: "t-1004", companyId: 1, carId: "105", driverId: 3557955700000004, route: ROUTES.kigaliRubavu, progress: 0.52, ageMs: 5 * HOUR, speed: 42 }),

    makeTrip({ id: "t-2001", companyId: 2, carId: "201", driverId: 3557955700000021, route: ROUTES.kigaliHuye, progress: 0.55, ageMs: 4 * HOUR, speed: 49 }),
    makeTrip({ id: "t-2002", companyId: 2, carId: "203", driverId: 3557955700000023, route: ROUTES.kigaliMusanze, progress: 0.2, ageMs: 70 * MINUTE, speed: 45 }),

    makeTrip({ id: "t-3001", companyId: 3, carId: "301", driverId: 3557955700000031, route: ROUTES.rubavuKigali, progress: 0.7, ageMs: 3 * HOUR, speed: 58 }),

    // Completed history.
    makeTrip({ id: "t-1101", companyId: 1, carId: "101", driverId: 3557955700000009, route: ROUTES.kigaliHuye, progress: 1, status: "COMPLETED", ageMs: 1 * DAY, speed: 0 }),
    makeTrip({ id: "t-1102", companyId: 1, carId: "102", driverId: 3557955700000002, route: ROUTES.kigaliMusanze, progress: 1, status: "COMPLETED", ageMs: 2 * DAY, speed: 0 }),
    makeTrip({ id: "t-1103", companyId: 1, carId: "103", driverId: null, route: ROUTES.kigaliNyagatare, progress: 1, status: "COMPLETED", ageMs: 3 * DAY, speed: 0 }),
    makeTrip({ id: "t-1104", companyId: 1, carId: "104", driverId: 3557955700000003, route: ROUTES.kigaliMusanze, progress: 1, status: "COMPLETED", ageMs: 2 * DAY, speed: 0 }),
    makeTrip({ id: "t-1105", companyId: 1, carId: "105", driverId: 3557955700000004, route: ROUTES.kigaliHuye, progress: 1, status: "COMPLETED", ageMs: 4 * DAY, speed: 0 }),
    makeTrip({ id: "t-2101", companyId: 2, carId: "202", driverId: 3557955700000022, route: ROUTES.kigaliRubavu, progress: 1, status: "COMPLETED", ageMs: 1 * DAY, speed: 0 }),
    makeTrip({ id: "t-3101", companyId: 3, carId: "302", driverId: null, route: ROUTES.kigaliMusanze, progress: 1, status: "COMPLETED", ageMs: 2 * DAY, speed: 0 }),

    // Scheduled (not yet in Navigation).
    makeTrip({ id: "t-1201", companyId: 1, carId: "103", driverId: null, route: ROUTES.kigaliMusanze, progress: 0, status: "SCHEDULED", ageMs: 30 * MINUTE, speed: 0 }),
    makeTrip({ id: "t-2201", companyId: 2, carId: "202", driverId: null, route: ROUTES.kigaliRubavu, progress: 0, status: "SCHEDULED", ageMs: 45 * MINUTE, speed: 0 }),
  ]

  const staff: DemoStaff[] = [
    { id: 3557955700000001, companyId: 1, firstName: "Eric", lastName: "Niyonzima", email: "admin@kigalicitybuses.rw", phone: "+250 788 200 001", role: "ADMIN", status: "ACTIVE" },
    { id: 3557955700000002, companyId: 1, firstName: "Claudine", lastName: "Uwase", email: "claudine@kigalicitybuses.rw", phone: "+250 788 200 002", role: "DRIVER", status: "ACTIVE", vehicleId: "102" },
    { id: 3557955700000003, companyId: 1, firstName: "Jean Bosco", lastName: "Habimana", email: "jeanbosco@kigalicitybuses.rw", phone: "+250 788 200 003", role: "DRIVER", status: "ACTIVE", vehicleId: "104" },
    { id: 3557955700000004, companyId: 1, firstName: "Patrick", lastName: "Habimana", email: "patrick@kigalicitybuses.rw", phone: "+250 788 200 004", role: "DRIVER", status: "ACTIVE", vehicleId: "105" },
    { id: 3557955700000005, companyId: 1, firstName: "Alice", lastName: "Mutesi", email: "alice@kigalicitybuses.rw", phone: "+250 788 200 005", role: "FLEET_MANAGER", status: "ACTIVE" },
    { id: 3557955700000006, companyId: 1, firstName: "Samuel", lastName: "Nkurunziza", email: "samuel@kigalicitybuses.rw", phone: "+250 788 200 006", role: "SUPERVISOR", status: "ACTIVE" },
    { id: 3557955700000007, companyId: 1, firstName: "Diane", lastName: "Ingabire", email: "diane@kigalicitybuses.rw", phone: "+250 788 200 007", role: "WORKER", status: "ACTIVE" },
    { id: 3557955700000008, companyId: 1, firstName: "Peter", lastName: "Rwema", email: "peter@kigalicitybuses.rw", phone: "+250 788 200 008", role: "DRIVER", status: "ACTIVE" },
    { id: 3557955700000009, companyId: 1, firstName: "Moses", lastName: "Kamanzi", email: "moses@kigalicitybuses.rw", phone: "+250 788 200 009", role: "DRIVER", status: "ACTIVE", vehicleId: "101" },

    { id: 3557955700000011, companyId: 2, firstName: "Yvonne", lastName: "Kayitesi", email: "admin@virungacargo.rw", phone: "+250 788 300 001", role: "ADMIN", status: "ACTIVE" },
    { id: 3557955700000021, companyId: 2, firstName: "Emmanuel", lastName: "Ndayisaba", email: "emmanuel@virungacargo.rw", phone: "+250 788 300 002", role: "DRIVER", status: "ACTIVE", vehicleId: "201" },
    { id: 3557955700000022, companyId: 2, firstName: "Josiane", lastName: "Uwera", email: "josiane@virungacargo.rw", phone: "+250 788 300 003", role: "DRIVER", status: "ACTIVE", vehicleId: "202" },
    { id: 3557955700000023, companyId: 2, firstName: "Fabrice", lastName: "Mugisha", email: "fabrice@virungacargo.rw", phone: "+250 788 300 004", role: "DRIVER", status: "ACTIVE", vehicleId: "203" },
    { id: 3557955700000024, companyId: 2, firstName: "Aline", lastName: "Nyirahabimana", email: "aline@virungacargo.rw", phone: "+250 788 300 005", role: "FLEET_MANAGER", status: "ACTIVE" },

    { id: 3557955700000031, companyId: 3, firstName: "Olivier", lastName: "Ndayisaba", email: "admin@lakekivucoaches.rw", phone: "+250 788 400 001", role: "ADMIN", status: "ACTIVE" },
    { id: 3557955700000032, companyId: 3, firstName: "Grace", lastName: "Mukamana", email: "grace@lakekivucoaches.rw", phone: "+250 788 400 002", role: "DRIVER", status: "ACTIVE", vehicleId: "301" },

    { id: 3557955700000041, companyId: 4, firstName: "David", lastName: "Mugisha", email: "admin@easternexpress.rw", phone: "+250 788 500 001", role: "ADMIN", status: "ACTIVE" },

    { id: 3557955700000051, companyId: 5, firstName: "Sarah", lastName: "Uwera", email: "admin@nyungweeco.rw", phone: "+250 788 600 001", role: "ADMIN", status: "ACTIVE" },
  ]

  const accessRequests: DemoAccessRequest[] = [
    { id: 5001, companyId: 1, nexxauthUserId: 3557955700000101, firstName: "Grace", lastName: "Mukamana", email: "grace.m@example.rw", phone: "+250 788 777 101", role: "WORKER", status: "PENDING" },
    { id: 5002, companyId: 1, nexxauthUserId: 3557955700000102, firstName: "Olivier", lastName: "Ndayisaba", email: "olivier.n@example.rw", phone: "+250 788 777 102", role: "DRIVER", status: "PENDING" },
    { id: 5003, companyId: 2, nexxauthUserId: 3557955700000103, firstName: "Josiane", lastName: "Uwera", email: "josiane.u@example.rw", phone: "+250 788 777 103", role: "WORKER", status: "PENDING" },
  ]

  const adminRequests: DemoAdminRequest[] = [
    { id: 6001, companyId: 2, companyCode: "VCG-002", companyName: "Virunga Cargo Express", nexxauthUserId: 3557955700000201, firstName: "Chantal", lastName: "Umutoni", email: "chantal@example.rw", phone: "+250 788 888 201", role: "ADMIN", status: "PENDING" },
    { id: 6002, companyId: 1, companyCode: "KCB-001", companyName: "Kigali City Buses", nexxauthUserId: 3557955700000202, firstName: "Claude", lastName: "Nshimiyimana", email: "claude@example.rw", phone: "+250 788 888 202", role: "ADMIN", status: "PENDING" },
    { id: 6003, companyId: 3, companyCode: "LKC-003", companyName: "Lake Kivu Coaches", nexxauthUserId: 3557955700000203, firstName: "Diane", lastName: "Uwimana", email: "diane@example.rw", phone: "+250 788 888 203", role: "ADMIN", status: "PENDING" },
  ]

  const users: DemoUser[] = [
    { userId: 3557955762732533, firstName: "Aline", lastName: "Mukamana", email: "admin@gocavgo.com", phone: "+250 734 505 290", roles: ["CUSTOMER", "SUPER_ADMIN"], enabled: true },
    { userId: 3557955700000201, firstName: "Chantal", lastName: "Umutoni", email: "chantal@example.rw", phone: "+250 788 888 201", roles: ["CUSTOMER"], enabled: true },
    { userId: 3557955700000202, firstName: "Claude", lastName: "Nshimiyimana", email: "claude@example.rw", phone: "+250 788 888 202", roles: ["CUSTOMER"], enabled: true },
    { userId: 3557955700000203, firstName: "Diane", lastName: "Uwimana", email: "diane@example.rw", phone: "+250 788 888 203", roles: ["CUSTOMER"], enabled: true },
    { userId: 3557955700000100, firstName: "Test", lastName: "Operator", email: "operator@example.rw", phone: "+250 788 999 100", roles: ["CUSTOMER"], enabled: true },
    { userId: 3557955700000101, firstName: "Grace", lastName: "Mukamana", email: "grace.m@example.rw", phone: "+250 788 777 101", roles: ["CUSTOMER"], enabled: true },
    { userId: 3557955700000102, firstName: "Olivier", lastName: "Ndayisaba", email: "olivier.n@example.rw", phone: "+250 788 777 102", roles: ["CUSTOMER"], enabled: true },
    { userId: 3557955700000103, firstName: "Josiane", lastName: "Uwera", email: "josiane.u@example.rw", phone: "+250 788 777 103", roles: ["CUSTOMER"], enabled: true },
    { userId: 3557955700000199, firstName: "Second", lastName: "Superadmin", email: "second.admin@example.rw", phone: "+250 788 999 199", roles: ["CUSTOMER", "SUPER_ADMIN"], enabled: true },
  ]

  for (const member of staff) {
    if (users.some((user) => user.userId === member.id)) continue
    users.push({
      userId: member.id,
      firstName: member.firstName,
      lastName: member.lastName,
      email: member.email,
      phone: member.phone,
      roles: ["CUSTOMER", member.role],
      enabled: true,
    })
  }

  const packages: DemoPackage[] = [
    makePackage({ companyId: 1, trip: trips.find((trip) => trip.id === "t-1004")!, status: "IN_TRANSIT", ageMinutes: 130, deliveryType: "EXPRESS" }),
    makePackage({ companyId: 1, trip: trips.find((trip) => trip.id === "t-1004")!, status: "IN_TRANSIT", ageMinutes: 115 }),
    makePackage({ companyId: 1, trip: trips.find((trip) => trip.id === "t-1004")!, status: "PICKED_UP", ageMinutes: 95, deliveryType: "FRAGILE" }),
    makePackage({ companyId: 1, trip: trips.find((trip) => trip.id === "t-1004")!, status: "CREATED", ageMinutes: 60 }),
    makePackage({ companyId: 1, trip: trips.find((trip) => trip.id === "t-1004")!, status: "DELIVERED", ageMinutes: 240 }),
    makePackage({ companyId: 1, trip: trips.find((trip) => trip.id === "t-1004")!, status: "READY_FOR_COLLECTION", ageMinutes: 45 }),
    makePackage({ companyId: 1, trip: trips.find((trip) => trip.id === "t-1003")!, status: "ACCEPTED", ageMinutes: 80 }),
    makePackage({ companyId: 1, trip: trips.find((trip) => trip.id === "t-1003")!, status: "IN_TRANSIT", ageMinutes: 55, deliveryType: "EXPRESS" }),
    makePackage({ companyId: 1, trip: trips.find((trip) => trip.id === "t-1003")!, status: "DELIVERED", ageMinutes: 320 }),
    makePackage({ companyId: 1, trip: trips.find((trip) => trip.id === "t-1105")!, status: "DELIVERED", ageMinutes: 60 * 26 }),
    makePackage({ companyId: 2, trip: trips.find((trip) => trip.id === "t-2001")!, status: "IN_TRANSIT", ageMinutes: 160 }),
    makePackage({ companyId: 2, trip: trips.find((trip) => trip.id === "t-2001")!, status: "PICKED_UP", ageMinutes: 140, deliveryType: "FRAGILE" }),
    makePackage({ companyId: 2, trip: trips.find((trip) => trip.id === "t-2001")!, status: "CREATED", ageMinutes: 70 }),
    makePackage({ companyId: 2, trip: trips.find((trip) => trip.id === "t-2002")!, status: "ASSIGNED_DRIVER", ageMinutes: 50 }),
  ]

  return {
    version: 2,
    companies,
    cars,
    trips,
    packages,
    staff,
    accessRequests,
    adminRequests,
    users,
  }
}

/* -------------------------------------------------------------------------- */
/* Store access                                                               */
/* -------------------------------------------------------------------------- */

let cache: DemoStore | null = null
const listeners = new Set<() => void>()

function clone<T>(value: T): T {
  return typeof structuredClone === "function" ? structuredClone(value) : (JSON.parse(JSON.stringify(value)) as T)
}

export function getDemoStore(): DemoStore {
  if (cache) return cache
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as DemoStore
        if (parsed?.version === 2 && Array.isArray(parsed.companies)) {
          cache = parsed
          startTicker()
          return cache
        }
      }
    } catch {
      /* corrupt demo state — reseed */
    }
  }
  cache = seedStore()
  persistDemoStore()
  startTicker()
  return cache
}

export function persistDemoStore(): void {
  if (typeof window === "undefined" || !cache) return
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cache))
  } catch {
    /* storage may be unavailable/private */
  }
}

export function resetDemoStore(): void {
  cache = seedStore()
  persistDemoStore()
  notifyDemo()
}

let tickerStarted = false

function startTicker(): void {
  if (tickerStarted || typeof window === "undefined") return
  tickerStarted = true
  window.setInterval(() => {
    const store = getDemoStore()
    let changed = false
    for (const trip of store.trips) {
      if (trip.status !== "ACTIVE") continue
      trip.progress = Math.min(0.97, trip.progress + 0.006)
      trip.updatedAt = Date.now()
      changed = true
    }
    if (changed) notifyDemo()
  }, 5000)
}

export function subscribeDemo(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function notifyDemo(): void {
  for (const listener of listeners) {
    try {
      listener()
    } catch {
      /* keep other listeners alive */
    }
  }
}

/* -------------------------------------------------------------------------- */
/* Domain helpers                                                             */
/* -------------------------------------------------------------------------- */

export function demoCompanyById(id: number): DemoCompany | null {
  return getDemoStore().companies.find((company) => company.id === id) ?? null
}

export function demoCompanyStaff(companyId: number): DemoStaff[] {
  return getDemoStore().staff.filter((member) => member.companyId === companyId)
}

export function demoCarById(id: string): DemoCar | null {
  return getDemoStore().cars.find((car) => car.id === id) ?? null
}

export function demoTripById(id: string): DemoTrip | null {
  return getDemoStore().trips.find((trip) => trip.id === id) ?? null
}

export function demoActiveTrips(companyId: number): DemoTrip[] {
  return getDemoStore().trips.filter((trip) => trip.companyId === companyId && trip.status === "ACTIVE")
}

export function demoTripsByCompany(companyId: number): DemoTrip[] {
  return getDemoStore()
    .trips.filter((trip) => trip.companyId === companyId)
    .sort((a, b) => b.createdAt - a.createdAt)
}

export function demoTripsByCar(carId: string): DemoTrip[] {
  return getDemoStore()
    .trips.filter((trip) => trip.carId === carId)
    .sort((a, b) => b.createdAt - a.createdAt)
}

export function demoActiveTripForCar(carId: string): DemoTrip | null {
  return getDemoStore().trips.find((trip) => trip.carId === carId && trip.status === "ACTIVE") ?? null
}

export function demoDriverFor(car: DemoCar): DemoStaff | null {
  if (!car.driverId) return null
  return getDemoStore().staff.find((member) => member.id === car.driverId) ?? null
}

function splitVehicleName(car: DemoCar): { make: string; model: string } {
  const parts = car.model.trim().split(/\s+/)
  const derivedMake = parts[0] ?? ""
  const derivedModel = parts.slice(1).join(" ") || car.model
  return {
    make: car.make ?? derivedMake,
    model: car.make ? car.model : derivedModel,
  }
}

export function demoVehicleMake(car: DemoCar): string {
  return splitVehicleName(car).make
}

export function demoVehicleModel(car: DemoCar): string {
  return splitVehicleName(car).model
}

export function demoVehicleDisplayModel(car: DemoCar): string {
  return [demoVehicleMake(car), demoVehicleModel(car)].filter(Boolean).join(" ")
}

export function demoVehicleType(car: DemoCar): DemoVehicleType {
  if (car.vehicleType) return car.vehicleType
  if (car.serviceType === "CARGO") return "TRUCK"
  const model = car.model.toLowerCase()
  if (model.includes("hiace")) return "VAN"
  if (model.includes("land cruiser")) return "SUV"
  if (model.includes("coaster")) return "MINIBUS"
  if (model.includes("bus") || model.includes("zk") || car.capacity > 45) return "BUS"
  return "MINIBUS"
}

export function demoVehicleStatus(car: DemoCar): DemoVehicleStatus {
  if (car.status) return car.status
  return demoActiveTripForCar(car.id) ? "OCCUPIED" : "AVAILABLE"
}

export function demoVehicleSettings(car: DemoCar): DemoVehicleSettings {
  return car.settings ?? {
    logout: false,
    devmode: false,
    deactivate: false,
    appmode: false,
    simulate: false,
  }
}

export function demoVehicleDetail(car: DemoCar) {
  const driver = demoDriverFor(car)
  return {
    id: car.id,
    companyId: car.companyId,
    companyName: demoCompanyById(car.companyId)?.companyName,
    make: demoVehicleMake(car),
    model: demoVehicleModel(car),
    capacity: car.capacity,
    licensePlate: car.plate,
    vehicleType: demoVehicleType(car),
    serviceType: car.serviceType,
    status: demoVehicleStatus(car),
    isOnline: car.isOnline,
    lastOnlineAt: car.isOnline ? new Date().toISOString() : null,
    driver: driver
      ? {
          id: driver.id,
          firstName: driver.firstName,
          lastName: driver.lastName,
          email: driver.email,
          phone: driver.phone,
          role: driver.role,
          status: driver.status,
        }
      : null,
  }
}

export function demoUserById(userId: number): DemoUser | null {
  return getDemoStore().users.find((user) => user.userId === userId) ?? null
}

export function demoTripPlaceState(trip: DemoTrip, place: DemoPlace, index: number) {
  const fraction = place.fraction ?? (index + 1) / Math.max(1, trip.destinations.length)
  const passed = trip.progress >= fraction - 0.0001
  const remainingDistance = Math.max(0, Math.round((fraction - trip.progress) * trip.totalDistance))
  return {
    passed,
    remainingDistance,
    passedTime: passed ? new Date(trip.updatedAt).toISOString() : null,
  }
}

export function demoCurrentLocation(trip: DemoTrip): { lat: number; lng: number; bearing: number } {
  const stops = [trip.origin, ...trip.destinations]
  const progress = Math.max(0, Math.min(1, trip.progress))
  for (let index = 1; index < stops.length; index += 1) {
    const prev = stops[index - 1]
    const next = stops[index]
    const start = prev.fraction ?? (index - 1) / (stops.length - 1)
    const end = next.fraction ?? index / (stops.length - 1)
    if (progress <= end || index === stops.length - 1) {
      const span = Math.max(0.0001, end - start)
      const local = Math.max(0, Math.min(1, (progress - start) / span))
      const lat = prev.lat + (next.lat - prev.lat) * local
      const lng = prev.lng + (next.lng - prev.lng) * local
      const bearing = (Math.atan2(next.lng - prev.lng, next.lat - prev.lat) * 180) / Math.PI
      return { lat, lng, bearing: (bearing + 360) % 360 }
    }
  }
  return { lat: trip.origin.lat, lng: trip.origin.lng, bearing: 0 }
}

export function demoRoutePolyline(trip: DemoTrip): number[][] {
  const stops = [trip.origin, ...trip.destinations]
  const points: number[][] = []
  for (let index = 1; index < stops.length; index += 1) {
    const prev = stops[index - 1]
    const next = stops[index]
    const steps = 10
    for (let step = 0; step < steps; step += 1) {
      const t = step / steps
      points.push([prev.lat + (next.lat - prev.lat) * t, prev.lng + (next.lng - prev.lng) * t])
    }
  }
  const last = stops[stops.length - 1]
  points.push([last.lat, last.lng])
  return points
}

export function demoPackageActivity(variables: {
  companyId: string
  startDate?: string
  endDate?: string
  statuses?: string[]
  tripId?: string
  carId?: string
  driverId?: string
}) {
  const store = getDemoStore()
  const companyId = Number(variables.companyId)
  const statuses = variables.statuses?.length ? new Set(variables.statuses.map((status) => status.toUpperCase())) : null
  const start = variables.startDate ? new Date(`${variables.startDate}T00:00:00`).getTime() : null
  const end = variables.endDate ? new Date(`${variables.endDate}T23:59:59`).getTime() : null

  const packages = store.packages.filter((pkg) => {
    if (pkg.companyId !== companyId) return false
    if (statuses && !statuses.has(pkg.status.toUpperCase())) return false
    if (start != null && pkg.createdAt < start) return false
    if (end != null && pkg.createdAt > end) return false
    const carId = pkg.carrierLegs.find((leg) => leg.vehicleId)?.vehicleId ?? null
    if (variables.tripId && String(pkg.tripId) !== String(variables.tripId)) return false
    if (variables.carId && String(carId) !== String(variables.carId)) return false
    if (variables.driverId && !pkg.carrierLegs.some((leg) => String(leg.driverId) === String(variables.driverId))) return false
    return true
  })

  const groups = new Map<string, { tripId: string | null; carId: string | null; plate: string; driverId: number | null; driverName: string; packageCount: number }>()
  for (const pkg of packages) {
    const trip = pkg.tripId ? demoTripById(pkg.tripId) : null
    const leg = pkg.carrierLegs.find((entry) => entry.vehicleId) ?? pkg.carrierLegs[0]
    const car = trip ? demoCarById(trip.carId) : leg?.vehicleId ? demoCarById(leg.vehicleId) : null
    const driver = trip?.driverId ? store.staff.find((member) => member.id === trip.driverId) : null
    const key = `${pkg.tripId ?? "none"}:${car?.id ?? "none"}`
    const existing = groups.get(key)
    if (existing) {
      existing.packageCount += 1
    } else {
      groups.set(key, {
        tripId: pkg.tripId,
        carId: car?.id ?? null,
        plate: car?.plate ?? "Unassigned",
        driverId: driver?.id ?? null,
        driverName: driver ? `${driver.firstName} ${driver.lastName}` : "Unassigned",
        packageCount: 1,
      })
    }
  }

  const active = packages.filter((pkg) => !["DELIVERED", "COMPLETED", "CANCELLED"].includes(pkg.status.toUpperCase()))

  return {
    companyId: String(companyId),
    startTime: start ?? 0,
    endTime: end ?? Date.now(),
    totalPackages: packages.length,
    inProgressPackages: active.length,
    packages,
    groups: [...groups.values()],
  }
}

export function demoGraphqlCars(companyId: number, limit = 50, offset = 0) {
  const store = getDemoStore()
  const cars = store.cars.filter((car) => car.companyId === companyId).slice(offset, offset + limit)
  return {
    limit,
    offset,
    total: store.cars.filter((car) => car.companyId === companyId).length,
    items: cars.map((car) => {
      const trip = demoActiveTripForCar(car.id)
      const driver = demoDriverFor(car)
      const location = trip ? demoCurrentLocation(trip) : null
      return {
        companyId: car.companyId,
        capacity: car.capacity,
        serviceType: car.serviceType,
        currentLocation: location
          ? {
              bearing: Math.round(location.bearing),
              location: { lat: location.lat, lng: location.lng },
              speed: trip?.speed ?? 0,
              timestamp: new Date().toISOString(),
            }
          : car.isOnline
            ? {
                bearing: 0,
                location: { lat: car.position[0], lng: car.position[1] },
                speed: 0,
                timestamp: new Date().toISOString(),
              }
            : null,
        currentDriver: driver
          ? { id: String(driver.id), name: `${driver.firstName} ${driver.lastName}`, phoneNumber: driver.phone }
          : null,
        id: car.id,
        isOnline: car.isOnline,
        activeTrip: trip ? demoGraphqlTrip(trip) : null,
        model: demoVehicleDisplayModel(car),
        plate: car.plate,
        status: car.isOnline ? "ONLINE" : "OFFLINE",
      }
    }),
  }
}

/** Trip rows for the reports page: status, car and driver in one shape. */
export function demoGraphqlCompanyTrips(companyId: number, startDate?: string, endDate?: string) {
  const from = startDate ? new Date(`${startDate}T00:00:00`).getTime() : Number.NEGATIVE_INFINITY
  const to = endDate ? new Date(`${endDate}T23:59:59.999`).getTime() : Number.POSITIVE_INFINITY
  return demoTripsByCompany(companyId)
    .filter((trip) => trip.createdAt >= from && trip.createdAt <= to)
    .map((trip) => {
    const car = demoCarById(trip.carId)
    const driver = trip.driverId ? getDemoStore().staff.find((member) => member.id === trip.driverId) ?? null : null
    return {
      id: trip.id,
      status: trip.status,
      createdAt: trip.createdAt,
      carDriver: {
        car: {
          id: car?.id ?? trip.carId,
          plate: car?.plate ?? "",
          serviceType: car?.serviceType ?? "PASSENGER",
        },
        driver: driver ? { id: String(driver.id), name: `${driver.firstName} ${driver.lastName}` } : null,
      },
    }
  })
}

export function demoGraphqlTrip(trip: DemoTrip) {
  const places = [trip.origin, ...trip.destinations]
  return {
    id: trip.id,
    createdAt: new Date(trip.createdAt).toISOString(),
    updatedAt: new Date(trip.updatedAt).toISOString(),
    totalDistance: trip.totalDistance,
    status: trip.status,
    origin: {
      id: trip.origin.id,
      addres: trip.origin.addres,
      lat: trip.origin.lat,
      lng: trip.origin.lng,
    },
    destinations: trip.destinations.map((place, index) => {
      const state = demoTripPlaceState(trip, place, index)
      return {
        id: place.id,
        addres: place.addres,
        lat: place.lat,
        lng: place.lng,
        index: index + 1,
        fare: place.fare ?? 0,
        remainingDistance: state.remainingDistance,
        isPassed: state.passed,
        passedTime: state.passedTime,
      }
    }),
    // Placeholder used by some views when they need the full stop list.
    places,
  }
}

export function demoGraphqlSnapshot(tripId: string) {
  const trip = demoTripById(tripId)
  if (!trip) return null
  const car = demoCarById(trip.carId)
  const totalSeats = car?.capacity ?? 48
  const numeric = Number(trip.id.replace(/\D/g, "")) || 7
  const occupied = Math.min(totalSeats, Math.round(totalSeats * (0.52 + (numeric % 25) / 100)))
  const pendingPayment = Math.round(occupied * 0.12)
  const places = [trip.origin, ...trip.destinations]
  const locations = places.map((place, index) => {
    const isOrigin = index === 0
    const state = isOrigin ? { passed: true, remainingDistance: 0 } : demoTripPlaceState(trip, place, index - 1)
    const seats = isOrigin ? Math.round(occupied * 0.85) : Math.max(1, Math.round(occupied / places.length))
    return {
      locationId: place.id,
      addres: place.addres,
      type: isOrigin ? "ORIGIN" : "DESTINATION",
      order: index,
      status: state.passed ? "COMPLETED" : index === 1 ? "ACTIVE" : "PENDING",
      remainingDistance: state.remainingDistance,
      seats: {
        pickup: seats,
        dropoff: isOrigin ? 0 : seats,
        pendingPayment,
        availableFromHere: Math.max(0, totalSeats - seats),
        totalAmountPaid: seats * (place.fare || 3500),
        totalAmountPending: pendingPayment * (place.fare || 3500),
      },
    }
  })

  return {
    tripId: trip.id,
    tripStatus: trip.status,
    lastUpdated: new Date().toISOString(),
    capacity: {
      totalSeats,
      availableSeats: Math.max(0, totalSeats - occupied),
      occupiedSeats: occupied,
      pendingPaymentSeats: pendingPayment,
      totalAmountPending: pendingPayment * 3500,
      totalAmountPaid: (occupied - pendingPayment) * 3500,
    },
    locations,
    summary: {
      totalTickets: occupied,
      paidTickets: occupied - pendingPayment,
      pendingPayments: pendingPayment,
      completedDropoffs: trip.destinations.filter((place, index) => demoTripPlaceState(trip, place, index).passed).length,
    },
  }
}

export function demoNavigationTrip(tripId: string) {
  const trip = demoTripById(tripId)
  if (!trip) return null
  const location = demoCurrentLocation(trip)
  const places = [trip.origin, ...trip.destinations]
  const polyline = demoRoutePolyline(trip)
  const cumulativeDistances: number[] = []
  let travelled = 0
  for (let index = 0; index < polyline.length; index += 1) {
    if (index > 0) {
      travelled += haversineKm(
        { lat: polyline[index - 1][0], lng: polyline[index - 1][1] },
        { lat: polyline[index][0], lng: polyline[index][1] },
      )
    }
    cumulativeDistances.push(Math.round(travelled * 1000))
  }

  return {
    trip: {
      id: Number(trip.id.replace(/\D/g, "")) || 1,
      carId: trip.carId,
      status: trip.status,
      waypoints: places.map((place) => ({
        id: place.id,
        name: place.addres,
        latitude: place.lat,
        longitude: place.lng,
      })),
      route: {
        polyline,
        cumulativeDistances,
        totalDistance: trip.totalDistance,
        totalDuration: Math.round((trip.totalDistance / 1000 / Math.max(20, trip.speed)) * 3600),
        legStopIndices: places.map((_, index) => index),
        legCumulativeDistances: places.map((place) => Math.round((place.fraction ?? 0) * trip.totalDistance)),
        legDurations: places.map((_, index) => Math.round(((trip.totalDistance / 1000) * index) / Math.max(1, places.length))),
      },
      waypointProgresses: places.map((place, index) => {
        const state = index === 0
          ? { passed: true, remainingDistance: trip.totalDistance, passedTime: new Date(trip.createdAt).toISOString() }
          : demoTripPlaceState(trip, place, index - 1)
        return {
          waypointIndex: index,
          waypointId: place.id,
          waypointName: place.addres,
          latitude: place.lat,
          longitude: place.lng,
          state: state.passed ? "DONE" : index === 1 ? "APPROACHING" : "APPROACHING",
          arrivedAt: state.passed ? state.passedTime : null,
          remainingDistance: state.remainingDistance,
          remainingTime: Math.round(state.remainingDistance / Math.max(5, trip.speed)),
        }
      }),
      includeOrigin: true,
      isCityTrip: false,
      createdAt: new Date(trip.createdAt).toISOString(),
      completedAt: trip.status === "COMPLETED" ? new Date(trip.updatedAt).toISOString() : null,
    },
    currentLocation:
      trip.status === "ACTIVE"
        ? {
            carId: trip.carId,
            latitude: location.lat,
            longitude: location.lng,
            speed: trip.speed,
            heading: location.bearing,
            timestamp: new Date().toISOString(),
          }
        : null,
    instructions: null,
  }
}
