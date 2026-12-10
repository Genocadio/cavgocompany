"use client"

import { useState, useMemo } from "react"
import { useRouter } from "next/navigation"
import type { Car } from "@/lib/data"
import { formatSpeed, parseTimestampToDate } from "@/lib/utils"
import SpeedBearingDisplay from "@/components/speed-bearing-display"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { History, MapIcon, Navigation, Search, AlertTriangle, Package } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"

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
  onSelectCar,
  onViewOnMap,
  onViewDetails,
  onViewTrip,
}: {
  cars: Car[]
  /** Recent package count per car id, used to surface package activity on the fleet cards. */
  packageCountsByCarId?: Record<string, number>
  onSelectCar: (car: Car) => void
  onViewOnMap?: (car: Car) => void
  onViewDetails?: (car: Car) => void
  onViewTrip?: (car: Car, trip: Car["currentTrip"]) => void
}) {
  const router = useRouter()
  const [searchQuery, setSearchQuery] = useState("")
  const [filterTripsOnly, setFilterTripsOnly] = useState(false)
  const [filterNoTrips, setFilterNoTrips] = useState(false)

  const filteredCars = useMemo(() => {
    let result = cars

    if (filterTripsOnly) {
      result = result.filter((car) => car.currentTrip)
    }

    if (filterNoTrips) {
      result = result.filter((car) => !car.currentTrip)
    }

    return result
  }, [cars, filterTripsOnly, filterNoTrips])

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
          <div className="flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 shadow-sm">
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
            <Input
              placeholder="Search plate"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-6 w-full border-0 bg-transparent p-0 text-sm shadow-none focus-visible:ring-0 sm:w-52"
            />
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant={filterTripsOnly ? "default" : "outline"}
              size="sm"
              className="rounded-full"
              onClick={() => {
                setFilterTripsOnly((prev) => !prev)
                setFilterNoTrips(false)
              }}
            >
              With trips
            </Button>
            <Button
              variant={filterNoTrips ? "default" : "outline"}
              size="sm"
              className="rounded-full"
              onClick={() => {
                setFilterNoTrips((prev) => !prev)
                setFilterTripsOnly(false)
              }}
            >
              No trips
            </Button>
          </div>
        </div>

        <p className="mb-3 px-1 text-xs text-muted-foreground">
          {sortedCars.length} vehicle{sortedCars.length === 1 ? "" : "s"}
        </p>

        {/* Cars Grid */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {sortedCars.map((car) => (
          <Card
            key={car.id}
            className={`group transition-all cursor-pointer bg-card/50 ${
              matchingCarIds.has(car.id)
                ? "border-primary border-2 bg-primary/5 ring-2 ring-primary/20"
                : "hover:border-primary/50"
            }`}
            onClick={() => router.push(`/car/${car.id}`)}
          >
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-xl font-bold font-mono">{car.plateNumber}</CardTitle>
              {(() => {
                const supportsPackages = (car.serviceType ?? "PASSENGER_CARGO") !== "PASSENGER"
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
            </CardHeader>
            <CardContent>
              {/* GPS Warning or Timestamp */}
              {!car.gpsTimestamp ? (
                <div className="mb-3 p-2 rounded-md bg-amber-500/10 border border-amber-500/20 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-500 flex-shrink-0" />
                  <p className="text-xs text-amber-600 dark:text-amber-400 font-medium">No GPS data sent</p>
                </div>
              ) : (
                <div 
                  className="mb-3 p-2 rounded-md bg-emerald-500/10 border border-emerald-500/20 flex items-center gap-2 group/gps relative"
                  title={`GPS data received: ${formatTimestamp(car.gpsTimestamp)}`}
                >
                  <Navigation className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                  <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                    GPS active • {formatTimestamp(car.gpsTimestamp)}
                  </p>
                </div>
              )}

              <SpeedBearingDisplay
                speed={car.speed}
                bearing={car.bearing}
                position={car.position}
                className="mt-2"
              />

              {car.currentTrip ? (
                <div
                  onClick={(e) => {
                    e.stopPropagation()
                    onViewTrip?.(car, car.currentTrip)
                  }}
                  className="mt-6 p-4 rounded-lg bg-emerald-500/10 border border-emerald-500/20 cursor-pointer hover:bg-emerald-500/15 transition-colors"
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-emerald-500 uppercase">Current Trip</span>
                    <Navigation className="w-4 h-4 text-emerald-500" />
                  </div>
                  <p className="text-sm font-medium truncate">
                    {(car.currentTrip.originName || 'Origin')} → {car.currentTrip.destinationName || 'Destination'}
                  </p>
                  {(() => {
                    const status = (car.currentTrip?.status || '').toLowerCase()
                    const isScheduled = status.includes('scheduled') || status.includes('created')
                    const isInProgress = status.includes('in_progress')

                    if (isScheduled) {
                      return (
                        <div className="mt-2 text-xs text-muted-foreground space-y-0.5">
                          <div className="font-semibold">Departure Time</div>
                          <div>{formatDateTime(car.currentTrip.createdAt) || 'Not set'}</div>
                        </div>
                      )
                    }

                    if (isInProgress) {
                      // Show remaining distance to the first unpassed destination (sorted by index)
                      const sortedStops = car.currentTrip.destinations
                        ? [...car.currentTrip.destinations].sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
                        : []

                      const isStopPassed = (d: any) => {
                        if (d == null) return false
                        return d.isPassed === true || d.isPassed === 'true'
                      }

                      const firstUnpassed = sortedStops.find((d) => !isStopPassed(d)) || sortedStops.at(-1)
                      const upcomingStop = firstUnpassed
                      const remainingMeters = upcomingStop?.remainingDistance ?? null
                      const label = upcomingStop?.addres || car.currentTrip.destinationName || 'En route'

                      // Debug log to mirror trip details logic
                      console.log('[CarManagement] remaining distance calc', {
                        carId: car.id,
                        tripId: car.currentTrip.id,
                        destinations: sortedStops.map((d) => ({ id: d.id, idx: d.index, passed: isStopPassed(d), remaining: d.remainingDistance, addres: d.addres })),
                        upcomingStop: upcomingStop ? { id: upcomingStop.id, addres: upcomingStop.addres, remaining: upcomingStop.remainingDistance } : null,
                      })

                      return (
                        <div className="mt-2 text-xs text-muted-foreground space-y-0.5">
                          <div className="font-semibold text-emerald-600">Remaining</div>
                          <div>
                            {remainingMeters != null ? formatKm(remainingMeters / 1000) : '—'}
                            {label ? ` to ${label}` : ''}
                          </div>
                        </div>
                      )
                    }

                    return null
                  })()}
                </div>
              ) : (
                <div className="mt-6 p-4 rounded-lg bg-secondary/50 border border-border">
                  <p className="text-sm text-muted-foreground flex items-center gap-2">
                    <History className="w-4 h-4" />
                    No active trip
                  </p>
                </div>
              )}

              <div className="mt-4 space-y-2">
                <button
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
                  className="w-full bg-primary text-primary-foreground py-2 rounded-md text-sm font-medium hover:bg-primary/90 transition-colors flex items-center justify-center gap-2 disabled:bg-muted disabled:text-muted-foreground disabled:cursor-not-allowed"
                >
                  <MapIcon className="w-4 h-4" />
                  View on Map
                </button>
              </div>
            </CardContent>
          </Card>
        ))}
        </div>
      </div>
    </div>
  )
}
