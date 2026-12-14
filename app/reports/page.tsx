"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { goBack, goHome } from "@/lib/navigation"
import { AlertCircle, ArrowLeft, Filter, Package, Route, X } from "lucide-react"
import AppHeader from "@/components/app-header"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useAuth } from "@/context/auth-context"
import {
  ACTIVE_PACKAGE_STATUSES,
  MOVING_PACKAGE_STATUSES,
  PENDING_PACKAGE_STATUSES,
  countPackagesByTrip,
  useCompanyPackages,
  type CompanyPackage,
  type PackageActivityGroup,
  type PackageCarrierLeg,
} from "@/hooks/use-company-packages"
import { useCompanyTrips, type CompanyTrip } from "@/hooks/use-company-trips"

const activeStatuses = new Set<string>(ACTIVE_PACKAGE_STATUSES)
const pendingStatuses = new Set<string>(PENDING_PACKAGE_STATUSES)
const movingStatuses = new Set<string>(MOVING_PACKAGE_STATUSES)

function localDateString(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

function formatDay(value: string): string {
  const date = new Date(`${value}T00:00:00`)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })
}

/** The label under each heading, so a count always names the days it covers. */
function formatRange(start: string, end: string): string {
  return start === end ? formatDay(start) : `${formatDay(start)} – ${formatDay(end)}`
}

function humanize(value: string): string {
  if (!value) return "—"
  return value
    .split("_")
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(" ")
}

function statusVariant(status: string): "default" | "secondary" | "destructive" {
  const normalized = status.toUpperCase()
  if (normalized === "CANCELLED") return "destructive"
  return activeStatuses.has(normalized) ? "default" : "secondary"
}

function tripVariant(status: CompanyTrip["status"]): "default" | "secondary" | "destructive" {
  if (status === "cancelled") return "destructive"
  if (status === "in_progress") return "default"
  return "secondary"
}

function tripLabel(trip: CompanyTrip): string {
  switch (trip.status) {
    case "in_progress":
      return "In progress"
    case "scheduled":
      // The fleet card calls a scheduled or in-progress trip a "current trip".
      return "Scheduled"
    case "completed":
      return "Completed"
    case "cancelled":
      return "Cancelled"
    default:
      return humanize(trip.rawStatus)
  }
}

function formatCreatedAt(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "—"
  return new Date(ms).toLocaleString()
}

function latestCarrierLeg(legs: PackageCarrierLeg[]): PackageCarrierLeg | null {
  return legs.reduce<PackageCarrierLeg | null>(
    (latest, leg) => (!latest || leg.linkedAt >= latest.linkedAt ? leg : latest),
    null,
  )
}

function TableRowsSkeleton({ columns, rows = 4 }: { columns: number; rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rowIndex) => (
        <TableRow key={rowIndex}>
          {Array.from({ length: columns }).map((_, columnIndex) => (
            <TableCell key={columnIndex}>
              <Skeleton className="h-4 w-20" />
            </TableCell>
          ))}
        </TableRow>
      ))}
    </>
  )
}

function SummaryCard({ title, value, loading }: { title: string; value: number; loading: boolean }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? <Skeleton className="h-9 w-16" /> : <p className="text-3xl font-semibold">{value}</p>}
      </CardContent>
    </Card>
  )
}

type GroupFilter = {
  key: string
  label: string
  tripId?: string | null
  carId?: string | null
  driverId?: string | null
  /** Packages whose trip is missing on the package and on every carrier leg. */
  noTrip?: boolean
}

const NO_TRIP_KEY = "no-trip"
const NO_TRIP_LABEL = "Packages with no trip"

function packageHasNoTrip(pkg: CompanyPackage): boolean {
  return !pkg.tripId && !pkg.carrierLegs.some((leg) => leg.tripId)
}

function groupKey(group: PackageActivityGroup, index: number): string {
  return `${group.tripId || "trip"}:${group.carId || "car"}:${group.driverId || "drv"}:${index}`
}

function groupLabel(group: PackageActivityGroup): string {
  const parts = [
    group.tripId ? `Trip ${group.tripId}` : null,
    group.carId ? `Car ${group.plate || group.carId}` : group.plate ? `Car ${group.plate}` : null,
    group.driverName || (group.driverId ? `Driver ${group.driverId}` : null),
  ].filter(Boolean)
  return parts.length ? parts.join(" · ") : "Unassigned"
}

function packageMatchesGroup(pkg: CompanyPackage, filter: GroupFilter): boolean {
  if (filter.noTrip) return packageHasNoTrip(pkg)
  const hasTrip = filter.tripId ? (pkg.tripId === filter.tripId || pkg.carrierLegs.some((l) => l.tripId === filter.tripId)) : true
  const hasCar = filter.carId ? pkg.carrierLegs.some((l) => l.vehicleId === filter.carId) : true
  const hasDriver = filter.driverId ? pkg.carrierLegs.some((l) => l.driverId === filter.driverId) : true
  return hasTrip && hasCar && hasDriver
}

function PackageRow({ item, plateByTrip }: { item: CompanyPackage; plateByTrip: Map<string, string> }) {
  const leg = latestCarrierLeg(item.carrierLegs)
  const plate = leg?.tripId ? plateByTrip.get(leg.tripId) : leg?.vehicleId || undefined

  return (
    <TableRow key={item.id || item.trackingCode}>
      <TableCell className="font-medium">{item.trackingCode || "—"}</TableCell>
      <TableCell>
        <Badge variant={statusVariant(item.status)}>{humanize(item.status)}</Badge>
      </TableCell>
      <TableCell>{humanize(item.packageOrigin)}</TableCell>
      <TableCell>{humanize(item.deliveryType)}</TableCell>
      <TableCell>{formatCreatedAt(item.createdAt)}</TableCell>
      <TableCell>
        {leg ? (
          <div className="flex flex-col gap-0.5 text-xs">
            <span>{leg.driverId ? `Driver ${leg.driverId}` : "—"}</span>
            <span className="text-muted-foreground">
              Trip {leg.tripId || item.tripId || "—"} · {plate || "—"}
            </span>
          </div>
        ) : (
          <span className="text-muted-foreground">{item.tripId ? `Trip ${item.tripId}` : "—"}</span>
        )}
      </TableCell>
    </TableRow>
  )
}

export default function CompanyReportsPage() {
  const { user, isAuthenticated, isLoading: authLoading, logout } = useAuth()
  const router = useRouter()
  const companyId = user?.isSuperAdmin
    ? (typeof window !== "undefined" ? (window.localStorage.getItem("cavgo:selectedCompanyId") || undefined) : undefined)
    : (user?.companyId ?? undefined)
  // Super admins came from a company dashboard; company users land on /.
  const backHref = user?.isSuperAdmin && companyId ? `/company/${companyId}` : "/"
  const initialEnd = new Date()
  const initialStart = new Date()
  initialStart.setDate(initialEnd.getDate() - 6)
  const [startDate, setStartDate] = useState(localDateString(initialStart))
  const [endDate, setEndDate] = useState(localDateString(initialEnd))
  const [statusMode, setStatusMode] = useState<"active" | "all">("all")
  const [selectedGroup, setSelectedGroup] = useState<GroupFilter | null>(null)

  // "Last 30 days" counts back 30 days, the same window the company dashboard
  // uses, so the two screens agree. Built on each render, so "Today" is right
  // after midnight too.
  const presets = (() => {
    const today = new Date()
    const end = localDateString(today)
    const daysBefore = (days: number) => {
      const date = new Date(today)
      date.setDate(date.getDate() - days)
      return localDateString(date)
    }
    return [
      { key: "today", label: "Today", start: end, end },
      { key: "last7", label: "Last 7 days", start: daysBefore(6), end },
      { key: "last30", label: "Last 30 days", start: daysBefore(30), end },
      { key: "month", label: "This month", start: localDateString(new Date(today.getFullYear(), today.getMonth(), 1)), end },
    ]
  })()

  // Both reports cover the whole range, so the headline counts stay true when
  // the package table below is filtered. The filter only hides rows.
  const packagesResult = useCompanyPackages({ companyId, startDate, endDate })
  const tripsResult = useCompanyTrips({ companyId, startDate, endDate })
  const { data } = packagesResult

  const packageCounts = useMemo(() => {
    let pending = 0
    let moving = 0
    let delivered = 0
    let cancelled = 0
    let noTrip = 0
    for (const item of data.packages) {
      if (packageHasNoTrip(item)) noTrip += 1
      const status = item.status.toUpperCase()
      if (status === "CANCELLED") cancelled += 1
      else if (status === "DELIVERED" || status === "COMPLETED") delivered += 1
      else if (movingStatuses.has(status)) moving += 1
      else if (pendingStatuses.has(status)) pending += 1
    }
    return { pending, moving, delivered, cancelled, noTrip }
  }, [data.packages])

  if (authLoading || !isAuthenticated || !user) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-background">
        <div className="mx-auto w-full max-w-4xl space-y-4 p-4">
          <Skeleton className="h-14 w-full rounded-2xl" />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[0, 1].map((index) => (
              <Skeleton key={index} className="h-32 w-full rounded-2xl" />
            ))}
          </div>
        </div>
      </div>
    )
  }

  if (!companyId) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background p-4">
        <div className="w-full max-w-lg space-y-4 rounded-2xl border border-border bg-card p-6 text-center">
          <h1 className="text-xl font-semibold">
            {user.isSuperAdmin ? "Choose a company" : "Company access required"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {user.isSuperAdmin
              ? "Reports are scoped to one company. Open a company dashboard first, then return to reports."
              : "Your account is signed in, but it does not have an active Cavgo company membership. Ask your company administrator to add or approve your account."}
          </p>
          {user.isSuperAdmin ? (
            <Button onClick={() => goHome(router)}>
              <ArrowLeft className="mr-2 h-4 w-4" /> Choose a company
            </Button>
          ) : (
            <Button onClick={() => void logout()}>Sign out</Button>
          )}
        </div>
      </main>
    )
  }

  const plateByTrip = new Map<string, string>()
  for (const group of data.groups) {
    if (group.tripId && group.plate) plateByTrip.set(group.tripId, group.plate)
  }

  // Groups without a trip get their own line below the table, so the table
  // only lists groups a manager can open.
  const tripGroups = data.groups.filter((group) => group.tripId)

  // A trip can appear in more than one group, so the counts add up.
  const packageCountsByTripId = countPackagesByTrip(data.groups)

  const visiblePackages = selectedGroup
    ? data.packages.filter((pkg) => packageMatchesGroup(pkg, selectedGroup))
    : data.packages
  const filteredPackages =
    statusMode === "active" ? visiblePackages.filter((pkg) => activeStatuses.has(pkg.status.toUpperCase())) : visiblePackages

  const applyRange = (start: string, end: string) => {
    setStartDate(start)
    setEndDate(end)
  }

  const rangeLabel = formatRange(startDate, endDate)
  const presetKey = presets.find((preset) => preset.start === startDate && preset.end === endDate)?.key

  return (
    <main className="min-h-screen bg-background">
      <AppHeader showViewSwitcher={false} />
      <div className="mx-auto max-w-5xl space-y-5 p-4 pb-16 sm:p-6">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" size="icon" className="rounded-full" aria-label="Back" title="Back" onClick={() => goBack(router, backHref)}>
            <ArrowLeft />
          </Button>
          <div className="min-w-0 flex-1">
            <h1 className="flex items-center gap-2 text-2xl font-semibold">
              <Filter className="h-5 w-5" />
              Reports
            </h1>
            <p className="text-sm text-muted-foreground">Trip and package counts for one company and one period.</p>
          </div>
        </div>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base"><Filter className="h-4 w-4" /> Period</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Start date</label>
                <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-[170px]" />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">End date</label>
                <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-[170px]" />
              </div>
              <div className="flex flex-wrap gap-2">
                {presets.map((preset) => (
                  <Button
                    key={preset.key}
                    type="button"
                    variant={presetKey === preset.key ? "default" : "outline"}
                    size="sm"
                    onClick={() => applyRange(preset.start, preset.end)}
                  >
                    {preset.label}
                  </Button>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        {(tripsResult.error || packagesResult.error) && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Could not load the reports</AlertTitle>
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              <span>{tripsResult.error || packagesResult.error}</span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  void tripsResult.refetch()
                  void packagesResult.refetch()
                }}
              >
                Retry
              </Button>
            </AlertDescription>
          </Alert>
        )}

        <section className="space-y-3">
          <h2 className="flex flex-wrap items-baseline gap-2 text-lg font-semibold">
            <span className="inline-flex items-center gap-2"><Route className="h-4 w-4" /> Trips</span>
            <span className="text-sm font-normal text-muted-foreground">{rangeLabel}</span>
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <SummaryCard title="Total trips" value={tripsResult.counts.total} loading={tripsResult.loading} />
            <SummaryCard title="In progress" value={tripsResult.counts.active} loading={tripsResult.loading} />
            <SummaryCard title="Scheduled" value={tripsResult.counts.pending} loading={tripsResult.loading} />
            <SummaryCard title="Completed" value={tripsResult.counts.completed} loading={tripsResult.loading} />
            <SummaryCard title="Cancelled" value={tripsResult.counts.cancelled} loading={tripsResult.loading} />
          </div>
          <Card className="overflow-hidden">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Trips in this period</CardTitle>
            </CardHeader>
            <CardContent className="px-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Trip</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Car (plate)</TableHead>
                    <TableHead>Driver</TableHead>
                    <TableHead>Started</TableHead>
                    <TableHead>Packages</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tripsResult.loading ? (
                    <TableRowsSkeleton columns={6} />
                  ) : tripsResult.trips.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="py-8 text-center text-sm text-muted-foreground">
                        No trips started in this period.
                      </TableCell>
                    </TableRow>
                  ) : (
                    tripsResult.trips.map((trip) => (
                      <TableRow key={trip.id}>
                        <TableCell className="font-medium">{trip.id}</TableCell>
                        <TableCell>
                          <Badge variant={tripVariant(trip.status)}>{tripLabel(trip)}</Badge>
                        </TableCell>
                        <TableCell>
                          {trip.carId ? (
                            <Link href={`/car/${encodeURIComponent(trip.carId)}`} className="text-primary underline-offset-4 hover:underline">
                              {trip.plate || trip.carId}
                            </Link>
                          ) : (
                            "—"
                          )}
                        </TableCell>
                        <TableCell>{trip.driverName || "—"}</TableCell>
                        <TableCell>{formatCreatedAt(trip.createdAt)}</TableCell>
                        <TableCell>{packageCountsByTripId.get(trip.id) ?? 0}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </section>

        <section className="space-y-3">
          <h2 className="flex flex-wrap items-baseline gap-2 text-lg font-semibold">
            <span className="inline-flex items-center gap-2"><Package className="h-4 w-4" /> Packages</span>
            <span className="text-sm font-normal text-muted-foreground">{rangeLabel}</span>
          </h2>
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <SummaryCard title="Total packages" value={data.totalPackages} loading={packagesResult.loading} />
            <SummaryCard title="Pending" value={packageCounts.pending} loading={packagesResult.loading} />
            <SummaryCard title="Moving" value={packageCounts.moving} loading={packagesResult.loading} />
            <SummaryCard title="Delivered" value={packageCounts.delivered} loading={packagesResult.loading} />
            <SummaryCard title="Cancelled" value={packageCounts.cancelled} loading={packagesResult.loading} />
            <SummaryCard title="No trip" value={packageCounts.noTrip} loading={packagesResult.loading} />
          </div>

          <Card className="overflow-hidden">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">By trip / car / driver</CardTitle>
              <p className="text-sm text-muted-foreground">Click a group to filter the package list.</p>
            </CardHeader>
            <CardContent className="px-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Trip</TableHead>
                    <TableHead>Car (plate)</TableHead>
                    <TableHead>Driver</TableHead>
                    <TableHead>Packages</TableHead>
                    <TableHead className="w-[120px]">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {packagesResult.loading ? (
                    <TableRowsSkeleton columns={5} />
                  ) : tripGroups.length === 0 && packageCounts.noTrip === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="py-8 text-center text-sm text-muted-foreground">
                        No package groups found for this period.
                      </TableCell>
                    </TableRow>
                  ) : (
                    tripGroups.map((group, index) => {
                      const key = groupKey(group, index)
                      const isSelected = selectedGroup?.key === key
                      const carHref = group.carId ? `/car/${encodeURIComponent(group.carId)}` : null
                      const filter: GroupFilter = {
                        key,
                        label: groupLabel(group),
                        tripId: group.tripId,
                        carId: group.carId,
                        driverId: group.driverId,
                      }
                      return (
                        <TableRow
                          key={key}
                          className={isSelected ? "bg-primary/5" : "cursor-pointer hover:bg-muted/40"}
                          onClick={() => setSelectedGroup(isSelected ? null : filter)}
                        >
                          <TableCell className="font-medium">{group.tripId || "—"}</TableCell>
                          <TableCell>{group.plate || group.carId || "—"}</TableCell>
                          <TableCell>{group.driverName || (group.driverId ? `Driver ${group.driverId}` : "—")}</TableCell>
                          <TableCell>{group.packageCount}</TableCell>
                          <TableCell onClick={(e) => e.stopPropagation()}>
                            {carHref ? (
                              <Link href={carHref} className="text-sm text-primary underline-offset-4 hover:underline">
                                View car
                              </Link>
                            ) : (
                              <span className="text-sm text-muted-foreground">—</span>
                            )}
                          </TableCell>
                        </TableRow>
                      )
                    })
                  )}
                  {!packagesResult.loading && packageCounts.noTrip > 0 && (
                    <TableRow
                      className={
                        selectedGroup?.key === NO_TRIP_KEY
                          ? "cursor-pointer bg-primary/5"
                          : "cursor-pointer bg-muted/30 hover:bg-muted/50"
                      }
                      onClick={() =>
                        setSelectedGroup(
                          selectedGroup?.key === NO_TRIP_KEY
                            ? null
                            : { key: NO_TRIP_KEY, label: NO_TRIP_LABEL, noTrip: true },
                        )
                      }
                    >
                      <TableCell className="font-medium">
                        <span className="inline-flex items-center gap-2">
                          <AlertCircle className="h-3.5 w-3.5 text-amber-500" />
                          No trip
                        </span>
                      </TableCell>
                      <TableCell>—</TableCell>
                      <TableCell>—</TableCell>
                      <TableCell>{packageCounts.noTrip}</TableCell>
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <span className="text-sm text-muted-foreground">Show</span>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 pb-3">
              <CardTitle className="text-base">
                Packages {selectedGroup ? `(${filteredPackages.length} filtered)` : `(${filteredPackages.length})`}
              </CardTitle>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant={statusMode === "active" ? "default" : "outline"} size="sm" onClick={() => setStatusMode("active")}>
                  In progress
                </Button>
                <Button type="button" variant={statusMode === "all" ? "default" : "outline"} size="sm" onClick={() => setStatusMode("all")}>
                  All statuses
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 px-0">
              {selectedGroup && (
                <div className="mx-4 flex flex-wrap items-center gap-2 rounded-full border border-border bg-muted/30 px-3 py-1.5 text-sm sm:mx-6">
                  <span className="text-muted-foreground">Filtered to:</span>
                  <span className="font-medium">{selectedGroup.label}</span>
                  <Button type="button" variant="ghost" size="sm" className="h-7 px-2" onClick={() => setSelectedGroup(null)}>
                    <X className="mr-1 h-3.5 w-3.5" /> Clear
                  </Button>
                </div>
              )}
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tracking code</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Origin</TableHead>
                    <TableHead>Delivery type</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead>Latest carrier leg</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {packagesResult.loading ? (
                    <TableRowsSkeleton columns={6} />
                  ) : filteredPackages.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="py-8 text-center text-sm text-muted-foreground">
                        No packages found for this view.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredPackages.map((item) => (
                      <PackageRow key={item.id || item.trackingCode} item={item} plateByTrip={plateByTrip} />
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </section>
      </div>
    </main>
  )
}
