"use client"

import { useState, useMemo } from "react"
import { useRouter } from "next/navigation"
import type { Car } from "@/lib/data"
import { cn, formatSpeed, parseTimestampToDate } from "@/lib/utils"
import { VehicleTypeIcon } from "@/components/vehicle-type-icon"
import { ConnectionIcon, ServiceTypeIcon } from "@/components/state-icons"
import { canCarryCargo, canCarryPassengers } from "@/lib/vehicle-options"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { History, MapIcon, Navigation, Search, AlertTriangle, Package, Plus, Filter, Check, Ticket } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

/** The filter menu inside the search field: all, with a trip, or without. */
const TRIP_FILTERS = [
  { value: "all", label: "All vehicles" },
  { value: "with", label: "With trips" },
  { value: "no", label: "No trips" },
] as const

type TripFilter = (typeof TRIP_FILTERS)[number]["value"]

const formatTimestamp = (timestamp?: string | number) => {
  if (timestamp == null) return null
  try {
    const date = parseTimestampToDate(timestamp)
    if (!date) return null
    const now = new Date()
    const diffMs = now.getTime() - date.getTime()
    const diffMins = Math.floor(diffMs / 60000)
    
    if (diffMins < 1) return "Just now"
    if (diffMins < 60) return `${diffMins} min${diffMins > 1 ? 's' : ''} ago`
    
    const diffHours = Math.floor(diffMins / 60)
    if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`
    
    // For older timestamps, show the actual date/time
    return date.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  } catch (e) {
    return null
  }
}

const formatDateTime = (timestamp?: string | number) => {
  if (timestamp == null) return null
  try {
    const date = parseTimestampToDate(timestamp)
    if (!date) return null
    return date.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  } catch (e) {
    return null
  }
}

const formatKm = (km?: number) => {
  if (km == null) return null
  const val = Math.max(0, km)
  if (val >= 1) return `${val.toFixed(1)} km`
  return `${Math.round(val * 1000)} m`
}

export default function CarManagement({
  cars,
  packageCountsByCarId = {},
  packageCountsByTripId = {},
  onAddVehicle,
  onSelectCar,
  onViewOnMap,
  onViewDetails,
  onViewTrip,
}: {
  cars: Car[]
  /** Recent package count per car id, used to surface package activity on the fleet cards. */
  packageCountsByCarId?: Record<string, number>
  /** Package count per trip id, shown on the trip summary of a cargo vehicle. */
  packageCountsByTripId?: Record<string, number>
  /** Shown only to users who may add a vehicle. */
  onAddVehicle?: () => void
  onSelectCar: (car: Car) => void
  onViewOnMap?: (car: Car) => void
  onViewDetails?: (car: Car) => void
  onViewTrip?: (car: Car, trip: Car["currentTrip"]) => void
}) {
  const router = useRouter()
  const [searchQuery, setSearchQuery] = useState("")
  const [tripFilter, setTripFilter] = useState<TripFilter>("all")
  const activeFilter = TRIP_FILTERS.find((option) => option.value === tripFilter) ?? TRIP_FILTERS[0]

  const filteredCars = useMemo(() => {
    if (tripFilter === "with") return cars.filter((car) => car.currentTrip)
    if (tripFilter === "no") return cars.filter((car) => !car.currentTrip)
    return cars
  }, [cars, tripFilter])

  const sortedCars = useMemo(() => {
    if (!searchQuery.trim()) return filteredCars

    const query = searchQuery.toLowerCase()
    const matching = filteredCars.filter((car) => car.plateNumber.toLowerCase().includes(query))
    const notMatching = filteredCars.filter((car) => !car.plateNumber.toLowerCase().includes(query))

    return [...matching, ...notMatching]
  }, [filteredCars, searchQuery])

  const matchingCarIds = useMemo(() => {
    if (!searchQuery.trim()) return new Set<string>()

    const query = searchQuery.toLowerCase()
    return new Set(
      filteredCars.filter((car) => car.plateNumber.toLowerCase().includes(query)).map((car) => car.id)
    )
  }, [filteredCars, searchQuery])

  return (
    <div className="h-full w-full overflow-y-auto">
      <div className="mx-auto w-full max-w-6xl px-4 pb-24 pt-4 sm:px-6">
        {/* One compact toolbar replaces the floating search and filter buttons. */}
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-1 rounded-full border border-border bg-card pl-4 pr-1.5 py-1.5 shadow-sm">
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
            <Input
              placeholder="Search plate"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-6 w-full border-0 bg-transparent p-0 text-sm shadow-none focus-visible:ring-0 sm:w-52"
            />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label={`Filter: ${activeFilter.label}`}
                  title={activeFilter.label}
                  className={cn(
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-colors",
                    tripFilter === "all"
                      ? "text-muted-foreground hover:bg-muted hover:text-foreground"
                      : "bg-primary/15 text-primary hover:bg-primary/25",
                  )}
                >
                  <Filter className="h-4 w-4" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                {TRIP_FILTERS.map((option) => (
                  <DropdownMenuItem
                    key={option.value}
                    onClick={() => setTripFilter(option.value)}
                    className="cursor-pointer"
                  >
                    {option.label}
                    {tripFilter === option.value ? <Check className="ml-auto h-4 w-4 text-primary" /> : null}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          {onAddVehicle && (
            <Button size="sm" className="rounded-full self-start sm:self-auto" onClick={onAddVehicle}>
              <Plus />
              Add vehicle
            </Button>
          )}
        </div>

        <p className="mb-3 px-1 text-xs text-muted-foreground">
          {sortedCars.length} vehicle{sortedCars.length === 1 ? "" : "s"}
          {tripFilter === "all" ? "" : ` · ${activeFilter.label.toLowerCase()}`}
        </p>

        {/* Cars Grid */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {sortedCars.map((car) => (
          <Card
            key={car.id}
            className={`group gap-2 py-4 transition-all cursor-pointer bg-card/50 ${
              matchingCarIds.has(car.id)
                ? "border-primary border-2 bg-primary/5 ring-2 ring-primary/20"
                : "hover:border-primary/50"
            }`}
            onClick={() => router.push(`/car/${car.id}`)}
          >
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-0">
              <CardTitle className="flex items-center gap-2 font-mono text-lg font-bold">
                <VehicleTypeIcon type={car.vehicleType} className="h-4 w-4 text-primary" />
                {car.plateNumber}
              </CardTitle>
              <div className="flex shrink-0 items-center gap-1.5">
                <ServiceTypeIcon serviceType={car.serviceType} />
                <ConnectionIcon online={car.isOnline} />
                {(() => {
                  const supportsPackages = canCarryCargo(car.serviceType)
                  const packageCount = packageCountsByCarId[car.id] ?? 0
                  if (!supportsPackages || packageCount <= 0) return null
                  return (
                    <Badge
                      variant="outline"
                      className="flex shrink-0 items-center gap-1"
                      title={`${packageCount} package${packageCount === 1 ? "" : "s"} in the last 30 days`}
                    >
                      <Package className="h-3.5 w-3.5" />
                      {packageCount}
                    </Badge>
                  )
                })()}
              </div>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {/* One compact line: GPS state, then speed. */}
              <div className="flex items-center justify-between gap-2 text-xs">
                <span
                  className={`flex items-center gap-1.5 ${
                    car.gpsTimestamp
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-amber-600 dark:text-amber-400"
                  }`}
                  title={
                    car.gpsTimestamp
                      ? `GPS data received: ${formatTimestamp(car.gpsTimestamp)}`
                      : "This vehicle sent no GPS data"
                  }
                >
                  {car.gpsTimestamp ? (
                    <Navigation className="h-3.5 w-3.5" />
                  ) : (
                    <AlertTriangle className="h-3.5 w-3.5" />
                  )}
                  <span className="font-medium">
                    {car.gpsTimestamp ? formatTimestamp(car.gpsTimestamp) : "No GPS data"}
                  </span>
                </span>
                <span className="flex items-baseline gap-1 font-medium">
                  <span className="text-sm">
                    {car.position[0] !== 0 || car.position[1] !== 0 ? formatSpeed(car.speed) : "_ _"}
                  </span>
                  <span className="text-[10px] text-muted-foreground">km/h</span>
                </span>
              </div>

              {car.currentTrip ? (
                (() => {
                  const status = (car.currentTrip?.status || "").toLowerCase()
                  const isScheduled = status.includes("scheduled") || status.includes("created")
                  const isInProgress = status.includes("in_progress")
                  const sortedStops = car.currentTrip?.destinations
                    ? [...car.currentTrip.destinations].sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
                    : []
                  const isStopPassed = (d?: { isPassed?: boolean | string }) =>
                    d?.isPassed === true || d?.isPassed === "true"
                  const upcomingStop = sortedStops.find((d) => !isStopPassed(d)) || sortedStops.at(-1)
                  const remainingMeters = upcomingStop?.remainingDistance ?? null
                  const stopName = upcomingStop?.addres || car.currentTrip?.destinationName || "En route"

                  let meta = ""
                  if (isScheduled) meta = `Departs ${formatDateTime(car.currentTrip?.createdAt) || "—"}`
                  else if (isInProgress && remainingMeters != null)
                    meta = `${formatKm(remainingMeters / 1000)} to ${stopName}`

                  return (
                    <div
                      onClick={(e) => {
                        e.stopPropagation()
                        onViewTrip?.(car, car.currentTrip!)
                      }}
                      className="cursor-pointer rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-2 transition-colors hover:bg-emerald-500/15"
                    >
                      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                        <Navigation className="h-3 w-3" /> Current trip
                      </div>
                      <p className="mt-0.5 truncate text-sm font-medium">
                        {car.currentTrip?.originName || "Origin"} →{" "}
                        {car.currentTrip?.destinationName || "Destination"}
                      </p>
                      {meta ? <p className="truncate text-xs text-muted-foreground">{meta}</p> : null}
                      {(() => {
                        // Only the work this vehicle can do: seats for a passenger
                        // vehicle, packages for a cargo vehicle, both when it does both.
                        const seats = car.currentTrip?.totalSeats ?? 0
                        const booked = car.currentTrip?.bookedSeats ?? 0
                        const tripPackages = packageCountsByTripId[car.currentTrip?.id ?? ""] ?? 0
                        const showSeats = canCarryPassengers(car.serviceType) && seats > 0
                        const showPackages = canCarryCargo(car.serviceType) && tripPackages > 0
                        if (!showSeats && !showPackages) return null
                        return (
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                            {showSeats ? (
                              <span className="flex items-center gap-1" title={`${booked} of ${seats} seats booked`}>
                                <Ticket className="h-3.5 w-3.5" />
                                {booked}/{seats}
                              </span>
                            ) : null}
                            {showPackages ? (
                              <span className="flex items-center gap-1" title={`${tripPackages} package${tripPackages === 1 ? "" : "s"} on this trip`}>
                                <Package className="h-3.5 w-3.5" />
                                {tripPackages}
                              </span>
                            ) : null}
                          </div>
                        )
                      })()}
                    </div>
                  )
                })()
              ) : (
                <p className="flex items-center gap-1.5 rounded-lg border border-border bg-secondary/40 px-2.5 py-2 text-xs text-muted-foreground">
                  <History className="h-3.5 w-3.5" /> No active trip
                </p>
              )}

              <div className="flex justify-end">
                <Button
                  size="sm"
                  variant="outline"
                  className="rounded-full"
                  onClick={(e) => {
                    e.stopPropagation()
                    onViewOnMap?.(car)
                  }}
                  disabled={
                    // Disable when no valid location and no active trip
                    (!car.position || car.position[0] === 0 || car.position[1] === 0) &&
                    !car.currentTrip &&
                    !(car as any).activeTripId
                  }
                >
                  <MapIcon />
                  Map
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
        </div>
      </div>
    </div>
  )
}
