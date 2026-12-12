"use client"

import {
  Activity,
  Ban,
  CircleCheck,
  CircleHelp,
  CircleSlash,
  Clock,
  Package,
  Route,
  Users,
  Wifi,
  WifiOff,
  Wrench,
  type LucideIcon,
} from "lucide-react"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

type Tone = "success" | "warning" | "danger" | "primary" | "muted"

const TONES: Record<Tone, string> = {
  success: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  warning: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  danger: "bg-destructive/10 text-destructive",
  primary: "bg-primary/10 text-primary",
  muted: "bg-muted text-muted-foreground",
}

/** One round icon chip. The label shows on hover, not as plain text. */
function StateIcon({
  icon: Icon,
  label,
  tone = "muted",
}: {
  icon: LucideIcon
  label: string
  tone?: Tone
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          role="img"
          aria-label={label}
          className={cn(
            "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full",
            TONES[tone],
          )}
        >
          <Icon className="h-4 w-4" />
        </span>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

/** Passengers, cargo, or both. */
export function ServiceTypeIcon({ serviceType }: { serviceType?: string | null }) {
  const value = (serviceType ?? "PASSENGER_CARGO").toUpperCase()

  if (value === "PASSENGER") {
    return <StateIcon icon={Users} label="Passengers only" tone="primary" />
  }
  if (value === "CARGO") {
    return <StateIcon icon={Package} label="Cargo only" tone="primary" />
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          role="img"
          aria-label="Passengers and cargo"
          className={cn(
            "inline-flex h-7 shrink-0 items-center gap-1 rounded-full px-2",
            TONES.primary,
          )}
        >
          <Users className="h-3.5 w-3.5" />
          <Package className="h-3.5 w-3.5" />
        </span>
      </TooltipTrigger>
      <TooltipContent>Passengers and cargo</TooltipContent>
    </Tooltip>
  )
}

const VEHICLE_STATUS: Record<string, { icon: LucideIcon; label: string; tone: Tone }> = {
  AVAILABLE: { icon: CircleCheck, label: "Available", tone: "success" },
  OCCUPIED: { icon: Activity, label: "Occupied by a trip", tone: "primary" },
  MAINTENANCE: { icon: Wrench, label: "Under maintenance", tone: "warning" },
  OUT_OF_SERVICE: { icon: CircleSlash, label: "Out of service", tone: "danger" },
}

export function VehicleStatusIcon({ status }: { status?: string | null }) {
  const entry = VEHICLE_STATUS[(status ?? "").toUpperCase()] ?? {
    icon: CircleHelp,
    label: status || "Status unknown",
    tone: "muted" as Tone,
  }
  return <StateIcon icon={entry.icon} label={entry.label} tone={entry.tone} />
}

/** "IN_PROGRESS" becomes "In progress". */
function humanizeStatus(value?: string | null): string {
  if (!value) return ""
  return value
    .toLowerCase()
    .split(/[\s_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ")
}

/** Trip state: waiting, moving, finished or cancelled. */
export function TripStatusIcon({ status }: { status?: string | null }) {
  const value = (status ?? "").toLowerCase()
  const label = humanizeStatus(status) || "Trip status"

  if (value.includes("cancel")) return <StateIcon icon={CircleSlash} label={label} tone="danger" />
  if (value.includes("complete") || value.includes("done") || value.includes("finish")) {
    return <StateIcon icon={CircleCheck} label={label} tone="success" />
  }
  if (value.includes("progress") || value.includes("ongoing") || value.includes("active") || value.includes("start")) {
    return <StateIcon icon={Route} label={label} tone="primary" />
  }
  if (value.includes("schedule") || value.includes("created") || value.includes("pending") || value.includes("wait")) {
    return <StateIcon icon={Clock} label={label} tone="warning" />
  }
  return <StateIcon icon={CircleHelp} label={label} tone="muted" />
}

const USER_STATUS: Record<string, { icon: LucideIcon; label: string; tone: Tone }> = {
  ACTIVE: { icon: CircleCheck, label: "Active", tone: "success" },
  SUSPENDED: { icon: Ban, label: "Deactivated", tone: "danger" },
  INACTIVE: { icon: CircleSlash, label: "Inactive", tone: "muted" },
  PENDING_VERIFICATION: { icon: Clock, label: "Pending", tone: "warning" },
}

/** User state: active, deactivated, inactive or pending. */
export function UserStatusIcon({ status }: { status?: string | null }) {
  const key = (status ?? "ACTIVE").toUpperCase()
  const entry = USER_STATUS[key] ?? { icon: CircleHelp, label: humanizeStatus(status), tone: "muted" as Tone }
  return <StateIcon icon={entry.icon} label={entry.label} tone={entry.tone} />
}

/** Live connection from the device. */
export function ConnectionIcon({ online }: { online?: boolean }) {
  return online ? (
    <StateIcon icon={Wifi} label="Online" tone="success" />
  ) : (
    <StateIcon icon={WifiOff} label="Offline" tone="muted" />
  )
}
