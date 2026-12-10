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
  Package,
  Plus,
  Settings,
  Users,
  X,
} from "lucide-react"
import AppHeader from "@/components/app-header"
import { UserManagementPanel } from "@/components/user-management"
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
import type { AdminRequest, CompanyRequest, CompanyStaff } from "@/lib/user-management"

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
    <Card className="gap-0 py-0">
      <CardContent className="flex items-start justify-between gap-2 px-4 py-3">
        <div className="min-w-0">
          <p className="truncate text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
          <p className="mt-0.5 text-xl font-semibold sm:text-2xl">{value}</p>
          {hint ? <p className="mt-0.5 truncate text-xs text-muted-foreground">{hint}</p> : null}
        </div>
        <div className="rounded-xl bg-primary/10 p-2 text-primary">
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
  const { user, isAuthenticated, isLoading: authLoading, isSuperAdmin } = useAuth()
  const companyId = Number(params.id)

  // The same page serves super admins and the company's own administrators.
  const isCompanyAdmin = user?.companyUserRole?.toUpperCase() === "ADMIN"
  const canViewCompany = isSuperAdmin || (isCompanyAdmin && user?.companyId === companyId)

  useEffect(() => {
    if (isSuperAdmin && Number.isFinite(companyId) && companyId > 0) setSelectedCompanyId(companyId)
  }, [isSuperAdmin, companyId])

  const { company: loadedCompany, loading: companyLoading, error: companyError, refetch: refetchCompany } = useSuperAdminCompany(
    companyId,
    isSuperAdmin && isAuthenticated,
  )
  // Company admins read their company from the session instead of the global list.
  // Memoised so effects that depend on `company` do not loop.
  const company = useMemo(
    () =>
      loadedCompany ??
      (isSuperAdmin || !canViewCompany
        ? null
        : {
            id: companyId,
            companyName: user?.companyName ?? "Your company",
            companyCode: "",
            status: "ACTIVE",
          }),
    [loadedCompany, isSuperAdmin, canViewCompany, companyId, user?.companyName],
  )
  const { cars, isLoading: carsLoading, error: carsError, refetch: refetchCars } = useCompanyCars({
    companyId: canViewCompany ? companyId : null,
  })

  const [staff, setStaff] = useState<CompanyStaff[]>([])
  const [accessRequests, setAccessRequests] = useState<CompanyRequest[]>([])
  const [adminRequests, setAdminRequests] = useState<AdminRequest[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState("vehicles")

  // /company/1?tab=users opens the users tab directly.
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("tab")
    if (requested) setTab(requested)
  }, [])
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
    companyId: canViewCompany ? companyId : null,
    startDate,
    endDate,
    statuses: [...ALL_PACKAGE_STATUSES],
    enabled: canViewCompany && !!companyId,
  })

  const loadManagement = useCallback(
    async () => {
      if (!companyId) return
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
      }
    },
    [companyId],
  )

  useEffect(() => {
    if (!isAuthenticated || !canViewCompany) return
    void loadManagement()
  }, [isAuthenticated, canViewCompany, loadManagement])

  const run = useCallback(
    async (key: string, action: () => Promise<void>, success: string) => {
      if (busy) return
      setBusy(key)
      setError(null)
      try {
        await action()
        await loadManagement()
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
          <Skeleton className="h-16 w-full rounded-2xl" />
          <Skeleton className="h-24 w-full rounded-2xl" />
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
      </div>
    )
  }

  if (!isAuthenticated) return null

  if (!canViewCompany) {
    return (
      <main className="min-h-screen bg-background p-6">
        <div className="mx-auto max-w-2xl">
          <Alert variant="destructive" className="rounded-2xl">
            <AlertTitle>Access denied</AlertTitle>
            <AlertDescription>You can only open your own company.</AlertDescription>
          </Alert>
          <Button className="mt-4 rounded-full" variant="outline" onClick={() => router.push("/")}>
            Go to dashboard
          </Button>
        </div>
      </main>
    )
  }

  if (isSuperAdmin && (companyError || !company)) {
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
      <div className="mx-auto max-w-5xl space-y-5 p-4 pb-16 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold">{company.companyName}</h1>
              {company.status ? (
                <Badge variant={statusVariant(company.status)}>{company.status}</Badge>
              ) : null}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {[
                company.companyCode ? `Code ${company.companyCode}` : null,
                company.email,
                company.phone,
                company.city,
              ]
                .filter(Boolean)
                .join(" · ") || "Company workspace"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" className="rounded-full" onClick={() => setTab("users")}>
              <Users /> Users
            </Button>
            <Button
              className="rounded-full"
              onClick={() => router.push(isSuperAdmin ? `/company/${company.id}/fleet` : "/")}
            >
              Live fleet <ChevronRight />
            </Button>
          </div>
        </div>

        {error && (
          <Alert variant="destructive">
            <AlertTitle>Could not complete the request</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Metric icon={CarFront} label="Vehicles" value={metrics.vehicles} hint={`${metrics.online} online`} />
          <Metric icon={Activity} label="Trips" value={metrics.activeTrips} hint="Moving now" />
          <Metric icon={Users} label="Users" value={metrics.staff} hint={`${metrics.requests} pending`} />
          <Metric icon={Package} label="Packages" value={metrics.packages} hint="30 days" />
        </div>

        <Tabs value={tab} onValueChange={setTab} className="space-y-4">
          <TabsList className="h-auto w-full flex-wrap justify-start p-1 sm:w-auto">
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
                {cars.length} vehicle{cars.length === 1 ? "" : "s"} in this fleet.
              </p>
              <Button size="sm" className="rounded-full" onClick={() => setAddVehicleOpen(true)}>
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
                      <Button size="sm" variant="outline" className="rounded-full" onClick={() => router.push(`/car/${car.id}`)}>
                        Manage <ChevronRight />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </TabsContent>

          <TabsContent value="users" className="mt-2">
            <UserManagementPanel
              companyId={companyId}
              staff={staff}
              accessRequests={accessRequests}
              adminRequests={adminRequests}
              loading={false}
              busy={busy}
              isSuperAdmin={isSuperAdmin}
              viewerRole={isSuperAdmin ? null : user?.companyUserRole}
              currentUserId={user?.userId}
              performAction={run}
            />
          </TabsContent>

          <TabsContent value="settings" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Company details</CardTitle>
                <CardDescription>
                  {isSuperAdmin
                    ? "Update the company name and contact information."
                    : "Contact details for your company."}
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="settingsCompanyName">Company name</Label>
                  <Input
                    id="settingsCompanyName"
                    disabled={!isSuperAdmin}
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
                    disabled={!isSuperAdmin}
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
                    disabled={!isSuperAdmin}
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
                    disabled={!isSuperAdmin}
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
                    disabled={!isSuperAdmin}
                    value={settingsForm.address}
                    onChange={(event) =>
                      setSettingsForm((form) => ({ ...form, address: event.target.value }))
                    }
                  />
                </div>
                <div className="flex items-center justify-end gap-3 sm:col-span-2">
                  {isSuperAdmin ? (
                    <Button className="rounded-full" onClick={() => void saveSettings()} disabled={busy !== null}>
                      {busy === "settings:save" ? <Loader2 className="animate-spin" /> : <Check />}
                      Save changes
                    </Button>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      Contact a super admin to change company details.
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>

            {isSuperAdmin && (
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
            )}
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
