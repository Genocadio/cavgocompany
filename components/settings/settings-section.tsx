"use client"

import type { ReactNode } from "react"
import type { LucideIcon } from "lucide-react"
import { Check, Loader2, Pencil, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

/**
 * One settings block. Values are read-only until the user presses Edit, so a
 * page never looks like a form before someone wants to change it.
 */
export function SettingsSection({
  icon: Icon,
  title,
  hint,
  children,
  canEdit = false,
  editing = false,
  saving = false,
  onEdit,
  onSave,
  onCancel,
}: {
  icon: LucideIcon
  title: string
  /** One short line, only when the user needs it. */
  hint?: string
  children: ReactNode
  canEdit?: boolean
  editing?: boolean
  saving?: boolean
  onEdit?: () => void
  onSave?: () => void
  onCancel?: () => void
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-3 pb-2">
        <div className="flex min-w-0 items-baseline gap-2">
          <Icon className="h-4 w-4 shrink-0 self-center text-primary" />
          <CardTitle className="truncate text-base">{title}</CardTitle>
          {hint ? (
            <span className="hidden truncate text-xs text-muted-foreground sm:inline">{hint}</span>
          ) : null}
        </div>
        {canEdit ? (
          editing ? (
            <div className="flex shrink-0 items-center gap-2">
              <Button size="sm" variant="ghost" onClick={onCancel} disabled={saving}>
                <X />
                Cancel
              </Button>
              <Button size="sm" onClick={onSave} disabled={saving}>
                {saving ? <Loader2 className="animate-spin" /> : <Check />}
                Save
              </Button>
            </div>
          ) : (
            <Button size="sm" variant="outline" className="shrink-0" onClick={onEdit}>
              <Pencil />
              Edit
            </Button>
          )
        ) : null}
      </CardHeader>
      <CardContent className={editing ? "" : "pt-1"}>{children}</CardContent>
    </Card>
  )
}

/** Icon first, then the label, then the value. */
export function SettingsRow({
  icon: Icon,
  label,
  value,
}: {
  icon: LucideIcon
  label: string
  value?: ReactNode
}) {
  return (
    <div className="flex min-w-0 items-start gap-3 py-2">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0">
        <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
        <p className="truncate text-sm font-medium">{value || "—"}</p>
      </div>
    </div>
  )
}
