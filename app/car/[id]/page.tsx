"use client"

import { useEffect, useMemo, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import {
  Activity,
  ArrowLeft,
  CarFront,
  Check,
  ChevronDown,
  ChevronUp,
  CircleSlash,
  Clock,
  History,
  Loader2,
  MapPin,
  Package,
  Route,
  Search,
  Settings,
  Ticket,
  UserRound,
  Wrench,
  X,
} from "lucide-react"
import AppHeader from "@/components/app-header"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { SkeletonBookingSummary } from "@/components/ui/skeleton-card"
import { Switch } from "@/components/ui/switch"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useAuth } from "@/context/auth-context"
import { useCompanyCars } from "@/hooks/use-company-cars"
import { useCompanyDrivers, type CompanyDriver } from "@/hooks/use-company-drivers"
import { useToast } from "@/hooks/use-toast"
import { useTripSnapshot } from "@/hooks/use-trip-snapshot"
import { useTripSubscription, type TripSubscriptionData } from "@/hooks/use-trip-subscription"
import { useTripsByCar } from "@/hooks/use-trips-by-car"
import {
  useVehicleDetail,
  type VehicleDetailUpdate,
  type VehicleSettings,
  type VehicleStatus,
  type VehicleType,
} from "@/hooks/use-vehicle-detail"
import { ALL_PACKAGE_STATUSES, useCompanyPackages, type CompanyPackage, type PackageCarrierLeg } from "@/hooks/use-company-packages"
import { setSelectedCompanyId } from "@/lib/super-admin-company"

const VEHICLE_TYPES: VehicleType[] = ["SEDAN", "SUV", "TRUCK", "VAN", "MOTORCYCLE", "BUS", "MINIBUS"]
const SERVICE_TYPES = ["PASSENGER", "CARGO", "PASSENGER_CARGO"] as const
const ACTIVE_PACKAGE_STATUSES = new Set<string>([
  "CREATED",
  "ACCEPTED",
  "PICKED_UP",
  "IN_TRANSIT",
  "PENDING_CONFIRMATION",
  "ORIGIN_OFFICE",
  "ASSIGNED_DRIVER",
  "DESTINATION_OFFICE",
  "READY_FOR_COLLECTION",
])

const EMPTY_DEVICE_SETTINGS: VehicleSettings = {
  logout: false,
  devmode: false,
  deactivate: false,
  appmode: false,
  simulate: false,
}

function humanize(value?: string | null): string {
  if (!value) return "—"
  return value
    .split("_")
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(" ")
}

function localDateString(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

function initials(first?: string, last?: string): string {
  const value = `${first?.[0] ?? ""}${last?.[0] ?? ""}`.trim()
  return value.toUpperCase() || "DR"
}

function driverDisplayName(driver?: {
  firstName?: string
  lastName?: string
  name?: string
  email?: string
  phone?: string
} | null): string {
  if (!driver) return "Unassigned"
  const name = [driver.firstName, driver.lastName].filter(Boolean).join(" ").trim()
  return name || driver.name || driver.email || driver.phone || "Unassigned"
}

function splitDisplayModel(model?: string): { make: string; model: string } {
  const parts = (model ?? "").trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return { make: "", model: "" }
  if (parts.length === 1) return { make: parts[0], model: parts[0] }
  return { make: parts[0], model: parts.slice(1).join(" ") }
}

function statusVariant(status?: string | null): "default" | "secondary" | "destructive" | "outline" {
  const normalized = (status ?? "").toUpperCase()
  if (["ACTIVE", "AVAILABLE", "OCCUPIED", "ONLINE"].includes(normalized)) return "default"
  if (normalized === "MAINTENANCE") return "secondary"
  if (["OUT_OF_SERVICE", "SUSPENDED", "CANCELLED"].includes(normalized)) return "destructive"
  return "outline"
}

function metricNumber(value?: number | null): string {
  if (value == null || Number.isNaN(value)) return "—"
  return new Intl.NumberFormat().format(Math.round(value))
}

export default function CarManagementPage() {
  const router = useRouter()
  const params = useParams()
  const carId = params?.id as string
  const { user, isLoading: authLoading } = useAuth()
  const { toast } = useToast()

  const activeCompanyId = user?.isSuperAdmin
    ? (typeof window !== "undefined" ? (window.localStorage.getItem("cavgo:selectedCompanyId") || undefined) : undefined)
    : (user?.companyId ?? undefined)

  const {
    vehicle,
    settings,
    loading: vehicleLoading,
    error: vehicleError,
    refetch: refetchVehicle,
    updateVehicle,
    updateStatus,
    saveSettings,
    assignDriver,
    unassignDriver,
  } = useVehicleDetail(carId, !!carId)

  useEffect(() => {
    if (user?.isSuperAdmin && vehicle?.companyId) {
      setSelectedCompanyId(vehicle.companyId)
    }
  }, [user?.isSuperAdmin, vehicle?.companyId])

  const companyIdForCars = activeCompanyId ?? vehicle?.companyId
  const { cars, isLoading: carsLoading, refetch: refetchCars } = useCompanyCars({
    companyId: companyIdForCars,
    limit: 50,
    offset: 0,
  })
  const { drivers, isLoading: driversLoading, error: driversError, refetch: refetchDrivers } =
    useCompanyDrivers(companyIdForCars)

  const selectedCar = useMemo(() => cars.find((car) => car.id === carId), [cars, carId])
  const serviceType = vehicle?.serviceType ?? selectedCar?.serviceType ?? "PASSENGER_CARGO"
  const showBookingMetrics = serviceType !== "CARGO"
  const showPackageMetrics = serviceType !== "PASSENGER"
  const displayModel = [vehicle?.make, vehicle?.model].filter(Boolean).join(" ") || selectedCar?.model || "Vehicle"
  const plateNumber = vehicle?.licensePlate || selectedCar?.plateNumber || "Vehicle"
  const online = vehicle?.isOnline ?? selectedCar?.isOnline ?? false

  const [tab, setTab] = useState("overview")
  const [expandedTripId, setExpandedTripId] = useState<string | null>(null)
  const [bookingTripId, setBookingTripId] = useState<string | null>(null)
  const [bookingDialogOpen, setBookingDialogOpen] = useState(false)
  const [liveTripOverrides, setLiveTripOverrides] = useState<Record<string, TripSubscriptionData>>({})

  const isInactiveStatus = (status?: string | null) => {
    if (!status) return false
    const normalized = status.toLowerCase()
    return normalized.includes("completed") || normalized.includes("cancelled")
  }
  const isLiveStatus = (status?: string | null) => {
    if (!status) return false
    const normalized = status.toLowerCase()
    return normalized.includes("active") || normalized.includes("ongoing")
  }

  const packageStartDate = useMemo(() => {
    const date = new Date()
    date.setDate(date.getDate() - 30)
    return localDateString(date)
  }, [])
  const packageEndDate = useMemo(() => localDateString(new Date()), [])

  const { trips, isLoading: tripsLoading, error: tripsError } = useTripsByCar({
    carId,
    enabled: !!carId && !!companyIdForCars,
  })

  const { data: packageActivity, loading: packagesLoading, error: packagesError } = useCompanyPackages({
    companyId: companyIdForCars,
    startDate: packageStartDate,
    endDate: packageEndDate,
    statuses: [...ALL_PACKAGE_STATUSES],
    enabled: !carsLoading && !!selectedCar && showPackageMetrics && !!companyIdForCars,
  })

  const mergedTrips = useMemo(() => {
    if (!trips || trips.length === 0) return []
    return trips.map((trip) => {
      const live = liveTripOverrides[trip.id]
      if (!live) return trip
      return {
        ...trip,
        status: live.status,
        totalDistance: live.totalDistance,
        updatedAt: live.updatedAt,
        createdAt: live.createdAt,
        origin: live.origin,
        destinations: live.destinations,
      }
    })
  }, [trips, liveTripOverrides])

  const activeTrip = useMemo(
    () => mergedTrips.find((trip) => isLiveStatus(trip.status)) ?? null,
    [mergedTrips],
  )

  const expandedTrip = useMemo(
    () => mergedTrips.find((trip) => trip.id === expandedTripId),
    [mergedTrips, expandedTripId],
  )
  const subscriptionTrip = expandedTrip ?? activeTrip
  const subscriptionActive = subscriptionTrip ? !isInactiveStatus(subscriptionTrip.status) : false

  useTripSubscription({
    tripId: subscriptionTrip?.id,
    enabled: !!subscriptionTrip && subscriptionActive,
    onUpdate: (data) => {
      setLiveTripOverrides((previous) => ({ ...previous, [data.id]: data }))
    },
  })

  const snapshotTripId = bookingTripId ?? activeTrip?.id ?? null
  const snapshotTrip = useMemo(
    () => mergedTrips.find((trip) => trip.id === snapshotTripId) ?? activeTrip,
    [mergedTrips, snapshotTripId, activeTrip],
  )
  const snapshotTripActive = snapshotTrip ? !isInactiveStatus(snapshotTrip.status) : false

  const { snapshot, isLoading: snapshotLoading, error: snapshotError } = useTripSnapshot({
    tripId: snapshotTripActive ? snapshotTripId : null,
    enabled: !!companyIdForCars && !!snapshotTripId && snapshotTripActive,
  })

  const tripIdsForCar = useMemo(() => new Set(mergedTrips.map((trip) => String(trip.id))), [mergedTrips])

  const latestPackageLeg = (legs: PackageCarrierLeg[]): PackageCarrierLeg | null =>
    legs.reduce<PackageCarrierLeg | null>(
      (latest, leg) => (!latest || leg.linkedAt >= latest.linkedAt ? leg : latest),
      null,
    )

  const packageForCar = (pkg: CompanyPackage) => {
    if (tripIdsForCar.has(String(pkg.tripId || ""))) return true
    return pkg.carrierLegs.some((leg) => {
      if (leg.vehicleId && String(leg.vehicleId) === String(carId)) return true
      if (leg.tripId && tripIdsForCar.has(String(leg.tripId))) return true
      return false
    })
  }

  const packageForTrip = (pkg: CompanyPackage, tripId: string) => {
    if (String(pkg.tripId || "") === String(tripId)) return true
    return pkg.carrierLegs.some((leg) => String(leg.tripId || "") === String(tripId))
  }

  const carPackages = useMemo(() => {
    if (!carId) return []
    return (packageActivity.packages || []).filter((pkg) => packageForCar(pkg))
  }, [packageActivity, carId, tripIdsForCar])

  const packagesByTripId = useMemo(() => {
    const map = new Map<string, CompanyPackage[]>()
    for (const trip of mergedTrips) {
      map.set(trip.id, carPackages.filter((pkg) => packageForTrip(pkg, trip.id)))
    }
    return map
  }, [carPackages, mergedTrips])

  const carInProgressPackages = carPackages.filter((pkg) =>
    ACTIVE_PACKAGE_STATUSES.has(String(pkg.status).toUpperCase()),
  )
  const latestActivePackages = useMemo(
    () =>
      [...carInProgressPackages].sort(
        (a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt),
      ),
    [carInProgressPackages],
  )

  const packageStatusVariant = (status: string): "default" | "secondary" | "destructive" => {
    const normalized = String(status).toUpperCase()
    if (normalized === "CANCELLED") return "destructive"
    return ACTIVE_PACKAGE_STATUSES.has(normalized) ? "default" : "secondary"
  }

  const formatPackageTime = (ms: number) => {
    if (!Number.isFinite(ms) || ms <= 0) return "—"
    return new Date(ms).toLocaleString()
  }

  const formatDate = (isoDate: string) => {
    try {
      return new Date(isoDate).toLocaleString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    } catch {
      return isoDate
    }
  }

  const getStatusColor = (status: string) => {
    const normalized = status.toLowerCase()
    if (normalized.includes("active") || normalized.includes("ongoing")) return "default"
    if (normalized.includes("completed") || normalized.includes("done")) return "secondary"
    if (normalized.includes("cancelled")) return "destructive"
    return "outline"
  }

  const formatDistance = (meters: number) => {
    if (meters < 1000) return `${Math.round(meters)}m`
    return `${(meters / 1000).toFixed(1)}km`
  }

  const formatPassedTime = (isoDate: string | null | undefined) => {
    if (!isoDate) return null
    try {
      return new Date(isoDate).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    } catch {
      return null
    }
  }

  const isTripScheduled = (status: string) =>
    status.toLowerCase().includes("scheduled") || status.toLowerCase().includes("created")
  const isTripCancelled = (status: string) => status.toLowerCase().includes("cancelled")

  const getLocationName = (locationId: string, type: string, order: number) => {
    if (snapshotTrip) {
      if (type === "ORIGIN") {
        return snapshotTrip.origin.addres || "Origin"
      }
      const destination = snapshotTrip.destinations.find((entry) => entry.id === locationId)
      if (destination) return destination.addres || `Stop ${order}`
    }
    return type === "ORIGIN" ? "Origin" : `Stop ${order}`
  }

  const driver = vehicle?.driver ?? null
  const currentDriverId = driver?.id != null ? String(driver.id) : selectedCar?.currentDriver?.id
  const currentDriverName = driver
    ? driverDisplayName(driver)
    : selectedCar?.currentDriver?.name ?? "Unassigned"
  const currentDriverPhone = driver?.phone ?? driver?.phoneNumber ?? selectedCar?.currentDriver?.phoneNumber
  const currentDriverEmail = driver?.email

  const activeStopCount = activeTrip?.destinations.length ?? 0
  const passedStopCount = activeTrip?.destinations.filter((entry) => entry.isPassed).length ?? 0
  const nextStop = activeTrip?.destinations.find((entry) => !entry.isPassed)
  const finalStop = activeTrip?.destinations[activeTrip.destinations.length - 1]
  const tripProgress = activeStopCount > 0 ? Math.round((passedStopCount / activeStopCount) * 100) : 0
  const remainingMeters =
    activeTrip?.destinations
      .filter((entry) => !entry.isPassed)
      .reduce((sum, entry) => sum + (entry.remainingDistance ?? 0), 0) ?? 0

  const occupancyPercent =
    snapshot && snapshot.capacity.totalSeats > 0
      ? Math.round((snapshot.capacity.occupiedSeats / snapshot.capacity.totalSeats) * 100)
      : null

  const [driverDialogOpen, setDriverDialogOpen] = useState(false)
  const [driverSearch, setDriverSearch] = useState("")
  const [driverBusy, setDriverBusy] = useState<string | null>(null)
  const [driverError, setDriverError] = useState<string | null>(null)

  const filteredDrivers = drivers.filter((entry) => {
    const query = driverSearch.trim().toLowerCase()
    if (!query) return true
    return [entry.firstName, entry.lastName, entry.email, entry.phone, entry.vehicle?.licensePlate]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(query))
  })

  const openBooking = (tripId?: string) => {
    const target = tripId ?? activeTrip?.id
    if (!target) return
    setBookingTripId(target)
    setBookingDialogOpen(true)
  }

  const openTrip = (tripId?: string) => {
    if (tripId) setExpandedTripId(tripId)
    setTab("trips")
  }

  const handleAssignDriver = async (entry: CompanyDriver) => {
    setDriverBusy(entry.id)
    setDriverError(null)
    try {
      await assignDriver(entry.id, { swap: !!entry.vehicle })
      await Promise.all([refetchDrivers(), refetchCars(), refetchVehicle()])
      toast({
        title: "Driver assigned",
        description: `${driverDisplayName(entry)} is now assigned to ${plateNumber}.`,
      })
      setDriverDialogOpen(false)
    } catch (assignmentError) {
      setDriverError(
        assignmentError instanceof Error ? assignmentError.message : "Could not assign this driver",
      )
    } finally {
      setDriverBusy(null)
    }
  }

  const handleUnassignDriver = async () => {
    setDriverBusy("unassign")
    setDriverError(null)
    try {
      await unassignDriver()
      await Promise.all([refetchDrivers(), refetchCars(), refetchVehicle()])
      toast({ title: "Driver removed", description: `${plateNumber} has no assigned driver.` })
    } catch (assignmentError) {
      setDriverError(
        assignmentError instanceof Error ? assignmentError.message : "Could not remove this driver",
      )
    } finally {
      setDriverBusy(null)
    }
  }

  const [settingsForm, setSettingsForm] = useState<VehicleDetailUpdate>({
    make: "",
    model: "",
    licensePlate: "",
    capacity: 0,
    vehicleType: "BUS",
    serviceType: "PASSENGER_CARGO",
    status: "AVAILABLE",
  })
  const [settingsSaving, setSettingsSaving] = useState(false)
  const [settingsError, setSettingsError] = useState<string | null>(null)
  const [statusBusy, setStatusBusy] = useState<VehicleStatus | null>(null)
  const [deviceSettings, setDeviceSettings] = useState<VehicleSettings>(EMPTY_DEVICE_SETTINGS)
  const [deviceSaving, setDeviceSaving] = useState(false)
  const [deviceError, setDeviceError] = useState<string | null>(null)

  useEffect(() => {
    if (vehicle) {
      setSettingsForm({
        make: vehicle.make ?? "",
        model: vehicle.model ?? "",
        licensePlate: vehicle.licensePlate ?? "",
        capacity: vehicle.capacity ?? 0,
        vehicleType: vehicle.vehicleType ?? "BUS",
        serviceType: vehicle.serviceType ?? serviceType,
        status: vehicle.status ?? "AVAILABLE",
      })
      return
    }
    if (selectedCar) {
      const parsed = splitDisplayModel(selectedCar.model)
      setSettingsForm({
        make: parsed.make,
        model: parsed.model,
        licensePlate: selectedCar.plateNumber,
        capacity: selectedCar.capacity ?? 0,
        vehicleType: selectedCar.serviceType === "CARGO" ? "TRUCK" : "BUS",
        serviceType: selectedCar.serviceType ?? "PASSENGER_CARGO",
        status: selectedCar.currentTrip ? "OCCUPIED" : "AVAILABLE",
      })
    }
  }, [vehicle, selectedCar, serviceType])

  useEffect(() => {
    setDeviceSettings(settings ?? EMPTY_DEVICE_SETTINGS)
  }, [settings])

  const handleSaveSettings = async () => {
    if (!settingsForm.make.trim() || !settingsForm.model.trim() || !settingsForm.licensePlate.trim()) {
      setSettingsError("Make, model, and license plate are required.")
      return
    }
    if (settingsForm.serviceType !== "CARGO" && Number(settingsForm.capacity) < 1) {
      setSettingsError("Passenger-capable vehicles need at least one seat.")
      return
    }
    setSettingsSaving(true)
    setSettingsError(null)
    try {
      await updateVehicle({
        make: settingsForm.make.trim(),
        model: settingsForm.model.trim(),
        licensePlate: settingsForm.licensePlate.trim().toUpperCase(),
        capacity: settingsForm.serviceType === "CARGO" ? 0 : Math.max(0, Number(settingsForm.capacity) || 0),
        vehicleType: settingsForm.serviceType === "CARGO" ? "TRUCK" : settingsForm.vehicleType,
        serviceType: settingsForm.serviceType,
        status: vehicle?.status ?? settingsForm.status ?? "AVAILABLE",
      })
      await Promise.all([refetchCars(), refetchVehicle()])
      toast({ title: "Vehicle updated", description: `${settingsForm.licensePlate} was saved.` })
    } catch (saveError) {
      setSettingsError(saveError instanceof Error ? saveError.message : "Could not save vehicle settings")
    } finally {
      setSettingsSaving(false)
    }
  }

  const handleStatusChange = async (status: VehicleStatus) => {
    setStatusBusy(status)
    setSettingsError(null)
    try {
      await updateStatus(status)
      await Promise.all([refetchCars(), refetchVehicle()])
      toast({ title: `Vehicle marked ${humanize(status)}`, description: `${plateNumber} status was updated.` })
    } catch (statusError) {
      setSettingsError(statusError instanceof Error ? statusError.message : "Could not update vehicle status")
    } finally {
      setStatusBusy(null)
    }
  }

  const handleSaveDeviceSettings = async () => {
    setDeviceSaving(true)
    setDeviceError(null)
    try {
      await saveSettings(deviceSettings)
      toast({ title: "Device settings saved", description: `Settings for ${plateNumber} were updated.` })
    } catch (deviceSaveError) {
      setDeviceError(
        deviceSaveError instanceof Error ? deviceSaveError.message : "Could not save device settings",
      )
    } finally {
      setDeviceSaving(false)
    }
  }

  if (authLoading || carsLoading) {
    return (
      <div className="flex min-h-screen flex-col bg-background">
        <AppHeader showViewSwitcher={false} />
        <div className="mx-auto w-full max-w-7xl space-y-4 p-6">
          <Skeleton className="h-10 w-48" />
          <div className="space-y-4">
            {[...Array(3)].map((_, index) => (
              <Skeleton key={index} className="h-32 w-full" />
            ))}
          </div>
        </div>
      </div>
    )
  }

  if (!selectedCar && !vehicle) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4">
        <p className="text-lg text-muted-foreground">Car not found</p>
        <Button onClick={() => router.push("/")}>Back to Fleet</Button>
      </div>
    )
  }

  const currentStatus = vehicle?.status ?? (settingsForm.status as VehicleStatus | undefined) ?? "AVAILABLE"

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <AppHeader showViewSwitcher={false} />

      <div className="border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 p-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" onClick={() => router.push("/")}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-mono text-2xl font-bold">{plateNumber}</h1>
                <Badge variant="outline">{humanize(serviceType)}</Badge>
                <Badge variant={statusVariant(currentStatus)}>{humanize(currentStatus)}</Badge>
                <Badge variant={online ? "default" : "secondary"}>{online ? "Online" : "Offline"}</Badge>
              </div>
              <p className="text-sm text-muted-foreground">
                {displayModel} · {vehicle?.capacity ?? selectedCar?.capacity ?? 0}{" "}
                {serviceType === "CARGO" ? "kg capacity" : "seats"}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 md:justify-end">
            <div className="mr-2 hidden items-center gap-2 sm:flex">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                {initials(driver?.firstName, driver?.lastName)}
              </div>
              <div className="leading-tight">
                <p className="text-sm font-medium">{currentDriverName}</p>
                <p className="text-xs text-muted-foreground">{currentDriverPhone || "No phone number"}</p>
              </div>
            </div>
            <Button variant="outline" onClick={() => setDriverDialogOpen(true)}>
              <UserRound /> Change driver
            </Button>
            <Button onClick={() => setTab("settings")}>
              <Settings /> Vehicle settings
            </Button>
          </div>
        </div>
      </div>

      <div className="mx-auto w-full max-w-7xl flex-1 space-y-5 p-4 md:p-6">
        {vehicleError && (
          <Alert variant="destructive">
            <AlertTitle>Could not load the full vehicle record</AlertTitle>
            <AlertDescription>{vehicleError}</AlertDescription>
          </Alert>
        )}

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            icon={Route}
            label="Active trip"
            value={activeTrip ? humanize(activeTrip.status) : "Idle"}
            hint={
              activeTrip
                ? `${activeTrip.origin.addres || "Origin"} → ${
                    activeTrip.destinations[activeTrip.destinations.length - 1]?.addres || "Destination"
                  }`
                : "No trip in progress"
            }
          />
          <MetricCard
            icon={Ticket}
            label="Booking"
            value={showBookingMetrics ? (occupancyPercent == null ? "—" : `${occupancyPercent}%`) : "N/A"}
            hint={
              !showBookingMetrics
                ? "Cargo-only vehicle"
                : snapshot
                  ? `${snapshot.capacity.occupiedSeats} / ${snapshot.capacity.totalSeats} seats occupied`
                  : "No active booking"
            }
          />
          <MetricCard
            icon={Package}
            label="Packages in progress"
            value={showPackageMetrics ? carInProgressPackages.length : "N/A"}
            hint={showPackageMetrics ? `${carPackages.length} in the last 30 days` : "Passenger-only vehicle"}
          />
          <MetricCard
            icon={UserRound}
            label="Current driver"
            value={currentDriverName}
            hint={currentDriverPhone || "No driver assigned"}
          />
        </div>

        <Tabs value={tab} onValueChange={setTab} className="w-full">
          <TabsList className="h-auto w-full flex-wrap sm:w-auto">
            <TabsTrigger value="overview">
              <Activity /> Overview
            </TabsTrigger>
            <TabsTrigger value="trips">
              <History /> Trips ({mergedTrips.length})
            </TabsTrigger>
            {showPackageMetrics && (
              <TabsTrigger value="packages">
                <Package /> Packages
                {carPackages.length > 0 && (
                  <Badge variant="secondary" className="ml-1 h-5 px-1.5 text-[10px]">
                    {carPackages.length}
                  </Badge>
                )}
              </TabsTrigger>
            )}
            <TabsTrigger value="settings">
              <Settings /> Settings
            </TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="mt-5 space-y-4">
            <div className="grid gap-4 lg:grid-cols-2">
              <Card className="lg:col-span-2">
                <CardHeader className="flex flex-row items-start justify-between gap-3 pb-3">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Route className="h-4 w-4" /> Active trip
                    </CardTitle>
                    <CardDescription>
                      {activeTrip
                        ? "Live route progress for the trip this vehicle is operating right now."
                        : "This vehicle is not currently on a trip."}
                    </CardDescription>
                  </div>
                  {activeTrip && <Badge variant={getStatusColor(activeTrip.status)}>{humanize(activeTrip.status)}</Badge>}
                </CardHeader>
                <CardContent>
                  {activeTrip ? (
                    <div className="space-y-4">
                      <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
                        <p className="text-lg font-semibold">
                          {activeTrip.origin.addres || "Origin"} →{" "}
                          {activeTrip.destinations[activeTrip.destinations.length - 1]?.addres || "Destination"}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {(activeTrip.totalDistance / 1000).toFixed(1)} km total
                          {remainingMeters > 0 ? ` · ${formatDistance(remainingMeters)} remaining` : ""}
                        </p>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <span>
                            Stop {Math.min(passedStopCount + 1, activeStopCount)} of {activeStopCount}
                          </span>
                          <span>{tripProgress}% complete</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-border">
                          <div
                            className="h-full rounded-full bg-primary transition-all"
                            style={{ width: `${tripProgress}%` }}
                          />
                        </div>
                      </div>

                      <div className="grid gap-2 sm:grid-cols-2">
                        <div className="rounded-lg border border-border bg-muted/30 p-3">
                          <p className="text-xs uppercase text-muted-foreground">Next stop</p>
                          <p className="mt-1 font-medium">{nextStop?.addres || finalStop?.addres || "Destination"}</p>
                          <p className="text-xs text-muted-foreground">
                            {nextStop?.remainingDistance != null
                              ? `${formatDistance(nextStop.remainingDistance)} away`
                              : "Awaiting live position"}
                          </p>
                        </div>
                        <div className="rounded-lg border border-border bg-muted/30 p-3">
                          <p className="text-xs uppercase text-muted-foreground">Live data</p>
                          <p className="mt-1 flex items-center gap-2 font-medium">
                            <span className="relative flex h-2 w-2">
                              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                            </span>
                            Updating live
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {activeTrip.updatedAt ? `Updated ${formatDate(activeTrip.updatedAt)}` : "GPS position live"}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <Button variant="outline" onClick={() => openTrip(activeTrip.id)}>
                          <History /> View trip stops
                        </Button>
                        {showBookingMetrics && (
                          <Button onClick={() => openBooking(activeTrip.id)}>
                            <Ticket /> View booking ({occupancyPercent == null ? "—" : `${occupancyPercent}%`})
                          </Button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-border p-6">
                      <p className="text-sm text-muted-foreground">
                        No live trip. Scheduled or completed trips are available in the Trips tab.
                      </p>
                      <Button variant="outline" onClick={() => setTab("trips")}>
                        <History /> View trips
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Ticket className="h-4 w-4" /> Booking state
                  </CardTitle>
                  <CardDescription>Seat occupancy and payments for the active trip.</CardDescription>
                </CardHeader>
                <CardContent>
                  {!showBookingMetrics ? (
                    <p className="text-sm text-muted-foreground">This vehicle is configured for cargo only.</p>
                  ) : !activeTrip ? (
                    <p className="text-sm text-muted-foreground">No active trip to book against.</p>
                  ) : snapshotLoading ? (
                    <div className="space-y-2">
                      <Skeleton className="h-8 w-full" />
                      <Skeleton className="h-8 w-full" />
                      <Skeleton className="h-8 w-full" />
                    </div>
                  ) : snapshotError ? (
                    <p className="text-sm text-destructive">{snapshotError}</p>
                  ) : snapshot ? (
                    <div className="space-y-3">
                      <div className="flex items-end justify-between">
                        <div>
                          <p className="text-3xl font-semibold">{occupancyPercent}%</p>
                          <p className="text-xs text-muted-foreground">seat occupancy</p>
                        </div>
                        <Badge variant="outline">
                          {snapshot.capacity.occupiedSeats}/{snapshot.capacity.totalSeats} seats
                        </Badge>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-border">
                        <div
                          className="h-full rounded-full bg-emerald-500 transition-all"
                          style={{ width: `${occupancyPercent ?? 0}%` }}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-sm">
                        <div className="rounded-lg border border-border bg-muted/30 p-2">
                          <p className="text-xs text-muted-foreground">Paid</p>
                          <p className="font-semibold text-emerald-600 dark:text-emerald-400">
                            {metricNumber(snapshot.capacity.totalAmountPaid)} RWF
                          </p>
                        </div>
                        <div className="rounded-lg border border-border bg-muted/30 p-2">
                          <p className="text-xs text-muted-foreground">Pending</p>
                          <p className="font-semibold text-amber-600 dark:text-amber-400">
                            {metricNumber(snapshot.capacity.totalAmountPending)} RWF
                          </p>
                        </div>
                      </div>
                      <Button className="w-full" variant="outline" onClick={() => openBooking(activeTrip.id)}>
                        <Ticket /> View booking details
                      </Button>
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">No booking data available for this trip.</p>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Package className="h-4 w-4" /> Package state
                  </CardTitle>
                  <CardDescription>Packages carried by this vehicle over the last 30 days.</CardDescription>
                </CardHeader>
                <CardContent>
                  {!showPackageMetrics ? (
                    <p className="text-sm text-muted-foreground">This vehicle is configured for passengers only.</p>
                  ) : packagesLoading ? (
                    <div className="space-y-2">
                      {[1, 2, 3].map((index) => (
                        <Skeleton key={index} className="h-10 w-full" />
                      ))}
                    </div>
                  ) : packagesError ? (
                    <p className="text-sm text-destructive">{packagesError}</p>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex items-end justify-between">
                        <div>
                          <p className="text-3xl font-semibold">{carInProgressPackages.length}</p>
                          <p className="text-xs text-muted-foreground">packages in progress</p>
                        </div>
                        <p className="text-sm text-muted-foreground">{carPackages.length} total</p>
                      </div>
                      {latestActivePackages.length === 0 ? (
                        <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
                          No packages are currently moving with this vehicle.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {latestActivePackages.slice(0, 4).map((pkg) => (
                            <div
                              key={pkg.id}
                              className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 p-2"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium">{pkg.trackingCode || pkg.id}</p>
                                <p className="truncate text-xs text-muted-foreground">
                                  {humanize(pkg.packageOrigin)} · {humanize(pkg.deliveryType)}
                                </p>
                              </div>
                              <Badge variant={packageStatusVariant(pkg.status)}>{humanize(pkg.status)}</Badge>
                            </div>
                          ))}
                        </div>
                      )}
                      <Button className="w-full" variant="outline" onClick={() => setTab("packages")}>
                        <Package /> View all packages
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card className="lg:col-span-2">
                <CardHeader className="flex flex-row items-start justify-between gap-3 pb-3">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <CarFront className="h-4 w-4" /> Vehicle and driver
                    </CardTitle>
                    <CardDescription>Assignment, identification, and live connection state.</CardDescription>
                  </div>
                  <Badge variant={statusVariant(currentStatus)}>{humanize(currentStatus)}</Badge>
                </CardHeader>
                <CardContent className="grid gap-4 md:grid-cols-2">
                  <div className="rounded-lg border border-border p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                          {initials(driver?.firstName, driver?.lastName)}
                        </div>
                        <div>
                          <p className="font-medium">{currentDriverName}</p>
                          <p className="text-xs text-muted-foreground">
                            {currentDriverPhone || currentDriverEmail || "No contact details"}
                          </p>
                        </div>
                      </div>
                      <Button size="sm" variant="outline" onClick={() => setDriverDialogOpen(true)}>
                        Change
                      </Button>
                    </div>
                    <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
                      <Activity className="h-3.5 w-3.5" />
                      {activeTrip ? "Driver is on an active trip" : "No active trip"}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <p className="text-xs uppercase text-muted-foreground">Plate</p>
                      <p className="font-mono font-medium">{plateNumber}</p>
                    </div>
                    <div>
                      <p className="text-xs uppercase text-muted-foreground">Model</p>
                      <p className="font-medium">{displayModel}</p>
                    </div>
                    <div>
                      <p className="text-xs uppercase text-muted-foreground">Type</p>
                      <p className="font-medium">{humanize(vehicle?.vehicleType ?? "—")}</p>
                    </div>
                    <div>
                      <p className="text-xs uppercase text-muted-foreground">Capacity</p>
                      <p className="font-medium">
                        {vehicle?.capacity ?? selectedCar?.capacity ?? 0}{" "}
                        {serviceType === "CARGO" ? "kg" : "seats"}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs uppercase text-muted-foreground">Connection</p>
                      <p className="font-medium">{online ? "Online" : "Offline"}</p>
                    </div>
                    <div>
                      <p className="text-xs uppercase text-muted-foreground">Company</p>
                      <p className="truncate font-medium">{vehicle?.companyName ?? "Current company"}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="trips" className="mt-6 space-y-4">
            {!showBookingMetrics && (
              <Card className="border-border bg-muted/30">
                <CardContent className="py-3 text-sm text-muted-foreground">
                  This vehicle is configured for cargo only (passenger seats treated as 0). Passenger booking
                  metrics are not shown.
                </CardContent>
              </Card>
            )}
            {showPackageMetrics && !packagesLoading && carPackages.length > 0 && (
              <Card className="border-primary/20 bg-primary/5">
                <CardContent className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="flex items-center gap-2 text-sm">
                    <Package className="h-4 w-4 text-primary" />
                    <span className="font-medium">
                      {carPackages.length} package{carPackages.length !== 1 ? "s" : ""}
                    </span>
                    <span className="text-muted-foreground">associated with this car in the last 30 days</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Badge variant="secondary">{carInProgressPackages.length} in progress</Badge>
                  </div>
                </CardContent>
              </Card>
            )}
            {tripsLoading && (
              <div className="flex items-center justify-center p-8">
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
              </div>
            )}

            {tripsError && (
              <Card className="border-destructive/50 bg-destructive/10">
                <CardContent className="pt-6">
                  <p className="text-sm text-destructive">{tripsError}</p>
                </CardContent>
              </Card>
            )}

            {!tripsLoading && !tripsError && mergedTrips.length === 0 && (
              <Card className="border-dashed">
                <CardContent className="pb-12 pt-12 text-center">
                  <History className="mx-auto mb-3 h-12 w-12 text-muted-foreground opacity-50" />
                  <p className="text-muted-foreground">No trip history available</p>
                </CardContent>
              </Card>
            )}

            {!tripsLoading && !tripsError && mergedTrips.length > 0 && (
              <div className="space-y-3">
                <p className="text-sm font-semibold text-muted-foreground">
                  {mergedTrips.length} Trip{mergedTrips.length !== 1 ? "s" : ""} Found
                </p>

                {mergedTrips.map((trip) => {
                  const isExpanded = expandedTripId === trip.id
                  const isScheduled = isTripScheduled(trip.status)
                  const isCancelled = isTripCancelled(trip.status)
                  const originName = trip.origin.addres || "Unknown Origin"
                  const finalDestName = trip.destinations[trip.destinations.length - 1]?.addres || "Unknown Destination"

                  return (
                    <Card key={trip.id} className="transition-colors hover:border-primary/50">
                      <CardHeader className="pb-3">
                        <div className="flex items-start justify-between gap-4">
                          <div className="min-w-0 flex-1">
                            <CardTitle className="mb-2 text-base font-bold">
                              {originName} → {finalDestName}
                            </CardTitle>
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge variant={getStatusColor(trip.status)}>{trip.status}</Badge>
                              <p className="text-xs text-muted-foreground">{formatDate(trip.createdAt)}</p>
                              <span className="text-xs text-muted-foreground">•</span>
                              <p className="text-xs text-muted-foreground">
                                {(trip.totalDistance / 1000).toFixed(1)} km
                              </p>
                              {showPackageMetrics && (packagesByTripId.get(trip.id)?.length || 0) > 0 && (
                                <>
                                  <span className="text-xs text-muted-foreground">•</span>
                                  <Badge variant="outline" className="gap-1">
                                    <Package className="h-3 w-3" />
                                    {packagesByTripId.get(trip.id)?.length} pkg
                                  </Badge>
                                </>
                              )}
                            </div>
                          </div>
                          <div className="flex flex-shrink-0 items-center gap-1">
                            {showBookingMetrics && !isCancelled && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={(event) => {
                                  event.stopPropagation()
                                  openBooking(trip.id)
                                }}
                                className="flex items-center gap-1"
                                title="View Booking Summary"
                              >
                                <Ticket className="h-4 w-4" />
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setExpandedTripId(isExpanded ? null : trip.id)}
                            >
                              {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                            </Button>
                          </div>
                        </div>
                      </CardHeader>

                      {isExpanded && (
                        <CardContent className="space-y-3 border-t border-border pt-0">
                          <div className="pt-4">
                            <p className="mb-3 text-xs font-semibold uppercase text-muted-foreground">
                              All Stops ({trip.destinations.length})
                            </p>

                            <div className="space-y-2">
                              <div className="rounded-lg border border-border bg-muted/50 p-3">
                                <div className="flex items-start gap-3">
                                  <div className="mt-1 h-3 w-3 flex-shrink-0 rounded-full bg-green-500" />
                                  <div className="min-w-0 flex-1">
                                    <div className="mb-1 flex items-start justify-between gap-2">
                                      <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm font-semibold">{originName}</p>
                                        <p className="text-xs text-muted-foreground">Origin</p>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              </div>

                              {trip.destinations.map((destination, index) => {
                                const isPassed = Boolean(destination.isPassed)
                                const isLastStop = index === trip.destinations.length - 1
                                return (
                                  <div
                                    key={destination.id}
                                    className={`rounded-lg border p-3 ${
                                      isPassed
                                        ? "border-blue-500/20 bg-blue-500/5"
                                        : "border-border bg-muted/50"
                                    }`}
                                  >
                                    <div className="flex items-start gap-3">
                                      <div
                                        className={`mt-1 h-3 w-3 flex-shrink-0 rounded-full ${
                                          isLastStop
                                            ? "bg-red-500"
                                            : isPassed
                                              ? "bg-blue-500"
                                              : "bg-gray-400"
                                        }`}
                                      />
                                      <div className="min-w-0 flex-1">
                                        <div className="mb-1 flex items-start justify-between gap-2">
                                          <div className="min-w-0 flex-1">
                                            <p className="truncate text-sm font-semibold">{destination.addres}</p>
                                            <p className="text-xs text-muted-foreground">
                                              Stop {destination.index}
                                              {isLastStop && " • Final Destination"}
                                            </p>
                                          </div>
                                          {destination.fare && (
                                            <div className="flex flex-shrink-0 items-center gap-1">
                                              <p className="text-sm font-bold text-emerald-500">
                                                {destination.fare.toLocaleString()} RWF
                                              </p>
                                            </div>
                                          )}
                                        </div>

                                        {!isScheduled && (
                                          <>
                                            {isPassed && destination.passedTime && (
                                              <div className="mt-2 flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400">
                                                <Clock className="h-3 w-3" />
                                                <span>Passed: {formatPassedTime(destination.passedTime)}</span>
                                              </div>
                                            )}
                                            {!isPassed &&
                                              destination.remainingDistance !== undefined &&
                                              destination.remainingDistance !== null && (
                                                <div className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
                                                  <MapPin className="h-3 w-3" />
                                                  <span>Remaining: {formatDistance(destination.remainingDistance)}</span>
                                                </div>
                                              )}
                                          </>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                )
                              })}
                            </div>

                            <div className="mt-4 border-t border-border pt-4">
                              <div className="grid grid-cols-2 gap-3">
                                <div className="rounded bg-muted/30 p-2 text-center">
                                  <p className="text-xs text-muted-foreground">Total Stops</p>
                                  <p className="text-lg font-bold">{trip.destinations.length}</p>
                                </div>
                                <div className="rounded bg-muted/30 p-2 text-center">
                                  <p className="text-xs text-muted-foreground">Distance</p>
                                  <p className="text-lg font-bold">{(trip.totalDistance / 1000).toFixed(2)} km</p>
                                </div>
                              </div>
                            </div>

                            {showPackageMetrics && (
                              <div className="mt-4 border-t border-border pt-4">
                                <p className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase text-muted-foreground">
                                  <Package className="h-3.5 w-3.5" /> Packages on this trip (
                                  {packagesByTripId.get(trip.id)?.length || 0})
                                </p>
                                {(packagesByTripId.get(trip.id)?.length || 0) === 0 ? (
                                  <p className="text-sm text-muted-foreground">
                                    No packages linked to this trip in the last 30 days.
                                  </p>
                                ) : (
                                  <div className="space-y-2">
                                    {packagesByTripId.get(trip.id)!.map((pkg) => {
                                      const leg = latestPackageLeg(pkg.carrierLegs)
                                      return (
                                        <div
                                          key={pkg.id}
                                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 p-3"
                                        >
                                          <div className="min-w-0">
                                            <p className="text-sm font-medium">{pkg.trackingCode || pkg.id}</p>
                                            <p className="text-xs text-muted-foreground">
                                              {humanize(pkg.packageOrigin)} · {humanize(pkg.deliveryType)}
                                              {leg?.driverId ? ` · Driver ${leg.driverId}` : ""}
                                            </p>
                                          </div>
                                          <div className="flex items-center gap-2">
                                            <Badge variant={packageStatusVariant(pkg.status)}>
                                              {humanize(pkg.status)}
                                            </Badge>
                                            <span className="text-xs text-muted-foreground">
                                              {formatPackageTime(pkg.updatedAt || pkg.createdAt)}
                                            </span>
                                          </div>
                                        </div>
                                      )
                                    })}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </CardContent>
                      )}
                    </Card>
                  )
                })}
              </div>
            )}
          </TabsContent>

          {showPackageMetrics && (
            <TabsContent value="packages" className="mt-6 space-y-4">
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <Package className="h-5 w-5" />
                    Packages for this car
                  </CardTitle>
                  <p className="text-sm text-muted-foreground">
                    Packages associated with this car or its trips over the last 30 days (all statuses). This includes
                    package deliveries, not only passenger bookings/ticketing.
                  </p>
                </CardHeader>
                <CardContent className="space-y-4">
                  {packagesLoading ? (
                    <div className="space-y-2">
                      {[1, 2, 3].map((index) => (
                        <Skeleton key={index} className="h-12 w-full" />
                      ))}
                    </div>
                  ) : packagesError ? (
                    <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
                      {packagesError}
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        <div className="rounded-lg border border-border bg-muted/30 p-3 text-center">
                          <p className="text-xs text-muted-foreground">Total</p>
                          <p className="text-xl font-bold">{carPackages.length}</p>
                        </div>
                        <div className="rounded-lg border border-border bg-muted/30 p-3 text-center">
                          <p className="text-xs text-muted-foreground">In progress</p>
                          <p className="text-xl font-bold text-primary">{carInProgressPackages.length}</p>
                        </div>
                        <div className="rounded-lg border border-border bg-muted/30 p-3 text-center">
                          <p className="text-xs text-muted-foreground">Completed</p>
                          <p className="text-xl font-bold">
                            {
                              carPackages.filter((pkg) =>
                                ["DELIVERED", "COMPLETED"].includes(String(pkg.status).toUpperCase()),
                              ).length
                            }
                          </p>
                        </div>
                        <div className="rounded-lg border border-border bg-muted/30 p-3 text-center">
                          <p className="text-xs text-muted-foreground">Cancelled</p>
                          <p className="text-xl font-bold">
                            {carPackages.filter((pkg) => String(pkg.status).toUpperCase() === "CANCELLED").length}
                          </p>
                        </div>
                      </div>

                      {carPackages.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                          No packages found for this car in the selected period.
                        </div>
                      ) : (
                        <div className="overflow-x-auto rounded-lg border border-border">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Tracking</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead>Origin</TableHead>
                                <TableHead>Type</TableHead>
                                <TableHead>Trip</TableHead>
                                <TableHead>Driver / Vehicle</TableHead>
                                <TableHead>Updated</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {[...carPackages]
                                .sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt))
                                .map((pkg) => {
                                  const leg = latestPackageLeg(pkg.carrierLegs)
                                  const tripId = leg?.tripId || pkg.tripId || null
                                  return (
                                    <TableRow key={pkg.id}>
                                      <TableCell className="font-medium">{pkg.trackingCode || pkg.id}</TableCell>
                                      <TableCell>
                                        <Badge variant={packageStatusVariant(pkg.status)}>
                                          {humanize(pkg.status)}
                                        </Badge>
                                      </TableCell>
                                      <TableCell>{humanize(pkg.packageOrigin)}</TableCell>
                                      <TableCell>{humanize(pkg.deliveryType)}</TableCell>
                                      <TableCell>{tripId || "—"}</TableCell>
                                      <TableCell className="text-xs text-muted-foreground">
                                        {leg?.driverId ? `Driver ${leg.driverId}` : "—"}
                                        {leg?.vehicleId ? ` · Vehicle ${leg.vehicleId}` : ""}
                                      </TableCell>
                                      <TableCell className="text-xs">
                                        {formatPackageTime(pkg.updatedAt || pkg.createdAt)}
                                      </TableCell>
                                    </TableRow>
                                  )
                                })}
                            </TableBody>
                          </Table>
                        </div>
                      )}
                    </>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          )}

          <TabsContent value="settings" className="mt-5 space-y-4">
            {settingsError && (
              <Alert variant="destructive">
                <AlertTitle>Could not save changes</AlertTitle>
                <AlertDescription>{settingsError}</AlertDescription>
              </Alert>
            )}

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <CarFront className="h-4 w-4" /> Vehicle details
                </CardTitle>
                <CardDescription>
                  Update identification, capacity, and how this vehicle is used. The plate must stay unique.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="vehicleMake">Make</Label>
                  <Input
                    id="vehicleMake"
                    value={settingsForm.make}
                    onChange={(event) =>
                      setSettingsForm((form) => ({ ...form, make: event.target.value }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="vehicleModel">Model</Label>
                  <Input
                    id="vehicleModel"
                    value={settingsForm.model}
                    onChange={(event) =>
                      setSettingsForm((form) => ({ ...form, model: event.target.value }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="vehiclePlate">License plate</Label>
                  <Input
                    id="vehiclePlate"
                    className="font-mono uppercase"
                    value={settingsForm.licensePlate}
                    onChange={(event) =>
                      setSettingsForm((form) => ({ ...form, licensePlate: event.target.value }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="vehicleType">Vehicle type</Label>
                  <select
                    id="vehicleType"
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={settingsForm.serviceType === "CARGO" ? "TRUCK" : settingsForm.vehicleType}
                    disabled={settingsForm.serviceType === "CARGO"}
                    onChange={(event) =>
                      setSettingsForm((form) => ({
                        ...form,
                        vehicleType: event.target.value as VehicleType,
                      }))
                    }
                  >
                    {VEHICLE_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {humanize(type)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="vehicleServiceType">Service type</Label>
                  <select
                    id="vehicleServiceType"
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={settingsForm.serviceType}
                    onChange={(event) =>
                      setSettingsForm((form) => ({
                        ...form,
                        serviceType: event.target.value as VehicleDetailUpdate["serviceType"],
                      }))
                    }
                  >
                    {SERVICE_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {humanize(type)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="vehicleCapacity">
                    {settingsForm.serviceType === "CARGO" ? "Capacity (kg)" : "Passenger seats"}
                  </Label>
                  <Input
                    id="vehicleCapacity"
                    type="number"
                    min={0}
                    value={settingsForm.serviceType === "CARGO" ? 0 : settingsForm.capacity}
                    disabled={settingsForm.serviceType === "CARGO"}
                    onChange={(event) =>
                      setSettingsForm((form) => ({
                        ...form,
                        capacity: Number(event.target.value) || 0,
                      }))
                    }
                  />
                </div>
                <div className="flex justify-end sm:col-span-2">
                  <Button onClick={() => void handleSaveSettings()} disabled={settingsSaving}>
                    {settingsSaving ? <Loader2 className="animate-spin" /> : <Check />}
                    Save vehicle details
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Wrench className="h-4 w-4" /> Fleet status
                </CardTitle>
                <CardDescription>
                  Mark the vehicle available, under maintenance, or out of service. OCCUPIED is normally driven by the
                  live trip.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm text-muted-foreground">Current status</span>
                  <Badge variant={statusVariant(currentStatus)}>{humanize(currentStatus)}</Badge>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant={currentStatus === "AVAILABLE" ? "default" : "outline"}
                    disabled={statusBusy !== null || currentStatus === "AVAILABLE"}
                    onClick={() => void handleStatusChange("AVAILABLE")}
                  >
                    {statusBusy === "AVAILABLE" ? <Loader2 className="animate-spin" /> : <Check />}
                    Available
                  </Button>
                  <Button
                    variant={currentStatus === "MAINTENANCE" ? "default" : "outline"}
                    disabled={statusBusy !== null || currentStatus === "MAINTENANCE"}
                    onClick={() => void handleStatusChange("MAINTENANCE")}
                  >
                    {statusBusy === "MAINTENANCE" ? <Loader2 className="animate-spin" /> : <Wrench />}
                    Maintenance
                  </Button>
                  <Button
                    variant={currentStatus === "OUT_OF_SERVICE" ? "destructive" : "outline"}
                    disabled={statusBusy !== null || currentStatus === "OUT_OF_SERVICE"}
                    onClick={() => void handleStatusChange("OUT_OF_SERVICE")}
                  >
                    {statusBusy === "OUT_OF_SERVICE" ? <Loader2 className="animate-spin" /> : <CircleSlash />}
                    Out of service
                  </Button>
                </div>
                {currentStatus === "OCCUPIED" && (
                  <p className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Activity className="h-3.5 w-3.5" /> OCCUPIED is set automatically while a trip is active.
                  </p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Settings className="h-4 w-4" /> Device settings
                </CardTitle>
                <CardDescription>
                  Controls for the in-vehicle app. Changes are sent to the vehicle immediately.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {deviceError && <p className="text-sm text-destructive">{deviceError}</p>}
                <div className="space-y-3">
                  <ToggleRow
                    id="vehicleLogout"
                    label="Log out vehicle app"
                    hint="Requires the driver to sign the vehicle in again."
                    checked={deviceSettings.logout}
                    onCheckedChange={(checked) =>
                      setDeviceSettings((current) => ({ ...current, logout: checked }))
                    }
                  />
                  <ToggleRow
                    id="vehicleDeactivate"
                    label="Deactivate vehicle"
                    hint="Stops the vehicle from accepting new work."
                    checked={deviceSettings.deactivate}
                    onCheckedChange={(checked) =>
                      setDeviceSettings((current) => ({ ...current, deactivate: checked }))
                    }
                  />
                  <ToggleRow
                    id="vehicleDevmode"
                    label="Developer mode"
                    hint="Enables diagnostics on the vehicle device."
                    checked={deviceSettings.devmode}
                    onCheckedChange={(checked) =>
                      setDeviceSettings((current) => ({ ...current, devmode: checked }))
                    }
                  />
                  <ToggleRow
                    id="vehicleAppmode"
                    label="App mode"
                    hint="Keep the vehicle app in the foreground."
                    checked={deviceSettings.appmode}
                    onCheckedChange={(checked) =>
                      setDeviceSettings((current) => ({ ...current, appmode: checked }))
                    }
                  />
                  <ToggleRow
                    id="vehicleSimulate"
                    label="Simulation mode"
                    hint="Send simulated positions instead of live GPS."
                    checked={deviceSettings.simulate}
                    onCheckedChange={(checked) =>
                      setDeviceSettings((current) => ({ ...current, simulate: checked }))
                    }
                  />
                </div>
                <div className="flex justify-end">
                  <Button onClick={() => void handleSaveDeviceSettings()} disabled={deviceSaving}>
                    {deviceSaving ? <Loader2 className="animate-spin" /> : <Check />}
                    Save device settings
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      <Dialog open={driverDialogOpen} onOpenChange={setDriverDialogOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserRound className="h-5 w-5" /> Change driver
            </DialogTitle>
            <DialogDescription>
              Assign a company driver to {plateNumber}. Drivers already assigned elsewhere will be swapped.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-2 space-y-4">
            <div className="rounded-lg border border-border p-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs uppercase text-muted-foreground">Current driver</p>
                  <p className="font-medium">{currentDriverName}</p>
                  <p className="text-xs text-muted-foreground">{currentDriverPhone || "No phone number"}</p>
                </div>
                {currentDriverId && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={driverBusy !== null}
                    onClick={() => void handleUnassignDriver()}
                  >
                    {driverBusy === "unassign" ? <Loader2 className="animate-spin" /> : <X />}
                    Remove
                  </Button>
                )}
              </div>
            </div>

            {driverError && (
              <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
                {driverError}
              </div>
            )}

            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                className="pl-8"
                placeholder="Search drivers by name, phone, or plate"
                value={driverSearch}
                onChange={(event) => setDriverSearch(event.target.value)}
              />
            </div>

            <div className="space-y-2">
              {driversLoading ? (
                [1, 2, 3].map((index) => <Skeleton key={index} className="h-16 w-full" />)
              ) : driversError ? (
                <p className="text-sm text-destructive">{driversError}</p>
              ) : filteredDrivers.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                  No drivers found for this company.
                </p>
              ) : (
                filteredDrivers.map((entry) => {
                  const isCurrent = currentDriverId != null && String(entry.id) === String(currentDriverId)
                  const otherVehicle = entry.vehicle && (!isCurrent || entry.vehicle.id !== carId)
                  return (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-border p-3"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                          {initials(entry.firstName, entry.lastName)}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-medium">{driverDisplayName(entry)}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            {[entry.phone, entry.email].filter(Boolean).join(" · ") || "No contact details"}
                          </p>
                          {entry.vehicle ? (
                            <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                              <CarFront className="h-3 w-3" />
                              {entry.vehicle.licensePlate || `Vehicle ${entry.vehicle.id}`}
                            </p>
                          ) : null}
                        </div>
                      </div>
                      {isCurrent ? (
                        <Badge variant="default">Current</Badge>
                      ) : (
                        <Button
                          size="sm"
                          disabled={driverBusy !== null}
                          onClick={() => void handleAssignDriver(entry)}
                        >
                          {driverBusy === entry.id ? <Loader2 className="animate-spin" /> : null}
                          {otherVehicle ? "Swap" : "Assign"}
                        </Button>
                      )}
                    </div>
                  )
                })
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={bookingDialogOpen}
        onOpenChange={(open) => {
          setBookingDialogOpen(open)
          if (!open) setBookingTripId(null)
        }}
      >
        <DialogContent className="max-h-[80vh] overflow-y-auto border-border bg-card no-scrollbar sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Ticket className="h-5 w-5 text-blue-500" />
              Trip Booking Summary
            </DialogTitle>
          </DialogHeader>

          <div className="mt-4 space-y-4">
            {snapshotLoading && <SkeletonBookingSummary />}

            {snapshotError && (
              <div className="rounded-lg border border-destructive/20 bg-destructive/10 p-4">
                <p className="text-sm text-destructive">{snapshotError}</p>
              </div>
            )}

            {!snapshotLoading && !snapshotError && snapshot && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-3">
                    <p className="mb-2 text-xs font-bold uppercase text-muted-foreground">Total Seats</p>
                    <p className="text-2xl font-bold text-emerald-500">{snapshot.capacity.totalSeats}</p>
                  </div>
                  <div className="rounded-lg border border-blue-500/20 bg-blue-500/10 p-3">
                    <p className="mb-2 text-xs font-bold uppercase text-muted-foreground">Occupied Seats</p>
                    <p className="text-2xl font-bold text-blue-500">{snapshot.capacity.occupiedSeats}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-lg border border-green-500/20 bg-green-500/10 p-3">
                    <p className="mb-2 text-xs font-bold uppercase text-muted-foreground">Available</p>
                    <p className="text-2xl font-bold text-green-500">{snapshot.capacity.availableSeats}</p>
                  </div>
                  <div className="rounded-lg border border-amber-500/20 bg-amber-500/10 p-3">
                    <p className="mb-2 text-xs font-bold uppercase text-muted-foreground">Pending Payment</p>
                    <p className="text-2xl font-bold text-amber-500">{snapshot.capacity.pendingPaymentSeats}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-3">
                    <p className="mb-2 text-xs font-bold uppercase text-muted-foreground">Amount Paid</p>
                    <p className="text-2xl font-bold text-emerald-500">
                      {snapshot.capacity.totalAmountPaid.toFixed(2)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-red-500/20 bg-red-500/10 p-3">
                    <p className="mb-2 text-xs font-bold uppercase text-muted-foreground">Pending Amount</p>
                    <p className="text-2xl font-bold text-red-500">
                      {snapshot.capacity.totalAmountPending.toFixed(2)}
                    </p>
                  </div>
                </div>

                <div className="rounded-lg border border-border bg-muted/50 p-4">
                  <p className="mb-3 text-xs font-bold uppercase text-muted-foreground">Trip Summary</p>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <p className="text-xs text-muted-foreground">Total Tickets</p>
                      <p className="text-lg font-bold">{snapshot.summary.totalTickets}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Paid Tickets</p>
                      <p className="text-lg font-bold text-green-500">{snapshot.summary.paidTickets}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Pending Payments</p>
                      <p className="text-lg font-bold text-amber-500">{snapshot.summary.pendingPayments}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Completed Dropoffs</p>
                      <p className="text-lg font-bold text-blue-500">{snapshot.summary.completedDropoffs}</p>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="mb-2 text-xs font-bold uppercase text-muted-foreground">Locations</p>
                  {snapshot.locations.map((location, index) => (
                    <div
                      key={`${location.locationId}-${index}`}
                      className="rounded-lg border border-border bg-muted/50 p-3"
                    >
                      <div className="mb-2 flex items-start justify-between">
                        <div className="flex items-center gap-2">
                          <div
                            className={`h-2 w-2 rounded-full ${
                              location.type === "ORIGIN" ? "bg-green-500" : "bg-red-500"
                            }`}
                          />
                          <div>
                            <p className="text-sm font-semibold">
                              {getLocationName(location.locationId, location.type, location.order)}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {location.type === "ORIGIN" ? "Origin" : `Stop ${location.order}`}
                            </p>
                          </div>
                        </div>
                      </div>
                      <div className="mt-2 space-y-2 border-t border-border/50 pt-2">
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <p className="text-xs text-muted-foreground">Pending Amount</p>
                            <p className="text-sm font-bold text-red-500">
                              {location.seats.totalAmountPending.toFixed(2)}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs text-muted-foreground">Paid Amount</p>
                            <p className="text-sm font-bold text-emerald-500">
                              {location.seats.totalAmountPaid.toFixed(2)}
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <p className="text-xs text-muted-foreground">Pending Seats</p>
                            <p className="text-sm font-bold text-amber-500">{location.seats.pendingPayment}</p>
                          </div>
                          <div>
                            <p className="text-xs text-muted-foreground">Paid Seats</p>
                            <p className="text-sm font-bold text-green-500">{location.seats.pickup}</p>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <p className="text-xs text-muted-foreground">Pickup Seats</p>
                            <p className="text-sm font-bold text-blue-500">{location.seats.pickup}</p>
                          </div>
                          <div>
                            <p className="text-xs text-muted-foreground">Dropoff Seats</p>
                            <p className="text-sm font-bold text-purple-500">{location.seats.dropoff}</p>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="border-t border-border pt-3">
                  <p className="mb-2 text-xs font-bold uppercase text-muted-foreground">Occupancy Rate</p>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-border">
                    <div
                      className="h-full bg-blue-500 transition-all"
                      style={{
                        width: `${(snapshot.capacity.occupiedSeats / snapshot.capacity.totalSeats) * 100}%`,
                      }}
                    />
                  </div>
                  <p className="mt-2 text-sm font-bold">
                    {Math.round((snapshot.capacity.occupiedSeats / snapshot.capacity.totalSeats) * 100)}%
                  </p>
                </div>
              </>
            )}

            {!snapshotLoading && !snapshotError && !snapshot && (
              <div className="rounded-lg border border-border bg-muted/50 p-4">
                <p className="text-sm text-muted-foreground">No booking data available for this trip</p>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function MetricCard({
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
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
          <p className="mt-1 truncate text-xl font-semibold">{value}</p>
          {hint ? <p className="mt-1 truncate text-xs text-muted-foreground">{hint}</p> : null}
        </div>
        <div className="rounded-lg bg-primary/10 p-2 text-primary">
          <Icon className="h-4 w-4" />
        </div>
      </CardContent>
    </Card>
  )
}

function ToggleRow({
  id,
  label,
  hint,
  checked,
  onCheckedChange,
}: {
  id: string
  label: string
  hint: string
  checked: boolean
  onCheckedChange: (checked: boolean) => void
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-lg border border-border p-3">
      <div>
        <Label htmlFor={id} className="font-medium">
          {label}
        </Label>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  )
}
