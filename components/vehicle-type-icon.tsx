"use client"

import { Bike, Bus, BusFront, Car, CarFront, Container, Truck, type LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"

/**
 * One icon per vehicle type. Show it before a plate, so the type is clear
 * without reading the type field.
 */
const VEHICLE_TYPE_ICONS: Record<string, LucideIcon> = {
  BUS: Bus,
  MINIBUS: BusFront,
  VAN: Container,
  SUV: Car,
  SEDAN: CarFront,
  TRUCK: Truck,
  MOTORCYCLE: Bike,
}

export function VehicleTypeIcon({ type, className }: { type?: string | null; className?: string }) {
  const Icon = VEHICLE_TYPE_ICONS[(type ?? "").toUpperCase()] ?? CarFront
  return <Icon className={cn("h-4 w-4 shrink-0 text-muted-foreground", className)} aria-hidden />
}
