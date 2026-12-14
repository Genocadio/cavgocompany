"use client"

import { useState, useEffect, useCallback, useRef, useMemo } from "react"
import { Skeleton } from "@/components/ui/skeleton"
import { type Car } from "@/lib/data"
import MapView from "@/components/map-view"
import CarManagement from "@/components/car-management"
import AppHeader from "@/components/app-header"
import CarDetails from "@/components/car-details"
import { AddVehicleDialog } from "@/components/add-vehicle-dialog"
import TripDetailsDialog from "@/components/trip-details-dialog"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import { ChevronRight, LayoutDashboard } from "lucide-react"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import CarIcon from "@/components/car-icon"
import { VehicleTypeIcon } from "@/components/vehicle-type-icon"
import { useCompanyCars, type CarWithTripId } from "@/hooks/use-company-cars"
import { useTripDetails } from "@/hooks/use-trip-details"
import { useToast } from "@/hooks/use-toast"
import { useActiveCompanyTrips } from "@/hooks/use-active-company-trips"
import { ALL_PACKAGE_STATUSES, useCompanyPackages } from "@/hooks/use-company-packages"
import {
  applyLiveTripsToCars,
  applyTripOverrides,
  type TripViewOverride,
} from "@/hooks/use-trip-subscriptions-manager"
import { formatSpeed, reverseGeocode } from "@/lib/utils"
import { useAuth } from "@/context/auth-context"
import { navigationUnavailableNotice } from "@/lib/trip-availability"

export default function CompanyDashboard({
  companyId,
  companyName,
  companyCode,
}: {
  companyId: number
  companyName?: string | null
  /** Needed only when a super admin adds a vehicle. */
  companyCode?: string | null
}) {
  const { user, isSuperAdmin } = useAuth()
  const canAddVehicle = isSuperAdmin || user?.companyUserRole?.toUpperCase() === "ADMIN"
  const [addVehicleOpen, setAddVehicleOpen] = useState(false)
  const { cars: fetchedCars, isLoading: carsLoading, error: carsError, refetch: refetchCars } = useCompanyCars({ companyId })
  const { trips: liveTrips, isReady: liveTripsReady } = useActiveCompanyTrips(companyId)

  // Single authoritative car list: fetched cars + live trip overlay. New trips
  // appear without waiting for the next carsByCompany refetch.
  const cars = useMemo(
    () => applyLiveTripsToCars(fetchedCars, liveTrips, liveTripsReady),
    [fetchedCars, liveTrips, liveTripsReady]
  )

  const [pkgEndDate] = useState(() => {
    const d = new Date()
    const year = d.getFullYear()
    const month = String(d.getMonth() + 1).padStart(2, "0")
    const day = String(d.getDate()).padStart(2, "0")
    return `${year}-${month}-${day}`
  })
  const [pkgStartDate] = useState(() => {
    const d = new Date()
    d.setDate(d.getDate() - 30)
    const year = d.getFullYear()
    const month = String(d.getMonth() + 1).padStart(2, "0")
    const day = String(d.getDate()).padStart(2, "0")
    return `${year}-${month}-${day}`
  })
  // Passenger-only fleets never carry packages, so skip the request entirely.
  const hasPackageCapableCars = useMemo(
    () => fetchedCars.some((car) => (car.serviceType ?? "PASSENGER_CARGO") !== "PASSENGER"),
    [fetchedCars]
  )
  const { data: packageActivity } = useCompanyPackages({
    companyId,
    startDate: pkgStartDate,
    endDate: pkgEndDate,
    statuses: [...ALL_PACKAGE_STATUSES],
    enabled: !!companyId && hasPackageCapableCars,
  })
  const packageCountsByCarId = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const group of packageActivity.groups) {
      if (!group.carId) continue
      counts[group.carId] = (counts[group.carId] ?? 0) + group.packageCount
    }
    return counts
  }, [packageActivity])
  const packageCountsByTripId = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const group of packageActivity.groups) {
      if (!group.tripId) continue
      counts[group.tripId] = (counts[group.tripId] ?? 0) + group.packageCount
    }
    return counts
  }, [packageActivity])

  const [tripOverrides, setTripOverrides] = useState<Map<string, TripViewOverride>>(new Map())
  const carsView = useMemo(
    () => applyTripOverrides(cars, tripOverrides),
    [cars, tripOverrides]
  )

  const [selectedCar, setSelectedCar] = useState<Car | null>(null)
  const [mapFocusId, setMapFocusId] = useState<string | undefined>(undefined)
  const [activeTab, setActiveTab] = useState<"management" | "map">("management")
  const [viewingCarDetails, setViewingCarDetails] = useState<Car | null>(null)
  const [viewingTripCar, setViewingTripCar] = useState<Car | null>(null)
  const [viewingTrip, setViewingTrip] = useState<Car["currentTrip"] | null>(null)
  const [speedLocation, setSpeedLocation] = useState<string | null>(null)
  const [isLoadingSpeedLocation, setIsLoadingSpeedLocation] = useState(false)
  const speedHoverTimerRef = useRef<NodeJS.Timeout | null>(null)
  const hasLoadedSpeedLocationRef = useRef(false)
  const { toast } = useToast()
  const { refetchById: fetchTripById } = useTripDetails({ tripId: undefined, enabled: false })

  const tripDataToOverride = useCallback((tripData: any): TripViewOverride | null => {
    if (!tripData?.id) return null
    const destinations: any[] = tripData.destinations ?? []
    const finalDestination = destinations[destinations.length - 1]
    const override: TripViewOverride = {
      id: tripData.id,
      ...(tripData.status ? { status: tripData.status } : {}),
      ...(tripData.createdAt ? { createdAt: tripData.createdAt } : {}),
      ...(tripData.totalDistance
        ? { totalDistanceKm: Math.round((tripData.totalDistance / 1000) * 10) / 10 }
        : {}),
      ...(tripData.origin?.addres ? { originName: tripData.origin.addres } : {}),
      ...(finalDestination?.addres ? { destinationName: finalDestination.addres } : {}),
    }
    if (destinations.length) {
      override.destinations = destinations.map((d) => ({
        id: String(d.id ?? Math.random().toString(36).slice(2)),
        addres: d.addres,
        remainingDistance: d.remainingDistance,
        isPassed: d.isPassed === true || d.isPassed === "true",
        index: d.index,
      }))
      override.nextStopName = destinations.find((d) => !(d.isPassed === true || d.isPassed === "true"))?.addres
        || finalDestination?.addres
    }
    return override
  }, [])

  const setTripOverride = useCallback((override: TripViewOverride) => {
    setTripOverrides((prev) => {
      const next = new Map(prev)
      next.set(String(override.id), { ...next.get(String(override.id)), ...override })
      return next
    })
  }, [])

  const handleFocusedCarTripUpdate = useCallback((_carId: string, tripData: any) => {
    const override = tripDataToOverride(tripData)
    if (override) setTripOverride(override)
  }, [tripDataToOverride, setTripOverride])

  useEffect(() => {
    if (!companyId) return
    refetchCars().catch((err) => console.error('[FleetDashboard] background refetch error', err))
    const interval = setInterval(() => {
      refetchCars().catch((err) => console.error('[FleetDashboard] background refetch error', err))
    }, 60000)
    return () => clearInterval(interval)
  }, [companyId, refetchCars])

  const handleTripUpdate = useCallback((tripData: any) => {
    const override = tripDataToOverride(tripData)
    if (!override) return
    setViewingTripCar((prev) =>
      prev && String(prev.currentTrip?.id) === String(tripData.id)
        ? { ...prev, currentTrip: { ...prev.currentTrip, ...override } as NonNullable<Car["currentTrip"]> }
        : prev
    )
    setViewingTrip((prev) =>
      prev && String(prev.id) === String(tripData.id)
        ? { ...prev, ...override }
        : prev
    )
    setTripOverride(override)
  }, [tripDataToOverride, setTripOverride])

  const toggleView = () => {
    setActiveTab((prev) => {
      const newTab = prev === "management" ? "map" : "management"
      if (newTab === "management") setMapFocusId(undefined)
      return newTab
    })
  }

  const handleViewOnMap = async (car: Car) => {
    const hasLocation = !!car.position && car.position[0] !== 0 && car.position[1] !== 0
    const activeTripId = (car as unknown as CarWithTripId)?.activeTripId
    const hasActiveTrip = !!car.currentTrip || !!activeTripId
    if (!hasLocation && !hasActiveTrip) {
      toast({ title: "Cannot view on map", description: "No location or active trip available for this car." })
      return
    }
    if (hasLocation && !hasActiveTrip) { setMapFocusId(car.id); setActiveTab("map"); return }
    if (!hasLocation && hasActiveTrip && activeTripId) {
      const data = await fetchTripById(activeTripId)
      if (!data) { toast(navigationUnavailableNotice(car.currentTrip?.status)); return }
      setMapFocusId(car.id); setActiveTab("map"); return
    }
    if (hasLocation && hasActiveTrip && activeTripId) {
      const data = await fetchTripById(activeTripId)
      if (!data) toast(navigationUnavailableNotice(car.currentTrip?.status))
      setMapFocusId(car.id); setActiveTab("map")
    }
  }

  const handleViewDetails = (car: Car) => setViewingCarDetails(car)
  const handleViewTrip = (car: Car, trip: Car["currentTrip"]) => { if (trip) { setViewingTripCar(car); setViewingTrip(trip) } }
  const handleViewTripOnMap = async (car: Car) => {
    const activeTripId = (car as unknown as CarWithTripId)?.activeTripId
    if (!activeTripId) { toast({ title: "No active trip", description: "This car doesn't have an active trip." }); return }
    const data = await fetchTripById(activeTripId)
    const hasLocation = !!car.position && car.position[0] !== 0 && car.position[1] !== 0
    if (!data && !hasLocation) { toast(navigationUnavailableNotice(car.currentTrip?.status)); return }
    if (!data) toast(navigationUnavailableNotice(car.currentTrip?.status))
    setViewingTrip(null); setViewingTripCar(null); setMapFocusId(car.id); setActiveTab("map")
  }

  return (
    <main className="flex h-screen w-full bg-background flex-col">
      <div className="flex-1 flex flex-col overflow-hidden">
        {activeTab !== "map" && (
          <AppHeader
            activeTab={activeTab}
            onToggleView={toggleView}
            showViewSwitcher={true}
            title={companyName || undefined}
          />
        )}

        <div className="flex-1 overflow-hidden relative">
          {viewingCarDetails ? (
            <CarDetails car={viewingCarDetails} onBack={() => setViewingCarDetails(null)} />
          ) : carsError ? (
            <div className="p-6">
              <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
                {carsError}
              </div>
            </div>
          ) : carsLoading && fetchedCars.length === 0 ? (
            <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-36 w-full rounded-2xl" />
              ))}
            </div>
          ) : (
            <Tabs value={activeTab} className="h-full">
              <TabsContent value="management" className="m-0 h-full">
                <CarManagement
                  cars={carsView}
                  packageCountsByCarId={packageCountsByCarId}
                  packageCountsByTripId={packageCountsByTripId}
                  onAddVehicle={canAddVehicle ? () => setAddVehicleOpen(true) : undefined}
                  onSelectCar={(car) => setSelectedCar(car)}
                  onViewOnMap={handleViewOnMap}
                  onViewDetails={handleViewDetails}
                  onViewTrip={handleViewTrip}
                />
              </TabsContent>
              <TabsContent value="map" className="relative m-0 h-full">
                {/* Floating pill replaces the top bar so the map fills the screen. */}
                <div className="pointer-events-none absolute left-3 top-3 z-[1200] flex max-w-[calc(100%-1.5rem)] items-center gap-2">
                  <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-border bg-card/90 py-1.5 pl-1.5 pr-3 shadow-lg backdrop-blur-xl">
                    <button
                      onClick={toggleView}
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground"
                      aria-label="Back to fleet list"
                    >
                      <LayoutDashboard className="h-4 w-4" />
                    </button>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold leading-tight">{companyName || "Fleet"}</p>
                      <p className="text-[10px] leading-tight text-muted-foreground">
                        {carsView.length} vehicle{carsView.length === 1 ? "" : "s"}
                      </p>
                    </div>
                  </div>
                </div>
                <MapView
                  cars={carsView}
                  focusedCarId={mapFocusId}
                  onFocusCar={setMapFocusId}
                  onFocusedCarTripUpdate={handleFocusedCarTripUpdate}
                />
              </TabsContent>
            </Tabs>
          )}
        </div>
      </div>

      <Dialog open={!!selectedCar} onOpenChange={() => setSelectedCar(null)}>
        <DialogContent className="sm:max-w-[600px] bg-card border-border">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-3 text-2xl">
              <div className="p-2 bg-primary/20 rounded-lg">
                <VehicleTypeIcon type={selectedCar?.vehicleType} className="h-5 w-5 text-primary" />
              </div>
              {selectedCar?.plateNumber}
            </DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-4 mt-4">
            <div className="p-4 bg-muted/50 rounded-xl border border-border">
              <p className="text-xs text-muted-foreground uppercase font-bold mb-1">Status</p>
              <p className="text-lg font-semibold capitalize">{selectedCar?.status}</p>
            </div>
            <div
              className="p-4 bg-muted/50 rounded-xl border border-border"
              onMouseEnter={() => {
                if (!selectedCar?.position || hasLoadedSpeedLocationRef.current) return
                speedHoverTimerRef.current = setTimeout(async () => {
                  setIsLoadingSpeedLocation(true)
                  const locationName = await reverseGeocode(selectedCar.position[0], selectedCar.position[1])
                  setSpeedLocation(locationName)
                  setIsLoadingSpeedLocation(false)
                  hasLoadedSpeedLocationRef.current = true
                }, 3000)
              }}
              onMouseLeave={() => { if (speedHoverTimerRef.current) { clearTimeout(speedHoverTimerRef.current); speedHoverTimerRef.current = null } }}
            >
              <p className="text-xs text-muted-foreground uppercase font-bold mb-1">Live Speed</p>
              <p className="text-lg font-semibold">{selectedCar ? formatSpeed(selectedCar.speed) : 0} km/h</p>
              {(isLoadingSpeedLocation || speedLocation) && (
                <p className="text-xs text-muted-foreground mt-1 italic">{isLoadingSpeedLocation ? "Loading location..." : speedLocation}</p>
              )}
            </div>
          </div>
          <div className="mt-6">
            <h3 className="text-sm font-bold uppercase text-muted-foreground mb-3 px-1">Trip History</h3>
            <div className="space-y-2">
              {selectedCar?.tripHistory.length ? (
                selectedCar.tripHistory.map((trip) => (
                  <div key={trip.id} className="p-4 bg-secondary/30 rounded-lg border border-border flex items-center justify-between">
                    <div>
                      <p className="font-medium">{trip.destinationName}</p>
                      <p className="text-xs text-muted-foreground">{trip.distanceKm} km trip • Completed</p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-muted-foreground" />
                  </div>
                ))
              ) : (
                <p className="text-sm text-center py-8 text-muted-foreground bg-secondary/20 rounded-lg">No previous trips recorded</p>
              )}
            </div>
          </div>
          <div className="mt-4 pt-4 border-t flex justify-end gap-3">
            <button onClick={() => setSelectedCar(null)} className="px-4 py-2 bg-secondary rounded-md text-sm font-medium hover:bg-secondary/80">Close</button>
            <button
              disabled={selectedCar ? (!selectedCar.position || selectedCar.position[0] === 0 || selectedCar.position[1] === 0) && !selectedCar.currentTrip : false}
              onClick={async () => { if (selectedCar) { await handleViewOnMap(selectedCar); setSelectedCar(null) } }}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm font-medium hover:bg-primary/90"
            >
              View on Map
            </button>
          </div>
        </DialogContent>
      </Dialog>

      <AddVehicleDialog
        open={addVehicleOpen}
        onOpenChange={setAddVehicleOpen}
        companyCode={companyCode}
        companyName={companyName}
        onCreated={refetchCars}
      />

      <TripDetailsDialog
        open={!!viewingTrip && !!viewingTripCar}
        onOpenChange={(open) => { if (!open) { setViewingTrip(null); setViewingTripCar(null) } }}
        car={viewingTripCar || undefined}
        onViewTripOnMap={handleViewTripOnMap}
        onTripUpdate={handleTripUpdate}
      />
    </main>
  )
}
