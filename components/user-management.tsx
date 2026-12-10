"use client"

import { useEffect, useMemo, useState } from "react"
import {
  Ban,
  CarFront,
  Check,
  Loader2,
  Mail,
  Phone,
  RotateCcw,
  ShieldCheck,
  Trash2,
  UserCog,
  UserRound,
  Users,
  X,
} from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"
import {
  assignableRolesFor,
  displayName,
  initials,
  managementApi,
  normalizeRole,
  roleLabel,
  roleRank,
  statusVariant,
  type AdminRequest,
  type CompanyRequest,
  type CompanyRole,
  type CompanyStaff,
  type PerformManagementAction,
} from "@/lib/user-management"

interface UserManagementPanelProps {
  companyId: number
  staff: CompanyStaff[]
  accessRequests: CompanyRequest[]
  adminRequests: AdminRequest[]
  loading: boolean
  busy: string | null
  isSuperAdmin: boolean
  /** Role of the signed-in company user (ignored for super admins). */
  viewerRole?: string | null
  currentUserId?: number
  performAction: PerformManagementAction
  initialTab?: "approvals" | "existing"
}

function isActive(status?: string) {
  return (status ?? "ACTIVE").toUpperCase() === "ACTIVE"
}

function statusLabel(status?: string) {
  const value = (status ?? "ACTIVE").toUpperCase()
  if (value === "ACTIVE") return "Active"
  if (value === "SUSPENDED") return "Deactivated"
  if (value === "INACTIVE") return "Inactive"
  if (value === "PENDING_VERIFICATION") return "Pending"
  return value
}

export function UserManagementPanel({
  companyId,
  staff,
  accessRequests,
  adminRequests,
  loading,
  busy,
  isSuperAdmin,
  viewerRole,
  currentUserId,
  performAction,
  initialTab,
}: UserManagementPanelProps) {
  const pendingCount = accessRequests.length + adminRequests.length
  const [tab, setTab] = useState<"approvals" | "existing">(
    initialTab ?? (pendingCount > 0 ? "approvals" : "existing"),
  )
  const [tabTouched, setTabTouched] = useState(false)
  const [managedId, setManagedId] = useState<number | null>(null)
  const [roleDraft, setRoleDraft] = useState<CompanyRole>("WORKER")
  const [confirmingRevoke, setConfirmingRevoke] = useState(false)

  // Land on the most useful tab once data is available, unless the user
  // already picked one.
  useEffect(() => {
    if (tabTouched) return
    setTab(pendingCount > 0 ? "approvals" : "existing")
  }, [pendingCount, tabTouched])

  const managedMember = useMemo(
    () => staff.find((member) => member.id === managedId) ?? null,
    [staff, managedId],
  )

  useEffect(() => {
    if (!managedMember) {
      if (managedId != null) setManagedId(null)
      return
    }
    setRoleDraft(normalizeRole(managedMember.role) ?? "WORKER")
  }, [managedMember?.id, managedMember?.role])

  const base = `/main/company-admin/companies/${companyId}`
  const roleOptions = useMemo(
    () => assignableRolesFor({ isSuperAdmin, viewerRole }),
    [isSuperAdmin, viewerRole],
  )

  const adminCount = staff.filter((member) => normalizeRole(member.role) === "ADMIN").length

  const accessOpen = (member: CompanyStaff) => {
    const viewer = normalizeRole(viewerRole)
    if (currentUserId != null && member.id === currentUserId) {
      return { allowed: false, reason: "You cannot change your own access." }
    }
    if (!isSuperAdmin) {
      if (!viewer) {
        return { allowed: false, reason: "Company administrator access is required." }
      }
      if (normalizeRole(member.role) === "SUPERVISOR") {
        return { allowed: false, reason: "Supervisor access is managed separately." }
      }
      if (roleRank(normalizeRole(member.role)) > roleRank(viewer)) {
        return {
          allowed: false,
          reason: "You cannot manage a user with a higher role than your own.",
        }
      }
    }
    return { allowed: true, reason: "" }
  }

  const openManage = (member: CompanyStaff) => {
    setConfirmingRevoke(false)
    setManagedId(member.id)
  }

  const closeDialog = () => {
    setManagedId(null)
    setConfirmingRevoke(false)
  }

  const saveRole = (member: CompanyStaff) => {
    if (!roleOptions.includes(roleDraft)) return
    if (normalizeRole(member.role) === roleDraft) return
    void performAction(
      `role:${member.id}`,
      async () => {
        await managementApi(`${base}/staff/${member.id}/role`, {
          method: "PUT",
          body: JSON.stringify({ role: roleDraft }),
        })
      },
      `${displayName(member, member.id)} is now ${roleLabel(roleDraft)}`,
    )
    closeDialog()
  }

  const toggleStatus = (member: CompanyStaff) => {
    const active = isActive(member.status)
    const next = active ? "SUSPENDED" : "ACTIVE"
    void performAction(
      `status:${member.id}`,
      async () => {
        await managementApi(`${base}/staff/${member.id}/status`, {
          method: "PUT",
          body: JSON.stringify({ status: next }),
        })
      },
      active
        ? `${displayName(member, member.id)} was deactivated`
        : `${displayName(member, member.id)} was reactivated`,
    )
    closeDialog()
  }

  const removeVehicle = (member: CompanyStaff) => {
    void performAction(
      `unassign:${member.id}`,
      async () => {
        await managementApi(`${base}/staff/${member.id}/driver-assignments`, {
          method: "DELETE",
        })
      },
      `${displayName(member, member.id)} no longer has a vehicle`,
    )
    closeDialog()
  }

  const revokeAccess = (member: CompanyStaff) => {
    void performAction(
      `remove:${member.id}`,
      async () => {
        await managementApi(`${base}/staff/${member.id}`, { method: "DELETE" })
      },
      `${displayName(member, member.id)}'s access was revoked`,
    )
    closeDialog()
  }

  return (
    <div className="space-y-4">
      <Tabs
        value={tab}
        onValueChange={(value) => {
          setTabTouched(true)
          setTab(value as "approvals" | "existing")
        }}
      >
        <TabsList className="h-auto w-full justify-start gap-1 rounded-xl bg-muted/60 p-1 sm:w-auto">
          <TabsTrigger
            value="approvals"
            className="rounded-lg data-[state=active]:bg-card data-[state=active]:shadow-sm"
          >
            <UserRound /> Approvals
            {pendingCount > 0 && (
              <Badge variant="secondary" className="ml-1 h-5 px-1.5 text-[10px]">
                {pendingCount}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger
            value="existing"
            className="rounded-lg data-[state=active]:bg-card data-[state=active]:shadow-sm"
          >
            <Users /> Existing
            <Badge variant="secondary" className="ml-1 h-5 px-1.5 text-[10px]">
              {staff.length}
            </Badge>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="approvals" className="mt-4 space-y-3">
          {loading && pendingCount === 0 ? (
            <Skeleton className="h-24 w-full rounded-2xl" />
          ) : pendingCount === 0 ? (
            <div className="rounded-2xl border border-border bg-card p-10 text-center">
              <Check className="mx-auto h-8 w-8 text-muted-foreground/60" />
              <p className="mt-2 text-sm font-medium">No pending approvals</p>
              <p className="mt-1 text-sm text-muted-foreground">
                New join requests and administrator requests appear here.
              </p>
            </div>
          ) : (
            <>
              {accessRequests.length > 0 && (
                <section className="space-y-2">
                  <p className="px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Join requests
                  </p>
                  {accessRequests.map((request) => (
                    <RequestCard
                      key={request.id}
                      person={request}
                      role={request.role}
                      busy={busy !== null}
                      onApprove={() =>
                        void performAction(
                          `access-approve:${request.id}`,
                          () =>
                            managementApi(`${base}/access-requests/${request.id}/approve`, {
                              method: "POST",
                            }),
                          "Join request approved",
                        )
                      }
                      onReject={() =>
                        void performAction(
                          `access-reject:${request.id}`,
                          () =>
                            managementApi(`${base}/access-requests/${request.id}/reject`, {
                              method: "POST",
                              body: JSON.stringify({}),
                            }),
                          "Join request rejected",
                        )
                      }
                    />
                  ))}
                </section>
              )}

              {adminRequests.length > 0 && (
                <section className="space-y-2">
                  <p className="px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Administrator requests
                  </p>
                  {adminRequests.map((request) => (
                    <RequestCard
                      key={request.id}
                      person={request}
                      role="ADMIN"
                      admin
                      busy={busy !== null}
                      onApprove={() =>
                        void performAction(
                          `admin-approve:${request.id}`,
                          () =>
                            managementApi(`${base}/admin-access-requests/${request.id}/approve`, {
                              method: "POST",
                            }),
                          "Administrator request approved",
                        )
                      }
                      onReject={() =>
                        void performAction(
                          `admin-reject:${request.id}`,
                          () =>
                            managementApi(`${base}/admin-access-requests/${request.id}/reject`, {
                              method: "POST",
                              body: JSON.stringify({}),
                            }),
                          "Administrator request rejected",
                        )
                      }
                    />
                  ))}
                </section>
              )}
            </>
          )}
        </TabsContent>

        <TabsContent value="existing" className="mt-4">
          {loading && staff.length === 0 ? (
            <Skeleton className="h-24 w-full rounded-2xl" />
          ) : staff.length === 0 ? (
            <div className="rounded-2xl border border-border bg-card p-10 text-center text-sm text-muted-foreground">
              No company users yet.
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-border bg-card">
              {staff.map((member, index) => {
                const role = normalizeRole(member.role)
                const access = accessOpen(member)
                return (
                  <div
                    key={member.id}
                    className={cn(
                      "flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between",
                      index > 0 && "border-t border-border",
                    )}
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                        {initials(member, member.id)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-medium">{displayName(member, member.id)}</p>
                          <Badge variant="outline">{roleLabel(role)}</Badge>
                          <Badge variant={statusVariant(member.status)}>
                            {statusLabel(member.status)}
                          </Badge>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                          {member.email ? (
                            <span className="inline-flex items-center gap-1">
                              <Mail className="h-3.5 w-3.5" /> {member.email}
                            </span>
                          ) : null}
                          {member.phone ? (
                            <span className="inline-flex items-center gap-1">
                              <Phone className="h-3.5 w-3.5" /> {member.phone}
                            </span>
                          ) : null}
                          {member.vehicle?.licensePlate ? (
                            <span className="inline-flex items-center gap-1">
                              <CarFront className="h-3.5 w-3.5" /> {member.vehicle.licensePlate}
                            </span>
                          ) : null}
                        </div>
                        {!access.allowed && access.reason ? (
                          <p className="mt-1 text-xs text-muted-foreground">{access.reason}</p>
                        ) : null}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-full"
                      disabled={!access.allowed}
                      onClick={() => openManage(member)}
                    >
                      <UserCog /> Manage
                    </Button>
                  </div>
                )
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <Dialog open={managedMember !== null} onOpenChange={(open) => !open && closeDialog()}>
        <DialogContent className="grid-cols-1 max-h-[85vh] overflow-y-auto rounded-2xl sm:max-w-md">
          {managedMember && (() => {
            const member = managedMember
            const role = normalizeRole(member.role)
            const access = accessOpen(member)
            const active = isActive(member.status)
            const lastAdmin = role === "ADMIN" && adminCount <= 1
            const canChangeRole = access.allowed && !lastAdmin && roleOptions.length > 0
            const roleChanged = roleDraft !== (role ?? "WORKER")
            return (
              <>
                <DialogHeader>
                  <DialogTitle>Manage user</DialogTitle>
                  <DialogDescription>
                    Change the role, deactivate access, or revoke this user from the company.
                  </DialogDescription>
                </DialogHeader>

                <div className="mt-1 space-y-3">
                  <div className="flex items-center gap-3 rounded-xl bg-muted/40 p-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                      {initials(member, member.id)}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-medium">{displayName(member, member.id)}</p>
                      <p className="truncate text-sm text-muted-foreground">
                        {[member.email, member.phone].filter(Boolean).join(" · ") ||
                          `User ID ${member.id}`}
                      </p>
                    </div>
                    <Badge className="ml-auto" variant={statusVariant(member.status)}>
                      {statusLabel(member.status)}
                    </Badge>
                  </div>

                  {!access.allowed ? (
                    <Alert className="rounded-xl">
                      <ShieldCheck />
                      <AlertTitle>Managed elsewhere</AlertTitle>
                      <AlertDescription>{access.reason}</AlertDescription>
                    </Alert>
                  ) : (
                    <>
                      {lastAdmin && (
                        <Alert className="rounded-xl">
                          <ShieldCheck />
                          <AlertTitle>Last administrator</AlertTitle>
                          <AlertDescription>
                            A company must keep one administrator. Promote another user first.
                          </AlertDescription>
                        </Alert>
                      )}

                      <div className="rounded-xl border border-border p-3">
                        <div className="mb-2 flex items-baseline justify-between gap-2">
                          <p className="text-sm font-medium">Role</p>
                          <p className="text-xs text-muted-foreground">
                            {isSuperAdmin ? "Any company role" : "At or below your role"}
                          </p>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          {roleOptions.map((option) => {
                            const selected = roleDraft === option
                            return (
                              <button
                                key={option}
                                type="button"
                                disabled={!canChangeRole || busy !== null}
                                onClick={() => setRoleDraft(option)}
                                className={cn(
                                  "rounded-xl border px-3 py-2 text-left text-sm transition disabled:opacity-60",
                                  selected
                                    ? "border-primary bg-primary/10 text-primary"
                                    : "border-border bg-card hover:bg-muted/60",
                                )}
                              >
                                <span className="block font-medium">{roleLabel(option)}</span>
                                <span className="block text-[11px] text-muted-foreground">
                                  {option === role ? "Current" : "Assign"}
                                </span>
                              </button>
                            )
                          })}
                        </div>
                        <Button
                          className="mt-3 w-full rounded-xl"
                          disabled={!canChangeRole || busy !== null || !roleChanged}
                          onClick={() => saveRole(member)}
                        >
                          {busy === `role:${member.id}` ? (
                            <Loader2 className="animate-spin" />
                          ) : (
                            <Check />
                          )}
                          Save role
                        </Button>
                      </div>

                      <div className="rounded-xl border border-border p-3">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <p className="text-sm font-medium">Access</p>
                            <p className="text-xs text-muted-foreground">
                              {active
                                ? "Signed in and active in this company."
                                : "Blocked from this company until reactivated."}
                            </p>
                          </div>
                          <Button
                            variant={active ? "outline" : "default"}
                            size="sm"
                            className="rounded-full"
                            disabled={busy !== null || lastAdmin}
                            onClick={() => toggleStatus(member)}
                          >
                            {busy === `status:${member.id}` ? (
                              <Loader2 className="animate-spin" />
                            ) : active ? (
                              <Ban />
                            ) : (
                              <RotateCcw />
                            )}
                            {active ? "Deactivate" : "Reactivate"}
                          </Button>
                        </div>
                      </div>

                      {role === "DRIVER" && member.vehicle ? (
                        <div className="flex items-center justify-between gap-3 rounded-xl border border-border p-3">
                          <div>
                            <p className="text-sm font-medium">Vehicle</p>
                            <p className="text-xs text-muted-foreground">
                              {member.vehicle.licensePlate || `Vehicle ${member.vehicle.id}`}
                            </p>
                          </div>
                          <Button
                            variant="outline"
                            size="sm"
                            className="rounded-full"
                            disabled={busy !== null}
                            onClick={() => removeVehicle(member)}
                          >
                            {busy === `unassign:${member.id}` ? (
                              <Loader2 className="animate-spin" />
                            ) : (
                              <CarFront />
                            )}
                            Remove
                          </Button>
                        </div>
                      ) : null}

                      <div className="rounded-xl border border-destructive/30 p-3">
                        {confirmingRevoke ? (
                          <div className="space-y-2">
                            <p className="text-sm font-medium text-destructive">
                              Revoke access for {displayName(member, member.id)}?
                            </p>
                            <p className="text-xs text-muted-foreground">
                              They are removed from the company roster.
                            </p>
                            <div className="flex gap-2">
                              <Button
                                variant="destructive"
                                size="sm"
                                className="rounded-full"
                                disabled={busy !== null}
                                onClick={() => revokeAccess(member)}
                              >
                                {busy === `remove:${member.id}` ? (
                                  <Loader2 className="animate-spin" />
                                ) : (
                                  <Trash2 />
                                )}
                                Revoke
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                className="rounded-full"
                                onClick={() => setConfirmingRevoke(false)}
                              >
                                Cancel
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <p className="text-sm font-medium text-destructive">Revoke access</p>
                              <p className="text-xs text-muted-foreground">
                                Remove this user from the company.
                              </p>
                            </div>
                            <Button
                              variant="outline"
                              size="sm"
                              className="rounded-full text-destructive"
                              disabled={busy !== null || lastAdmin}
                              onClick={() => setConfirmingRevoke(true)}
                            >
                              <Trash2 /> Revoke
                            </Button>
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>

                <DialogFooter className="mt-2">
                  <Button variant="outline" className="rounded-xl" onClick={closeDialog}>
                    Close
                  </Button>
                </DialogFooter>
              </>
            )
          })()}
        </DialogContent>
      </Dialog>
    </div>
  )
}

function RequestCard({
  person,
  role,
  busy,
  admin = false,
  onApprove,
  onReject,
}: {
  person: CompanyRequest
  role?: CompanyRole | null
  busy: boolean
  admin?: boolean
  onApprove: () => void
  onReject: () => void
}) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
          {initials(person, person.nexxauthUserId)}
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-medium">{displayName(person, person.nexxauthUserId)}</p>
            <Badge variant={admin ? "default" : "outline"}>
              {roleLabel(normalizeRole(role) ?? (admin ? "ADMIN" : null))}
            </Badge>
          </div>
          <p className="mt-1 truncate text-sm text-muted-foreground">
            {[person.email, person.phone].filter(Boolean).join(" · ") ||
              "No contact information"}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 gap-2">
        <Button size="sm" className="rounded-full" disabled={busy} onClick={onApprove}>
          {busy ? <Loader2 className="animate-spin" /> : <Check />}
          Approve
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="rounded-full"
          disabled={busy}
          onClick={onReject}
        >
          <X /> Reject
        </Button>
      </div>
    </div>
  )
}
