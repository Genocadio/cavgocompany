"use client"

import { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { goBack } from "@/lib/navigation"
import { Check, Loader2, Search, ShieldCheck, X } from "lucide-react"
import AppHeader from "@/components/app-header"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { useToast } from "@/hooks/use-toast"
import { useAuth } from "@/context/auth-context"
import {
  displayName,
  superAdminApi,
  type AdminRequest,
  type NexxUserLookup,
  type SuperAdminUser,
} from "@/lib/super-admin-api"

export default function SuperAdminsPage() {
  const router = useRouter()
  const { toast } = useToast()
  const { user, isAuthenticated, isLoading: authLoading, isSuperAdmin } = useAuth()

  const [requests, setRequests] = useState<AdminRequest[]>([])
  const [superAdmins, setSuperAdmins] = useState<SuperAdminUser[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [userId, setUserId] = useState("")
  const [lookedUp, setLookedUp] = useState<NexxUserLookup | null>(null)

  const load = useCallback(async (showSpinner = true) => {
    if (showSpinner) setLoading(true)
    const [requestsResult, adminsResult] = await Promise.allSettled([
      superAdminApi<AdminRequest[]>("/main/super-admin/admin-access-requests"),
      superAdminApi<SuperAdminUser[]>("/main/super-admin/super-admins"),
    ])
    if (requestsResult.status === "fulfilled") setRequests(requestsResult.value)
    if (adminsResult.status === "fulfilled") setSuperAdmins(adminsResult.value)
    const failure = [requestsResult, adminsResult].find((result) => result.status === "rejected")
    setError(
      failure && failure.status === "rejected"
        ? failure.reason instanceof Error
          ? failure.reason.message
          : "Could not load super admins"
        : null,
    )
    setLoading(false)
  }, [])

  useEffect(() => {
    if (!isSuperAdmin) return
    void load()
  }, [isSuperAdmin, load])

  const run = useCallback(
    async (key: string, action: () => Promise<void>, success: string) => {
      if (busy) return
      setBusy(key)
      setError(null)
      try {
        await action()
        await load(false)
        toast({ title: "Success", description: success })
      } catch (e) {
        setError(e instanceof Error ? e.message : "The action could not be completed")
      } finally {
        setBusy(null)
      }
    },
    [busy, load, toast],
  )

  if (authLoading) {
    return (
      <main className="min-h-screen bg-background">
        <AppHeader showViewSwitcher={false} />
        <div className="mx-auto max-w-3xl space-y-4 p-4 sm:p-6">
          <Skeleton className="h-10 w-56 rounded-full" />
          <Skeleton className="h-28 w-full rounded-2xl" />
          <Skeleton className="h-28 w-full rounded-2xl" />
        </div>
      </main>
    )
  }

  if (!isAuthenticated) return null

  if (!isSuperAdmin) {
    return (
      <main className="min-h-screen bg-background p-6">
        <div className="mx-auto max-w-2xl">
          <Alert variant="destructive" className="rounded-2xl">
            <ShieldCheck />
            <AlertTitle>Super admin access required</AlertTitle>
            <AlertDescription>Only super admins can manage this page.</AlertDescription>
          </Alert>
          <Button className="mt-4 rounded-full" variant="outline" onClick={() => goBack(router)}>
            Back to companies
          </Button>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-background">
      <AppHeader showViewSwitcher={false} />

      <div className="mx-auto max-w-3xl space-y-5 p-4 pb-16 sm:p-6">
        <div>
          <h1 className="text-2xl font-semibold">Super admins</h1>
          <p className="text-sm text-muted-foreground">Approve admin requests and manage who has global access.</p>
        </div>

        {error && (
          <Alert variant="destructive" className="rounded-2xl">
            <AlertTitle>Could not complete the request</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2 px-1">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              Super admins
            </h2>
            <Badge variant="secondary">{superAdmins.length}</Badge>
          </div>

          {loading ? (
            <Skeleton className="h-24 w-full rounded-2xl" />
          ) : superAdmins.length === 0 ? (
            <div className="rounded-2xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">
              No super admins to show.
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-border bg-card">
              {superAdmins.map((admin, index) => {
                const isSelf = user?.userId === admin.userId
                return (
                  <div
                    key={admin.userId}
                    className={`flex items-center justify-between gap-3 p-4 ${
                      index > 0 ? "border-t border-border" : ""
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate font-medium">{displayName(admin, admin.userId)}</p>
                        {isSelf && <Badge variant="outline">You</Badge>}
                      </div>
                      <p className="mt-1 truncate text-sm text-muted-foreground">
                        {[admin.email, admin.phone].filter(Boolean).join(" · ") || `ID ${admin.userId}`}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      className="shrink-0 rounded-full text-destructive"
                      disabled={busy !== null || isSelf}
                      title={isSelf ? "You cannot remove your own access" : undefined}
                      onClick={() =>
                        void run(
                          `remove:${admin.userId}`,
                          () =>
                            superAdminApi(`/main/super-admin/users/${admin.userId}/super-admin`, {
                              method: "DELETE",
                            }),
                          "Super admin removed",
                        )
                      }
                    >
                      {busy === `remove:${admin.userId}` ? <Loader2 className="animate-spin" /> : <X />}
                      Remove
                    </Button>
                  </div>
                )
              })}
            </div>
          )}
        </section>

        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2 px-1">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              Admin requests
            </h2>
            <Badge variant="secondary">{requests.length}</Badge>
          </div>

          {loading ? (
            <Skeleton className="h-24 w-full rounded-2xl" />
          ) : requests.length === 0 ? (
            <div className="rounded-2xl border border-border bg-card p-8 text-center">
              <Check className="mx-auto h-7 w-7 text-muted-foreground/60" />
              <p className="mt-2 text-sm font-medium">No pending requests</p>
              <p className="mt-1 text-sm text-muted-foreground">New admin requests appear here.</p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-border bg-card">
              {requests.map((request, index) => (
                <div
                  key={request.id}
                  className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between ${
                    index > 0 ? "border-t border-border" : ""
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">{displayName(request, request.nexxauthUserId)}</p>
                      <Badge variant="outline">{request.role || "ADMIN"}</Badge>
                    </div>
                    <p className="mt-1 truncate text-sm text-muted-foreground">
                      {[
                        request.email,
                        request.phone,
                        request.companyName ? `Company ${request.companyName}` : null,
                        request.companyCode ? `Code ${request.companyCode}` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ") || "No contact information"}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <Button
                      size="sm"
                      className="rounded-full"
                      disabled={busy !== null}
                      onClick={() =>
                        void run(
                          `approve:${request.id}`,
                          () =>
                            superAdminApi(`/main/super-admin/admin-access-requests/${request.id}/approve`, {
                              method: "POST",
                            }),
                          "Admin request approved",
                        )
                      }
                    >
                      {busy === `approve:${request.id}` ? <Loader2 className="animate-spin" /> : <Check />}
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-full"
                      disabled={busy !== null}
                      onClick={() =>
                        void run(
                          `reject:${request.id}`,
                          () =>
                            superAdminApi(`/main/super-admin/admin-access-requests/${request.id}/reject`, {
                              method: "POST",
                              body: JSON.stringify({}),
                            }),
                          "Admin request rejected",
                        )
                      }
                    >
                      <X /> Reject
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Grant super admin</CardTitle>
            <CardDescription>Look up a Nexxauth user ID to grant or revoke the role.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="flex-1 space-y-1">
                <Label htmlFor="superAdminUserId">Nexxauth user ID</Label>
                <Input
                  id="superAdminUserId"
                  value={userId}
                  onChange={(e) => setUserId(e.target.value)}
                  placeholder="e.g. 3557955762732533"
                />
              </div>
              <Button
                variant="outline"
                className="rounded-full"
                disabled={busy !== null || !userId.trim()}
                onClick={() =>
                  void run(
                    "lookup",
                    async () => {
                      setLookedUp(await superAdminApi<NexxUserLookup>(`/main/super-admin/users/${userId.trim()}`))
                    },
                    "User loaded",
                  )
                }
              >
                {busy === "lookup" ? <Loader2 className="animate-spin" /> : <Search />}
                Look up
              </Button>
            </div>

            {lookedUp && (
              <div className="space-y-3 rounded-xl border border-border p-4">
                <div>
                  <p className="font-medium">{displayName(lookedUp, lookedUp.userId)}</p>
                  <p className="text-sm text-muted-foreground">
                    {[lookedUp.email, lookedUp.phone, `ID ${lookedUp.userId}`].filter(Boolean).join(" · ")}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(lookedUp.roles ?? []).length === 0 ? (
                      <Badge variant="secondary">No roles</Badge>
                    ) : (
                      lookedUp.roles!.map((role) => (
                        <Badge key={role} variant={role.toUpperCase() === "SUPER_ADMIN" ? "default" : "secondary"}>
                          {role}
                        </Badge>
                      ))
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    className="rounded-full"
                    disabled={busy !== null}
                    onClick={() =>
                      void run(
                        `grant:${lookedUp.userId}`,
                        async () => {
                          await superAdminApi(`/main/super-admin/users/${lookedUp.userId}/super-admin`, {
                            method: "POST",
                          })
                          setLookedUp(
                            await superAdminApi<NexxUserLookup>(`/main/super-admin/users/${lookedUp.userId}`),
                          )
                        },
                        "Super admin access granted",
                      )
                    }
                  >
                    {busy === `grant:${lookedUp.userId}` ? <Loader2 className="animate-spin" /> : <ShieldCheck />}
                    Grant
                  </Button>
                  <Button
                    variant="outline"
                    className="rounded-full text-destructive"
                    disabled={busy !== null}
                    onClick={() =>
                      void run(
                        `revoke:${lookedUp.userId}`,
                        async () => {
                          await superAdminApi(`/main/super-admin/users/${lookedUp.userId}/super-admin`, {
                            method: "DELETE",
                          })
                          setLookedUp(
                            await superAdminApi<NexxUserLookup>(`/main/super-admin/users/${lookedUp.userId}`),
                          )
                        },
                        "Super admin access revoked",
                      )
                    }
                  >
                    <X /> Revoke
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </main>
  )
}
