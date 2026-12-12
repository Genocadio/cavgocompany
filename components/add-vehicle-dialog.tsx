"use client"

import { useState } from "react"
import { Loader2, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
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
import { useToast } from "@/hooks/use-toast"
import { managementApi } from "@/lib/user-management"
import { SERVICE_TYPES, VEHICLE_TYPES, vehicleTypeLabel } from "@/lib/vehicle-options"
import { VehicleTypeIcon } from "@/components/vehicle-type-icon"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

const emptyVehicle = {
  licensePlate: "",
  make: "",
  model: "",
  vehicleType: "BUS",
  serviceType: "PASSENGER_CARGO",
  capacity: "48",
}

function randomDeviceKey(): string {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  let binary = ""
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

/**
 * Adds one vehicle. A super admin must pass the company code; a company user
 * can leave it out and the backend uses their own company.
 */
export function AddVehicleDialog({
  open,
  onOpenChange,
  companyCode,
  companyName,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  companyCode?: string | null
  companyName?: string | null
  onCreated?: () => void | Promise<void>
}) {
  const { toast } = useToast()
  const [form, setForm] = useState(emptyVehicle)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const reset = () => {
    setForm(emptyVehicle)
    setError(null)
  }

  const close = (next: boolean) => {
    if (saving) return
    if (!next) reset()
    onOpenChange(next)
  }

  const submit = async () => {
    if (!form.licensePlate.trim() || !form.make.trim() || !form.model.trim()) {
      setError("Plate, make and model are required.")
      return
    }
    setSaving(true)
    setError(null)
    try {
      const plate = form.licensePlate.trim().toUpperCase()
      const cargoOnly = form.serviceType === "CARGO"
      const created = await managementApi<{ initialPassword?: string }>("/main/vehicles", {
        method: "POST",
        body: JSON.stringify({
          ...(companyCode ? { companyCode } : {}),
          licensePlate: plate,
          make: form.make.trim(),
          model: form.model.trim(),
          vehicleType: cargoOnly ? "TRUCK" : form.vehicleType,
          serviceType: form.serviceType,
          capacity: cargoOnly ? 0 : Number(form.capacity) || 0,
          pubKey: randomDeviceKey(),
          status: "AVAILABLE",
        }),
      })
      reset()
      onOpenChange(false)
      await onCreated?.()
      toast({
        title: "Vehicle added",
        description: created?.initialPassword
          ? `Initial device password: ${created.initialPassword}`
          : `${plate} was added to the fleet.`,
      })
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Could not add the vehicle")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Plus className="h-4 w-4" /> Add vehicle
          </DialogTitle>
          {companyName ? (
            <DialogDescription>New vehicle for {companyName}.</DialogDescription>
          ) : null}
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1 sm:col-span-2">
            <Label htmlFor="vehiclePlate">License plate</Label>
            <Input
              id="vehiclePlate"
              className="font-mono uppercase"
              value={form.licensePlate}
              onChange={(event) => setForm((current) => ({ ...current, licensePlate: event.target.value }))}
              placeholder="RAD 123 A"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="vehicleMake">Make</Label>
            <Input
              id="vehicleMake"
              value={form.make}
              onChange={(event) => setForm((current) => ({ ...current, make: event.target.value }))}
              placeholder="Toyota"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="vehicleModel">Model</Label>
            <Input
              id="vehicleModel"
              value={form.model}
              onChange={(event) => setForm((current) => ({ ...current, model: event.target.value }))}
              placeholder="Coaster"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="vehicleServiceType">Service</Label>
            <select
              id="vehicleServiceType"
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={form.serviceType}
              onChange={(event) =>
                setForm((current) => ({ ...current, serviceType: event.target.value }))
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
            <Select
              value={form.serviceType === "CARGO" ? "TRUCK" : form.vehicleType}
              disabled={form.serviceType === "CARGO"}
              onValueChange={(value) => setForm((current) => ({ ...current, vehicleType: value }))}
            >
              <SelectTrigger id="vehicleType" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {VEHICLE_TYPES.map((type) => (
                  <SelectItem key={type} value={type}>
                    <VehicleTypeIcon type={type} />
                    {vehicleTypeLabel(type)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1 sm:col-span-2">
            <Label htmlFor="vehicleCapacity">
              {form.serviceType === "CARGO" ? "Capacity (kg)" : "Passenger seats"}
            </Label>
            <Input
              id="vehicleCapacity"
              type="number"
              min={0}
              value={form.capacity}
              onChange={(event) => setForm((current) => ({ ...current, capacity: event.target.value }))}
              disabled={form.serviceType === "CARGO"}
            />
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
            {error}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => close(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={saving}>
            {saving ? <Loader2 className="animate-spin" /> : <Plus />}
            Add vehicle
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
