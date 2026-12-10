"use client"

import { demoGraphql } from "./graphql"
import { demoMembership } from "./session"
import {
  demoCarById,
  demoCompanyById,
  demoNavigationTrip,
  demoUserById,
  demoVehicleDetail,
  demoVehicleMake,
  demoVehicleModel,
  demoVehicleSettings,
  demoVehicleStatus,
  demoVehicleType,
  getDemoStore,
  notifyDemo,
  persistDemoStore,
  type DemoAdminRequest,
  type DemoCar,
  type DemoStaff,
} from "./store"

const LATENCY_MS = 90

function wait(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, LATENCY_MS))
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  })
}

function noContent(): Response {
  return new Response(null, { status: 204 })
}

function error(message: string, status = 400): Response {
  return json({ message }, status)
}

function bodyOf(init?: RequestInit): Record<string, unknown> {
  if (!init?.body) return {}
  if (typeof init.body !== "string") return {}
  try {
    return JSON.parse(init.body) as Record<string, unknown>
  } catch {
    return {}
  }
}

function urlOf(input: RequestInfo | URL): URL {
  const raw = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url
  try {
    return new URL(raw, typeof window !== "undefined" ? window.location.origin : "http://localhost:3000")
  } catch {
    return new URL("http://localhost:3000/")
  }
}

function staffWithVehicle(member: DemoStaff) {
  const car = member.vehicleId ? getDemoStore().cars.find((entry) => entry.id === member.vehicleId) : null
  return {
    id: member.id,
    firstName: member.firstName,
    lastName: member.lastName,
    email: member.email,
    phone: member.phone,
    status: member.status,
    role: member.role,
    vehicle: car ? { id: car.id, licensePlate: car.plate } : null,
  }
}

function uniqueCompanyCode(name: string, id: number): string {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("")
    .slice(0, 3) || "CMP"
  return `${initials}-${String(id).padStart(3, "0")}`
}

function addStaffForRequest(request: DemoAdminRequest): void {
  const store = getDemoStore()
  if (store.staff.some((member) => member.id === request.nexxauthUserId)) return
  const user = demoUserById(request.nexxauthUserId)
  store.staff.push({
    id: request.nexxauthUserId,
    companyId: request.companyId,
    firstName: request.firstName,
    lastName: request.lastName,
    email: request.email,
    phone: request.phone,
    role: request.role,
    status: "ACTIVE",
  })
  if (user && !user.roles.some((role) => role.toUpperCase().replace(/^ROLE_/, "") === request.role)) {
    user.roles.push(request.role)
  }
}

/* -------------------------------------------------------------------------- */
/* REST routes                                                                */
/* -------------------------------------------------------------------------- */

function handleSuperAdmin(path: string, method: string, init?: RequestInit): Response | null {
  const store = getDemoStore()

  if (path === "/main/super-admin/companies" && method === "GET") {
    return json(store.companies)
  }

  if (path === "/main/super-admin/companies" && method === "POST") {
    const body = bodyOf(init)
    const id = Math.max(0, ...store.companies.map((company) => company.id)) + 1
    const companyName = String(body.companyName ?? "").trim() || `New company ${id}`
    const company = {
      id,
      companyName,
      companyCode: String(body.companyCode ?? uniqueCompanyCode(companyName, id)),
      email: body.email ? String(body.email) : undefined,
      phone: body.phone ? String(body.phone) : undefined,
      address: body.address ? String(body.address) : undefined,
      city: body.city ? String(body.city) : undefined,
      status: (body.status ? String(body.status) : "ACTIVE") as "ACTIVE" | "INACTIVE" | "SUSPENDED",
    }
    store.companies.push(company)
    persistDemoStore()
    notifyDemo()
    return json(company, 201)
  }

  const companyMatch = path.match(/^\/main\/super-admin\/companies\/(\d+)$/)
  if (companyMatch && method === "PUT") {
    const id = Number(companyMatch[1])
    const company = demoCompanyById(id)
    if (!company) return error("Company not found", 404)
    const body = bodyOf(init)
    const companyName = String(body.companyName ?? "").trim()
    if (!companyName) return error("Company name is required")
    company.companyName = companyName
    company.email = body.email ? String(body.email) : undefined
    company.phone = body.phone ? String(body.phone) : undefined
    company.address = body.address ? String(body.address) : undefined
    company.city = body.city ? String(body.city) : undefined
    if (body.status) {
      const status = String(body.status)
      if (!["ACTIVE", "INACTIVE", "SUSPENDED"].includes(status)) return error("Invalid company status")
      company.status = status as "ACTIVE" | "INACTIVE" | "SUSPENDED"
    }
    persistDemoStore()
    notifyDemo()
    return json(company)
  }

  const statusMatch = path.match(/^\/main\/super-admin\/companies\/(\d+)\/status$/)
  if (statusMatch && method === "PUT") {
    const id = Number(statusMatch[1])
    const company = demoCompanyById(id)
    if (!company) return error("Company not found", 404)
    const body = bodyOf(init)
    const status = String(body.status ?? "")
    if (!["ACTIVE", "INACTIVE", "SUSPENDED"].includes(status)) return error("Invalid company status")
    company.status = status as "ACTIVE" | "INACTIVE" | "SUSPENDED"
    persistDemoStore()
    notifyDemo()
    return noContent()
  }

  if (path === "/main/super-admin/admin-access-requests" && method === "GET") {
    return json(store.adminRequests.filter((request) => request.status === "PENDING"))
  }

  const globalAdminMatch = path.match(/^\/main\/super-admin\/admin-access-requests\/(\d+)\/(approve|reject)$/)
  if (globalAdminMatch && method === "POST") {
    const id = Number(globalAdminMatch[1])
    const action = globalAdminMatch[2]
    const request = store.adminRequests.find((entry) => entry.id === id)
    if (!request) return error("Request not found", 404)
    if (action === "approve") addStaffForRequest(request)
    store.adminRequests = store.adminRequests.filter((entry) => entry.id !== id)
    persistDemoStore()
    notifyDemo()
    return noContent()
  }

  if (path === "/main/super-admin/super-admins" && method === "GET") {
    return json(
      store.users
        .filter((user) =>
          user.roles.some((role) => role.toUpperCase().replace(/^ROLE_/, "") === "SUPER_ADMIN"),
        )
        .map((user) => ({
          userId: user.userId,
          firstName: user.firstName,
          lastName: user.lastName,
          email: user.email,
          phone: user.phone,
          enabled: user.enabled,
        })),
    )
  }

  const userMatch = path.match(/^\/main\/super-admin\/users\/(\d+)$/)
  if (userMatch && method === "GET") {
    const user = demoUserById(Number(userMatch[1]))
    if (!user) return error("User not found", 404)
    return json(user)
  }

  const grantMatch = path.match(/^\/main\/super-admin\/users\/(\d+)\/super-admin$/)
  if (grantMatch && (method === "POST" || method === "DELETE")) {
    const user = demoUserById(Number(grantMatch[1]))
    if (!user) return error("User not found", 404)
    const hasRole = user.roles.some((role) => role.toUpperCase().replace(/^ROLE_/, "") === "SUPER_ADMIN")
    if (method === "POST" && !hasRole) user.roles.push("SUPER_ADMIN")
    if (method === "DELETE") user.roles = user.roles.filter((role) => role.toUpperCase().replace(/^ROLE_/, "") !== "SUPER_ADMIN")
    persistDemoStore()
    notifyDemo()
    return noContent()
  }

  return null
}

function handleCompanyAdmin(path: string, method: string, init?: RequestInit): Response | null {
  const store = getDemoStore()

  const staffMatch = path.match(/^\/main\/company-admin\/companies\/(\d+)\/staff$/)
  if (staffMatch && method === "GET") {
    const companyId = Number(staffMatch[1])
    return json(store.staff.filter((member) => member.companyId === companyId).map(staffWithVehicle))
  }

  const unassignMatch = path.match(/^\/main\/company-admin\/companies\/(\d+)\/staff\/(\d+)\/driver-assignments$/)
  if (unassignMatch && method === "DELETE") {
    const member = store.staff.find((entry) => entry.id === Number(unassignMatch[2]))
    if (!member) return error("Staff member not found", 404)
    const car = store.cars.find((entry) => entry.id === member.vehicleId)
    if (car) car.driverId = null
    member.vehicleId = null
    persistDemoStore()
    notifyDemo()
    return noContent()
  }

  const roleMatch = path.match(/^\/main\/company-admin\/companies\/(\d+)\/staff\/(\d+)\/role$/)
  if (roleMatch && method === "PUT") {
    const member = store.staff.find((entry) => entry.id === Number(roleMatch[2]))
    if (!member) return error("Staff member not found", 404)
    const role = String(bodyOf(init).role ?? "")
    if (!["ADMIN", "DRIVER", "FLEET_MANAGER", "SUPERVISOR", "WORKER"].includes(role)) return error("Invalid role")
    member.role = role as DemoStaff["role"]
    persistDemoStore()
    notifyDemo()
    return json(staffWithVehicle(member))
  }

  const statusMatch = path.match(/^\/main\/company-admin\/companies\/(\d+)\/staff\/(\d+)\/status$/)
  if (statusMatch && method === "PUT") {
    const member = store.staff.find((entry) => entry.id === Number(statusMatch[2]))
    if (!member) return error("Staff member not found", 404)
    const status = String(bodyOf(init).status ?? "").toUpperCase()
    if (!["ACTIVE", "INACTIVE", "SUSPENDED", "PENDING_VERIFICATION"].includes(status)) {
      return error("Invalid status")
    }
    member.status = status
    persistDemoStore()
    notifyDemo()
    return json(staffWithVehicle(member))
  }

  const removeStaffMatch = path.match(/^\/main\/company-admin\/companies\/(\d+)\/staff\/(\d+)$/)
  if (removeStaffMatch && method === "DELETE") {
    const id = Number(removeStaffMatch[2])
    const member = store.staff.find((entry) => entry.id === id)
    if (member?.vehicleId) {
      const car = store.cars.find((entry) => entry.id === member.vehicleId)
      if (car) car.driverId = null
    }
    store.staff = store.staff.filter((entry) => entry.id !== id)
    persistDemoStore()
    notifyDemo()
    return noContent()
  }

  const accessMatch = path.match(/^\/main\/company-admin\/companies\/(\d+)\/access-requests$/)
  if (accessMatch && method === "GET") {
    const companyId = Number(accessMatch[1])
    return json(store.accessRequests.filter((request) => request.companyId === companyId && request.status === "PENDING"))
  }

  const accessActionMatch = path.match(/^\/main\/company-admin\/companies\/(\d+)\/access-requests\/(\d+)\/(approve|reject)$/)
  if (accessActionMatch && method === "POST") {
    const id = Number(accessActionMatch[2])
    const request = store.accessRequests.find((entry) => entry.id === id)
    if (!request) return error("Request not found", 404)
    if (accessActionMatch[3] === "approve") {
      addStaffForRequest({ ...request, companyCode: "", companyName: "" })
    }
    store.accessRequests = store.accessRequests.filter((entry) => entry.id !== id)
    persistDemoStore()
    notifyDemo()
    return noContent()
  }

  const adminMatch = path.match(/^\/main\/company-admin\/companies\/(\d+)\/admin-access-requests$/)
  if (adminMatch && method === "GET") {
    const companyId = Number(adminMatch[1])
    return json(store.adminRequests.filter((request) => request.companyId === companyId && request.status === "PENDING"))
  }

  const adminActionMatch = path.match(/^\/main\/company-admin\/companies\/(\d+)\/admin-access-requests\/(\d+)\/(approve|reject)$/)
  if (adminActionMatch && method === "POST") {
    const id = Number(adminActionMatch[2])
    const request = store.adminRequests.find((entry) => entry.id === id)
    if (!request) return error("Request not found", 404)
    if (adminActionMatch[3] === "approve") addStaffForRequest(request)
    store.adminRequests = store.adminRequests.filter((entry) => entry.id !== id)
    persistDemoStore()
    notifyDemo()
    return noContent()
  }

  return null
}

function handleVehicles(
  path: string,
  method: string,
  init: RequestInit | undefined,
  query: URLSearchParams,
): Response | null {
  const store = getDemoStore()

  if (path === "/main/vehicles" && method === "POST") {
    const body = bodyOf(init)
    const companyCode = String(body.companyCode ?? "").trim().toLowerCase()
    const company = store.companies.find((entry) => entry.companyCode.toLowerCase() === companyCode)
    if (!company) return error("Company not found", 404)

    const plate = String(body.licensePlate ?? "").trim().toUpperCase()
    if (!plate) return error("License plate is required")
    if (store.cars.some((car) => car.companyId === company.id && car.plate.toUpperCase() === plate)) {
      return error("A vehicle with this license plate already exists")
    }

    const serviceType = String(body.serviceType ?? "PASSENGER_CARGO")
    if (!["PASSENGER", "CARGO", "PASSENGER_CARGO"].includes(serviceType)) {
      return error("Invalid service type")
    }

    const nextId = String(Math.max(0, ...store.cars.map((car) => Number(car.id) || 0)) + 1)
    const make = String(body.make ?? "").trim()
    const model = String(body.model ?? "").trim()
    const car: DemoCar = {
      id: nextId,
      companyId: company.id,
      plate,
      make: make || undefined,
      model: model || "Vehicle",
      capacity: serviceType === "CARGO" ? 0 : Number(body.capacity) || 0,
      serviceType: serviceType as DemoCar["serviceType"],
      isOnline: false,
      driverId: null,
      position: [-1.9441, 30.0619],
    }
    store.cars.push(car)
    persistDemoStore()
    notifyDemo()
    return json({ ...demoVehicleDetail(car), initialPassword: `cavgo-${Math.random().toString(36).slice(2, 8)}` }, 201)
  }

  const detailMatch = path.match(/^\/main\/vehicles\/([^/]+)$/)
  if (detailMatch) {
    const car = demoCarById(decodeURIComponent(detailMatch[1]))
    if (!car) return error("Vehicle not found", 404)

    if (method === "GET") return json(demoVehicleDetail(car))

    if (method === "PUT") {
      const body = bodyOf(init)
      const plate = String(body.licensePlate ?? car.plate).trim().toUpperCase()
      if (!plate) return error("License plate is required")
      if (
        store.cars.some(
          (other) =>
            other.id !== car.id &&
            other.companyId === car.companyId &&
            other.plate.toUpperCase() === plate,
        )
      ) {
        return error("A vehicle with this license plate already exists")
      }

      const make = String(body.make ?? demoVehicleMake(car)).trim()
      const model = String(body.model ?? demoVehicleModel(car)).trim()
      if (!make || !model) return error("Make and model are required")

      const serviceType = String(body.serviceType ?? car.serviceType)
      if (!["PASSENGER", "CARGO", "PASSENGER_CARGO"].includes(serviceType)) {
        return error("Invalid service type")
      }

      const vehicleType = String(body.vehicleType ?? demoVehicleType(car))
      if (!["SEDAN", "SUV", "TRUCK", "VAN", "MOTORCYCLE", "BUS", "MINIBUS"].includes(vehicleType)) {
        return error("Invalid vehicle type")
      }

      if (body.status) {
        const status = String(body.status)
        if (!["AVAILABLE", "OCCUPIED", "MAINTENANCE", "OUT_OF_SERVICE"].includes(status)) {
          return error("Invalid vehicle status")
        }
        car.status = status as DemoCar["status"]
      }

      car.make = make
      car.model = model
      car.plate = plate
      car.serviceType = serviceType as DemoCar["serviceType"]
      car.vehicleType = vehicleType as DemoCar["vehicleType"]
      car.capacity = serviceType === "CARGO" ? 0 : Math.max(0, Number(body.capacity) || 0)

      persistDemoStore()
      notifyDemo()
      return json(demoVehicleDetail(car))
    }

    if (method === "DELETE") {
      const driver = store.staff.find((member) => member.vehicleId === car.id)
      if (driver) driver.vehicleId = null
      store.cars = store.cars.filter((entry) => entry.id !== car.id)
      store.trips = store.trips.filter((trip) => trip.carId !== car.id)
      persistDemoStore()
      notifyDemo()
      return noContent()
    }
  }

  const statusMatch = path.match(/^\/main\/vehicles\/([^/]+)\/status$/)
  if (statusMatch && method === "PUT") {
    const car = demoCarById(decodeURIComponent(statusMatch[1]))
    if (!car) return error("Vehicle not found", 404)
    const status = String(query.get("status") ?? bodyOf(init).status ?? "")
    if (!["AVAILABLE", "OCCUPIED", "MAINTENANCE", "OUT_OF_SERVICE"].includes(status)) {
      return error("Invalid vehicle status")
    }
    car.status = status as DemoCar["status"]
    persistDemoStore()
    notifyDemo()
    return json(demoVehicleDetail(car))
  }

  const settingsMatch = path.match(/^\/main\/vehicles\/([^/]+)\/settings$/)
  if (settingsMatch) {
    const car = demoCarById(decodeURIComponent(settingsMatch[1]))
    if (!car) return error("Vehicle not found", 404)
    const current = demoVehicleSettings(car)

    if (method === "GET") {
      return json({
        id: Number(car.id) || 0,
        vehicleId: Number(car.id) || 0,
        ...current,
      })
    }

    if (method === "PUT") {
      const body = bodyOf(init)
      const readBoolean = (key: keyof typeof current) =>
        typeof body[key] === "boolean" ? (body[key] as boolean) : current[key]
      const next = {
        logout: readBoolean("logout"),
        devmode: readBoolean("devmode"),
        deactivate: readBoolean("deactivate"),
        appmode: readBoolean("appmode"),
        simulate: readBoolean("simulate"),
      }
      car.settings = next
      persistDemoStore()
      notifyDemo()
      return json({
        id: Number(car.id) || 0,
        vehicleId: Number(car.id) || 0,
        ...next,
      })
    }
  }

  const assignMatch = path.match(/^\/main\/vehicles\/([^/]+)\/(assign|swap)\/([^/]+)$/)
  if (assignMatch && (method === "POST" || method === "PUT")) {
    const car = demoCarById(decodeURIComponent(assignMatch[1]))
    if (!car) return error("Vehicle not found", 404)
    const driver = store.staff.find(
      (member) =>
        String(member.id) === decodeURIComponent(assignMatch[3]) &&
        String(member.role).toUpperCase() === "DRIVER",
    )
    if (!driver) return error("Driver not found", 404)

    const previousDriver = car.driverId
      ? store.staff.find((member) => member.id === car.driverId)
      : null
    if (previousDriver && previousDriver.vehicleId === car.id) previousDriver.vehicleId = null

    if (driver.vehicleId && driver.vehicleId !== car.id) {
      const previousCar = store.cars.find((entry) => entry.id === driver.vehicleId)
      if (previousCar && previousCar.driverId === driver.id) previousCar.driverId = null
    }

    car.driverId = driver.id
    driver.vehicleId = car.id
    persistDemoStore()
    notifyDemo()
    return json({
      vehicleId: car.id,
      licensePlate: car.plate,
      driverId: driver.id,
      driverName: `${driver.firstName} ${driver.lastName}`.trim(),
    })
  }

  const unassignMatch = path.match(/^\/main\/vehicles\/([^/]+)\/unassign$/)
  if (unassignMatch && method === "DELETE") {
    const car = demoCarById(decodeURIComponent(unassignMatch[1]))
    if (!car) return error("Vehicle not found", 404)
    const driver = car.driverId
      ? store.staff.find((member) => member.id === car.driverId)
      : null
    if (driver && driver.vehicleId === car.id) driver.vehicleId = null
    car.driverId = null
    persistDemoStore()
    notifyDemo()
    return noContent()
  }

  return null
}

export async function demoFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  await wait()

  const url = urlOf(input)
  const path = url.pathname.replace(/\/+$/, "") || "/"
  const method = (init.method ?? "GET").toUpperCase()

  // GraphQL (queries and the initial snapshot fetch).
  if (path.endsWith("/graphql")) {
    const body = bodyOf(init)
    return json(demoGraphql({ query: typeof body.query === "string" ? body.query : "", variables: (body.variables as Record<string, unknown>) ?? {} }))
  }

  // Navigation trip details used by the focused car map.
  const navigationMatch = path.match(/^\/api\/trips\/([^/]+)$/)
  if (navigationMatch && method === "GET") {
    const trip = demoNavigationTrip(decodeURIComponent(navigationMatch[1]))
    if (!trip) return error("Trip not found", 404)
    return json(trip)
  }

  if (path === "/main/staff/me" && method === "GET") {
    const membership = demoMembership()
    if (!membership) return noContent()
    return json(membership)
  }

  if (path === "/main/company-admin-access-requests/validate-company-code" && method === "POST") {
    const code = String(bodyOf(init).companyCode ?? "").trim().toLowerCase()
    const found = getDemoStore().companies.some((company) => company.companyCode.toLowerCase() === code)
    return found ? noContent() : error("Company code not found", 404)
  }

  if (path === "/main/company-admin-access-requests" && method === "POST") {
    return noContent()
  }

  const vehicleResponse = handleVehicles(path, method, init, url.searchParams)
  if (vehicleResponse) return vehicleResponse

  const superAdminResponse = handleSuperAdmin(path, method, init)
  if (superAdminResponse) return superAdminResponse

  const companyAdminResponse = handleCompanyAdmin(path, method, init)
  if (companyAdminResponse) return companyAdminResponse

  // Keep unhandled calls visibly failing instead of silently hitting the network.
  return error(`Demo mode: no handler for ${method} ${path}`, 404)
}
