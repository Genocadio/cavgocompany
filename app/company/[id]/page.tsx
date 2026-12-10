"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import {
  Activity,
  ArrowLeft,
  CarFront,
  Check,
  ChevronRight,
  Loader2,
  Mail,
  Package,
  Phone,
  Plus,
  Settings,
  Users,
  X,
} from "lucide-react"
import AppHeader from "@/components/app-header"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useToast } from "@/hooks/use-toast"
import { useAuth } from "@/context/auth-context"
import { useCompanyCars } from "@/hooks/use-company-cars"
import { ALL_PACKAGE_STATUSES, useCompanyPackages } from "@/hooks/use-company-packages"
import { useSuperAdminCompany } from "@/hooks/use-super-admin-company"
import { authenticatedFetch, getGatewayBaseUrl } from "@/lib/auth-client"
import { setSelectedCompanyId } from "@/lib/super-admin-company"

type Role = "ADMIN" | "DRIVER" | "FLEET_MANAGER" | "SUPERVISOR" | "WORKER"

interface CompanyStaff {
  id: number
  firstName?: string
  lastName?: string
  email?: string
  phone?: string
  status?: string
  role?: Role | null
  vehicle?: { id: number; licensePlate?: string } | null
}

interface CompanyRequest {
  id: number
  nexxauthUserId: number
  firstName?: string
  lastName?: string
  email?: string
  phone?: string
  role?: Role | null
  status?: string
  companyCode?: string
  companyName?: string
}

const emptyVehicle = {
  licensePlate: "",
  make: "",
  model: "",
  vehicleType: "BUS",
  serviceType: "PASSENGER_CARGO",
  capacity: "48",
}

const emptySettings = {
  companyName: "",
  email: "",
  phone: "",
  address: "",
  city: "",
}

const VEHICLE_TYPES = ["BUS", "MINIBUS", "VAN", "SUV", "SEDAN", "TRUCK", "MOTORCYCLE"]
const SERVICE_TYPES = [
  { value: "PASSENGER", label: "Passenger" },
  { value: "CARGO", label: "Cargo" },
  { value: "PASSENGER_CARGO", label: "Passenger + Cargo" },
] as const

function localDateString(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

async function overviewApi<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await authenticatedFetch(`${getGatewayBaseUrl()}${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...init?.headers },
    })
  } catch {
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

function displayName(person: { firstName?: string; lastName?: string; email?: string; phone?: string }, id: number) {
  const name = [person.firstName, person.lastName].filter(Boolean).join(" ").trim()
  return name || person.email || person.phone || `User ${id}`
}

function initials(person: { firstName?: string; lastName?: string; email?: string }, id: number) {
  const first = person.firstName?.[0] ?? ""
  const last = person.lastName?.[0] ?? ""
  const value = `${first}${last}`.toUpperCase()
  return value || String(id).slice(-2)
}

function statusVariant(status?: string): "default" | "secondary" | "destructive" | "outline" {
  if (status === "ACTIVE" || status === "ONLINE" || status === "APPROVED") return "default"
  if (status === "SUSPENDED" || status === "REJECTED") return "destructive"
  return "secondary"
}

function serviceLabel(serviceType?: string) {
  if (serviceType === "PASSENGER") return "Passenger"
  if (serviceType === "CARGO") return "Cargo"
  return "Passenger + Cargo"
}

function randomDeviceKey(): string {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  let binary = ""
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

function Metric({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: typeof CarFront
  label: string
  value: string | number
  hint?: string
}) {
  return (
    <Card>
      <CardContent className="flex items-start justify-between gap-3 py-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
          <p className="mt-1 text-2xl font-semibold">{value}</p>
          {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
        </div>
        <div className="rounded-lg bg-primary/10 p-2 text-primary">
          <Icon className="h-4 w-4" />
        </div>
      </CardContent>
    </Card>
  )
}

export default function CompanyOverviewPage() {
  const params = useParams()
  const router = useRouter()
  const { toast } = useToast()
  const { isAuthenticated, isLoading: authLoading, isSuperAdmin } = useAuth()
  const companyId = Number(params.id)

  useEffect(() => {
    if (isSuperAdmin && Number.isFinite(companyId) && companyId > 0) setSelectedCompanyId(companyId)
  }, [isSuperAdmin, companyId])

  const { company, loading: companyLoading, error: companyError, refetch: refetchCompany } = useSuperAdminCompany(
    companyId,
    isSuperAdmin && isAuthenticated,
  )
  const { cars, isLoading: carsLoading, error: carsError, refetch: refetchCars } = useCompanyCars({
    companyId: isSuperAdmin ? companyId : null,
  })

  const [staff, setStaff] = useState<CompanyStaff[]>([])
  const [accessRequests, setAccessRequests] = useState<CompanyRequest[]>([])
  const [adminRequests, setAdminRequests] = useState<CompanyRequest[]>([])
  const [dataLoading, setDataLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [addVehicleOpen, setAddVehicleOpen] = useState(false)
  const [vehicleForm, setVehicleForm] = useState(emptyVehicle)
  const [settingsForm, setSettingsForm] = useState(emptySettings)

  useEffect(() => {
    if (!company) return
    setSettingsForm({
      companyName: company.companyName ?? "",
      email: company.email ?? "",
      phone: company.phone ?? "",
      address: company.address ?? "",
      city: company.city ?? "",
    })
  }, [company])

  const endDate = useMemo(() => localDateString(new Date()), [])
  const startDate = useMemo(() => {
    const date = new Date()
    date.setDate(date.getDate() - 30)
    return localDateString(date)
  }, [])
  const { data: packageActivity } = useCompanyPackages({
    companyId: isSuperAdmin ? companyId : null,
    startDate,
    endDate,
    statuses: [...ALL_PACKAGE_STATUSES],
    enabled: isSuperAdmin && !!companyId,
  })

  const loadManagement = useCallback(
    async (showSpinner = true) => {
      if (!companyId) return
      if (showSpinner) setDataLoading(true)
      try {
        const base = `/main/company-admin/companies/${companyId}`
        const [nextStaff, nextAccess, nextAdmin] = await Promise.all([
          overviewApi<CompanyStaff[]>(`${base}/staff`),
          overviewApi<CompanyRequest[]>(`${base}/access-requests`),
          overviewApi<CompanyRequest[]>(`${base}/admin-access-requests`),
        ])
        setStaff(nextStaff)
        setAccessRequests(nextAccess)
        setAdminRequests(nextAdmin)
        setError(null)
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "Could not load company details")
      } finally {
        setDataLoading(false)
      }
    },
    [companyId],
  )

  useEffect(() => {
    if (!isAuthenticated || !isSuperAdmin) return
    void loadManagement()
  }, [isAuthenticated, isSuperAdmin, loadManagement])

  const run = useCallback(
    async (key: string, action: () => Promise<void>, success: string) => {
      if (busy) return
      setBusy(key)
      setError(null)
      try {
        await action()
        await loadManagement(false)
        toast({ title: "Success", description: success })
      } catch (actionError) {
        setError(actionError instanceof Error ? actionError.message : "The action could not be completed")
      } finally {
        setBusy(null)
      }
    },
    [busy, loadManagement, toast],
  )

  const changeCompanyStatus = (status: "ACTIVE" | "SUSPENDED") =>
    void run(
      `company:${status}`,
      async () => {
        await overviewApi(`/main/super-admin/companies/${companyId}/status`, {
          method: "PUT",
          body: JSON.stringify({ status }),
        })
        refetchCompany()
      },
      status === "ACTIVE" ? "Company activated" : "Company suspended",
    )

  const saveSettings = async () => {
    if (!company) return
    if (!settingsForm.companyName.trim()) {
      setError("Company name is required.")
      return
    }
    setBusy("settings:save")
    setError(null)
    try {
      await overviewApi(`/main/super-admin/companies/${company.id}`, {
        method: "PUT",
        body: JSON.stringify({
          companyName: settingsForm.companyName.trim(),
          email: settingsForm.email.trim() || undefined,
          phone: settingsForm.phone.trim() || undefined,
          address: settingsForm.address.trim() || undefined,
          city: settingsForm.city.trim() || undefined,
          status: company.status || "ACTIVE",
        }),
      })
      refetchCompany()
      toast({ title: "Company updated", description: "Company details were saved." })
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save company details")
    } finally {
      setBusy(null)
    }
  }

  const approveRequest = (kind: "access" | "admin", id: number) =>
    void run(
      `${kind}:approve:${id}`,
      async () => {
        const path =
          kind === "access"
            ? `/main/company-admin/companies/${companyId}/access-requests/${id}/approve`
            : `/main/company-admin/companies/${companyId}/admin-access-requests/${id}/approve`
        await overviewApi(path, { method: "POST" })
      },
      kind === "access" ? "Company user request approved" : "Company administrator request approved",
    )

  const rejectRequest = (kind: "access" | "admin", id: number) =>
    void run(
      `${kind}:reject:${id}`,
      async () => {
        const path =
          kind === "access"
            ? `/main/company-admin/companies/${companyId}/access-requests/${id}/reject`
            : `/main/company-admin/companies/${companyId}/admin-access-requests/${id}/reject`
        await overviewApi(path, { method: "POST" })
      },
      kind === "access" ? "Company user request rejected" : "Company administrator request rejected",
    )

  const submitVehicle = async () => {
    if (!company) return
    if (!vehicleForm.licensePlate.trim() || !vehicleForm.make.trim() || !vehicleForm.model.trim()) {
      setError("License plate, make and model are required.")
      return
    }
    setBusy("vehicle:create")
    setError(null)
    try {
      const cargoOnly = vehicleForm.serviceType === "CARGO"
      const created = await overviewApi<{ initialPassword?: string }>(`/main/vehicles`, {
        method: "POST",
        body: JSON.stringify({
          companyCode: company.companyCode,
          licensePlate: vehicleForm.licensePlate.trim().toUpperCase(),
          make: vehicleForm.make.trim(),
          model: vehicleForm.model.trim(),
          vehicleType: cargoOnly ? "TRUCK" : vehicleForm.vehicleType,
          serviceType: vehicleForm.serviceType,
          capacity: cargoOnly ? 0 : Number(vehicleForm.capacity) || 0,
          pubKey: randomDeviceKey(),
          status: "AVAILABLE",
        }),
      })
      setAddVehicleOpen(false)
      setVehicleForm(emptyVehicle)
      await refetchCars()
      toast({
        title: "Vehicle added",
        description: created?.initialPassword
          ? `Initial device password: ${created.initialPassword}`
          : `${vehicleForm.licensePlate.trim().toUpperCase()} was added to the fleet.`,
      })
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Could not add the vehicle")
    } finally {
      setBusy(null)
    }
  }

  const metrics = useMemo(() => {
    const online = cars.filter((car) => car.isOnline).length
    const activeTrips = cars.filter((car) => car.currentTrip).length
    return {
      vehicles: cars.length,
      online,
      activeTrips,
      staff: staff.length,
      requests: accessRequests.length + adminRequests.length,
      packages: packageActivity.inProgressPackages,
    }
  }, [cars, staff.length, accessRequests.length, adminRequests.length, packageActivity.inProgressPackages])

  if (authLoading || (isSuperAdmin && companyLoading && !company)) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-background">
        <div className="mx-auto w-full max-w-5xl space-y-4 p-4">
          <Skeleton className="h-16 w-full rounded-lg" />
          <Skeleton className="h-24 w-full rounded-lg" />
          <Skeleton className="h-64 w-full rounded-lg" />
        </div>
      </div>
    )
  }

  if (!isAuthenticated) return null

  if (!isSuperAdmin) {
    return (
      <main className="min-h-screen bg-background p-6">
        <div className="mx-auto max-w-2xl">
          <Alert variant="destructive">
            <AlertTitle>Access denied</AlertTitle>
            <AlertDescription>Only super administrators can view company overviews.</AlertDescription>
          </Alert>
          <Button className="mt-4" variant="outline" onClick={() => router.push("/")}>
            Go to dashboard
          </Button>
        </div>
      </main>
    )
  }

  if (companyError || !company) {
    return (
      <main className="min-h-screen bg-background p-6">
        <div className="mx-auto max-w-2xl">
          <Alert variant="destructive">
            <AlertTitle>Could not open company</AlertTitle>
            <AlertDescription>{companyError || "Company not found."}</AlertDescription>
          </Alert>
          <Button className="mt-4" variant="outline" onClick={() => router.push("/")}>
            Back to companies
          </Button>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-background">
      <AppHeader showViewSwitcher={false} backHref="/" />
      <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold">{company.companyName}</h1>
              <Badge variant={statusVariant(company.status)}>{company.status || "UNKNOWN"}</Badge>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">Code: {company.companyCode}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {[company.email, company.phone, company.address, company.city].filter(Boolean).join(" · ") || "No contact details"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => router.push(`/company/${company.id}/fleet`)}>
              Fleet dashboard <ChevronRight />
            </Button>
          </div>
        </div>

        {error && (
          <Alert variant="destructive">
            <AlertTitle>Could not complete the request</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Metric icon={CarFront} label="Vehicles" value={metrics.vehicles} hint={`${metrics.online} online`} />
          <Metric icon={Activity} label="Active trips" value={metrics.activeTrips} hint="Currently moving" />
          <Metric icon={Users} label="Company users" value={metrics.staff} hint={`${metrics.requests} pending request${metrics.requests === 1 ? "" : "s"}`} />
          <Metric icon={Package} label="Packages in progress" value={metrics.packages} hint="Last 30 days" />
        </div>

        <Tabs defaultValue="vehicles" className="space-y-4">
          <TabsList className="w-full flex-wrap h-auto sm:w-auto">
            <TabsTrigger value="vehicles">
              <CarFront /> Vehicles ({cars.length})
            </TabsTrigger>
            <TabsTrigger value="users">
              <Users /> Users ({staff.length})
            </TabsTrigger>
            <TabsTrigger value="settings">
              <Settings /> Settings
            </TabsTrigger>
          </TabsList>

          <TabsContent value="vehicles" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">
                Current fleet for {company.companyName}. Open a vehicle to manage its trips and packages.
              </p>
              <Button size="sm" onClick={() => setAddVehicleOpen(true)}>
                <Plus /> Add vehicle
              </Button>
            </div>

            {carsError ? (
              <Alert variant="destructive">
                <AlertTitle>Could not load vehicles</AlertTitle>
                <AlertDescription>{carsError}</AlertDescription>
              </Alert>
            ) : carsLoading && cars.length === 0 ? (
              <div className="space-y-3">
                {[0, 1, 2].map((index) => (
                  <Skeleton key={index} className="h-24 w-full rounded-xl" />
                ))}
              </div>
            ) : cars.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center text-sm text-muted-foreground">
                  No vehicles yet. Add the first vehicle to this company.
                </CardContent>
              </Card>
            ) : (
              cars.map((car) => (
                <Card key={car.id}>
                  <CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-3">
                      <div className="rounded-lg bg-primary/10 p-2 text-primary">
                        <CarFront className="h-5 w-5" />
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-medium">{car.plateNumber}</p>
                          <Badge variant="outline">{serviceLabel(car.serviceType)}</Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {car.model || "Vehicle"}
                          {car.capacity ? ` · ${car.capacity} ${car.serviceType === "CARGO" ? "kg" : "seats"}` : ""}
                        </p>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {car.currentTrip
                            ? `${car.currentTrip.originName || "Origin"} → ${car.currentTrip.destinationName}`
                            : "No active trip"}
                          {car.currentDriver ? ` · Driver: ${car.currentDriver.name}` : ""}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 sm:justify-end">
                      <Badge variant={car.isOnline ? "default" : "secondary"}>
                        {car.isOnline ? "Online" : "Offline"}
                      </Badge>
                      <Button size="sm" variant="outline" onClick={() => router.push(`/car/${car.id}`)}>
                        Manage <ChevronRight />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </TabsContent>

          <TabsContent value="users" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">
                People with access to this company and their assigned vehicles.
              </p>
              <Button size="sm" variant="outline" onClick={() => router.push(`/admin?companyId=${company.id}`)}>
                <Users /> Manage users
              </Button>
            </div>

            {(dataLoading || metrics.requests > 0) && (
              <>
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base">Company user access requests</CardTitle>
                    <CardDescription>Approve or reject people who asked to join this company.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {dataLoading && accessRequests.length === 0 ? (
                      <Skeleton className="h-20 w-full rounded-lg" />
                    ) : accessRequests.length === 0 ? (
                      <p className="py-4 text-center text-sm text-muted-foreground">No pending user requests.</p>
                    ) : (
                      accessRequests.map((request) => (
                        <div
                          key={request.id}
                          className="flex flex-col gap-3 rounded-lg border border-border p-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-medium">{displayName(request, request.nexxauthUserId)}</p>
                              {request.role ? <Badge variant="outline">{request.role}</Badge> : null}
                            </div>
                            <p className="text-sm text-muted-foreground">
                              {[request.email, request.phone].filter(Boolean).join(" · ")}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <Button
                              size="sm"
                              disabled={busy !== null}
                              onClick={() => approveRequest("access", request.id)}
                            >
                              {busy === `access:approve:${request.id}` ? <Loader2 className="animate-spin" /> : <Check />}
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy !== null}
                              onClick={() => rejectRequest("access", request.id)}
                            >
                              {busy === `access:reject:${request.id}` ? <Loader2 className="animate-spin" /> : <X />}
                              Reject
                            </Button>
                          </div>
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base">Company administrator requests</CardTitle>
                    <CardDescription>Approve or reject requests for administrator access.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {dataLoading && adminRequests.length === 0 ? (
                      <Skeleton className="h-20 w-full rounded-lg" />
                    ) : adminRequests.length === 0 ? (
                      <p className="py-4 text-center text-sm text-muted-foreground">
                        No pending administrator requests.
                      </p>
                    ) : (
                      adminRequests.map((request) => (
                        <div
                          key={request.id}
                          className="flex flex-col gap-3 rounded-lg border border-border p-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-medium">{displayName(request, request.nexxauthUserId)}</p>
                              <Badge variant="outline">ADMIN</Badge>
                            </div>
                            <p className="text-sm text-muted-foreground">
                              {[request.email, request.phone].filter(Boolean).join(" · ")}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <Button
                              size="sm"
                              disabled={busy !== null}
                              onClick={() => approveRequest("admin", request.id)}
                            >
                              {busy === `admin:approve:${request.id}` ? <Loader2 className="animate-spin" /> : <Check />}
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy !== null}
                              onClick={() => rejectRequest("admin", request.id)}
                            >
                              {busy === `admin:reject:${request.id}` ? <Loader2 className="animate-spin" /> : <X />}
                              Reject
                            </Button>
                          </div>
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>
              </>
            )}

            {dataLoading && staff.length === 0 ? (
              <Skeleton className="h-24 w-full rounded-xl" />
            ) : staff.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center text-sm text-muted-foreground">
                  No company users yet.
                </CardContent>
              </Card>
            ) : (
              staff.map((member) => (
                <Card key={member.id}>
                  <CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                        {initials(member, member.id)}
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-medium">{displayName(member, member.id)}</p>
                          {member.role ? <Badge variant="outline">{member.role}</Badge> : null}
                          <Badge variant={statusVariant(member.status)}>{member.status || "ACTIVE"}</Badge>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                          {member.email ? (
                            <span className="inline-flex items-center gap-1">
                              <Mail className="h-3.5 w-3.5" /> {member.email}
                            </span>
                          ) : null}
                          {member.phone ? (
                            <span className="inline-flex items-center gap-1">
                              <Phone className="h-3.5 w-3.5" /> {member.phone}
                            </span>
                          ) : null}
                        </div>
                        {member.vehicle?.licensePlate ? (
                          <p className="mt-1 inline-flex items-center gap-1 text-sm text-muted-foreground">
                            <CarFront className="h-3.5 w-3.5" /> Vehicle {member.vehicle.licensePlate}
                          </p>
                        ) : null}
                      </div>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => router.push(`/admin?companyId=${company.id}`)}>
                      Manage <ChevronRight />
                    </Button>
                  </CardContent>
                </Card>
              ))
            )}
          </TabsContent>

          <TabsContent value="settings" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Company details</CardTitle>
                <CardDescription>Update the company name and contact information.</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="settingsCompanyName">Company name</Label>
                  <Input
                    id="settingsCompanyName"
                    value={settingsForm.companyName}
                    onChange={(event) =>
                      setSettingsForm((form) => ({ ...form, companyName: event.target.value }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="settingsCompanyEmail">Email</Label>
                  <Input
                    id="settingsCompanyEmail"
                    type="email"
                    value={settingsForm.email}
                    onChange={(event) =>
                      setSettingsForm((form) => ({ ...form, email: event.target.value }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="settingsCompanyPhone">Phone</Label>
                  <Input
                    id="settingsCompanyPhone"
                    value={settingsForm.phone}
                    onChange={(event) =>
                      setSettingsForm((form) => ({ ...form, phone: event.target.value }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="settingsCompanyCity">City</Label>
                  <Input
                    id="settingsCompanyCity"
                    value={settingsForm.city}
                    onChange={(event) =>
                      setSettingsForm((form) => ({ ...form, city: event.target.value }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="settingsCompanyCode">Company code</Label>
                  <Input id="settingsCompanyCode" value={company.companyCode} disabled />
                  <p className="text-xs text-muted-foreground">The company code cannot be changed.</p>
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="settingsCompanyAddress">Address</Label>
                  <Input
                    id="settingsCompanyAddress"
                    value={settingsForm.address}
                    onChange={(event) =>
                      setSettingsForm((form) => ({ ...form, address: event.target.value }))
                    }
                  />
                </div>
                <div className="flex justify-end sm:col-span-2">
                  <Button onClick={() => void saveSettings()} disabled={busy !== null}>
                    {busy === "settings:save" ? <Loader2 className="animate-spin" /> : <Check />}
                    Save changes
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Company status</CardTitle>
                <CardDescription>
                  Suspending a company blocks its users and fleet operations without deleting any data.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-sm text-muted-foreground">Current status</span>
                  <Badge variant={statusVariant(company.status)}>{company.status || "UNKNOWN"}</Badge>
                </div>
                {company.status === "SUSPENDED" || company.status === "INACTIVE" ? (
                  <Button disabled={busy !== null} onClick={() => changeCompanyStatus("ACTIVE")}>
                    {busy === "company:ACTIVE" ? <Loader2 className="animate-spin" /> : <Check />}
                    Activate company
                  </Button>
                ) : (
                  <Button variant="outline" disabled={busy !== null} onClick={() => changeCompanyStatus("SUSPENDED")}>
                    {busy === "company:SUSPENDED" ? <Loader2 className="animate-spin" /> : <X />}
                    Suspend company
                  </Button>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      <Dialog open={addVehicleOpen} onOpenChange={setAddVehicleOpen}>
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>Add vehicle</DialogTitle>
            <DialogDescription>
              Register a new vehicle for {company.companyName}. A device key is generated automatically.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="vehiclePlate">License plate</Label>
              <Input
                id="vehiclePlate"
                value={vehicleForm.licensePlate}
                onChange={(event) => setVehicleForm((form) => ({ ...form, licensePlate: event.target.value }))}
                placeholder="RAD 123 A"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="vehicleMake">Make</Label>
              <Input
                id="vehicleMake"
                value={vehicleForm.make}
                onChange={(event) => setVehicleForm((form) => ({ ...form, make: event.target.value }))}
                placeholder="Toyota"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="vehicleModel">Model</Label>
              <Input
                id="vehicleModel"
                value={vehicleForm.model}
                onChange={(event) => setVehicleForm((form) => ({ ...form, model: event.target.value }))}
                placeholder="Coaster"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="vehicleServiceType">Service</Label>
              <select
                id="vehicleServiceType"
                className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                value={vehicleForm.serviceType}
                onChange={(event) =>
                  setVehicleForm((form) => ({ ...form, serviceType: event.target.value }))
                }
              >
                {SERVICE_TYPES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="vehicleType">Vehicle type</Label>
              <select
                id="vehicleType"
                className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                value={vehicleForm.serviceType === "CARGO" ? "TRUCK" : vehicleForm.vehicleType}
                disabled={vehicleForm.serviceType === "CARGO"}
                onChange={(event) => setVehicleForm((form) => ({ ...form, vehicleType: event.target.value }))}
              >
                {VEHICLE_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="vehicleCapacity">
                {vehicleForm.serviceType === "CARGO" ? "Capacity (kg)" : "Passenger seats"}
              </Label>
              <Input
                id="vehicleCapacity"
                type="number"
                min={0}
                value={vehicleForm.capacity}
                onChange={(event) => setVehicleForm((form) => ({ ...form, capacity: event.target.value }))}
                disabled={vehicleForm.serviceType === "CARGO"}
              />
              <p className="text-xs text-muted-foreground">
                {vehicleForm.serviceType === "CARGO"
                  ? "Cargo-only vehicles are not bookable for passengers."
                  : "Seats available for ticket sales."}
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddVehicleOpen(false)} disabled={busy !== null}>
              Cancel
            </Button>
            <Button onClick={() => void submitVehicle()} disabled={busy !== null}>
              {busy === "vehicle:create" ? <Loader2 className="animate-spin" /> : <Plus />}
              Add vehicle
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  )
}
