"use client"

import { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import {
  Building2,
  Check,
  ChevronRight,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  UserCog,
  Users,
  X,
} from "lucide-react"
import AppHeader from "@/components/app-header"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useToast } from "@/hooks/use-toast"
import { authenticatedFetch, getGatewayBaseUrl } from "@/lib/auth-client"

interface Company {
  id: number
  companyName: string
  companyCode: string
  email?: string
  phone?: string
  city?: string
  status?: string
}

interface AdminRequest {
  id: number
  nexxauthUserId: number
  firstName?: string
  lastName?: string
  email?: string
  phone?: string
  role?: string | null
  status?: string
  companyCode?: string
  companyId?: number
  companyName?: string
}

interface NexxUserLookup {
  userId: number
  roles?: string[]
  email?: string
  phone?: string
  firstName?: string
  lastName?: string
  enabled?: boolean
}

const emptyCompany = { companyName: "", email: "", phone: "", address: "", city: "", status: "ACTIVE" }

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await authenticatedFetch(`${getGatewayBaseUrl()}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  })
  if (!res.ok) {
    const body = await res.text()
    let message = `Request failed (HTTP ${res.status})`
    if (body) {
      try {
        const parsed = JSON.parse(body) as { message?: string; error?: string }
        message = parsed.message || parsed.error || message
      } catch {
        message = body
      }
    }
    throw new Error(message)
  }
  if (res.status === 204) return undefined as T
  const text = await res.text()
  return text ? (JSON.parse(text) as T) : (undefined as T)
}

function displayName(person: { firstName?: string; lastName?: string; email?: string; phone?: string }, id: number) {
  const name = [person.firstName, person.lastName].filter(Boolean).join(" ").trim()
  return name || person.email || person.phone || `User ${id}`
}

function statusVariant(status?: string): "default" | "secondary" | "destructive" | "outline" {
  if (status === "ACTIVE") return "default"
  if (status === "SUSPENDED") return "destructive"
  return "secondary"
}

export default function SuperAdminDashboard() {
  const router = useRouter()
  const { toast } = useToast()
  const [companies, setCompanies] = useState<Company[]>([])
  const [adminRequests, setAdminRequests] = useState<AdminRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [tab, setTab] = useState("companies")
  const [newCompany, setNewCompany] = useState(emptyCompany)
  const [userId, setUserId] = useState("")
  const [lookedUp, setLookedUp] = useState<NexxUserLookup | null>(null)

  const load = useCallback(async (showSpinner = true) => {
    if (showSpinner) setLoading(true)
    try {
      const [nextCompanies, nextRequests] = await Promise.all([
        api<Company[]>("/main/super-admin/companies"),
        api<AdminRequest[]>("/main/super-admin/admin-access-requests"),
      ])
      setCompanies(nextCompanies)
      setAdminRequests(nextRequests)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load companies")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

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

  const activeCompanies = companies.filter((c) => c.status === "ACTIVE").length

  return (
    <main className="min-h-screen bg-background">
      <AppHeader showViewSwitcher={false} />
      <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">Companies</h1>
            <p className="text-sm text-muted-foreground">
              Open a company dashboard, manage companies, or grant super administrator access.
            </p>
          </div>
          <Button variant="outline" disabled={busy !== null} onClick={() => void load()}>
            <RefreshCw className={loading ? "animate-spin" : ""} /> Refresh
          </Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Companies</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-semibold">{companies.length}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Active</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-semibold">{activeCompanies}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Pending admin requests</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-semibold">{adminRequests.length}</p>
            </CardContent>
          </Card>
        </div>

        {error && (
          <Alert variant="destructive">
            <AlertTitle>Could not complete the request</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="w-full flex-wrap h-auto sm:w-auto">
            <TabsTrigger value="companies"><Building2 /> Companies ({companies.length})</TabsTrigger>
            <TabsTrigger value="new-company"><Plus /> Add company</TabsTrigger>
            <TabsTrigger value="requests"><ShieldCheck /> Admin requests ({adminRequests.length})</TabsTrigger>
            <TabsTrigger value="super-admins"><UserCog /> Super admins</TabsTrigger>
          </TabsList>

          <TabsContent value="companies" className="mt-4">
            {loading ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <Skeleton key={i} className="h-48 w-full rounded-lg" />
                ))}
              </div>
            ) : companies.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center text-sm text-muted-foreground">
                  No companies yet. Use <span className="font-medium text-foreground">Add company</span> to create one.
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {companies.map((company) => (
                  <Card key={company.id} className="flex flex-col transition hover:border-primary/50 hover:shadow-md">
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="p-2 bg-primary/10 rounded-lg">
                          <Building2 className="h-5 w-5 text-primary" />
                        </div>
                        <Badge variant={statusVariant(company.status)}>{company.status || "UNKNOWN"}</Badge>
                      </div>
                      <CardTitle className="text-lg mt-2">{company.companyName}</CardTitle>
                      <CardDescription>Code: {company.companyCode}</CardDescription>
                    </CardHeader>
                    <CardContent className="flex flex-1 flex-col">
                      <p className="truncate text-sm text-muted-foreground">
                        {[company.email, company.phone, company.city].filter(Boolean).join(" · ") || "No contact details"}
                      </p>

                      <div className="mt-4 flex flex-col gap-2">
                        <Button className="w-full justify-between" onClick={() => router.push(`/company/${company.id}`)}>
                          <span className="inline-flex items-center gap-2">
                            <ChevronRight className="h-4 w-4" /> Open dashboard
                          </span>
                        </Button>
                        <Button
                          className="w-full"
                          variant="outline"
                          onClick={() => router.push(`/admin?companyId=${company.id}`)}
                        >
                          <Users className="h-4 w-4" /> Manage users
                        </Button>
                      </div>

                      <div className="mt-auto flex items-center justify-end gap-2 pt-4">
                        {company.status !== "ACTIVE" && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy !== null}
                            onClick={() =>
                              void run(
                                `activate:${company.id}`,
                                () =>
                                  api(`/main/super-admin/companies/${company.id}/status`, {
                                    method: "PUT",
                                    body: JSON.stringify({ status: "ACTIVE" }),
                                  }),
                                "Company activated",
                              )
                            }
                          >
                            {busy === `activate:${company.id}` ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Check className="h-4 w-4" />
                            )}
                            Activate
                          </Button>
                        )}
                        {company.status !== "SUSPENDED" && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy !== null}
                            onClick={() =>
                              void run(
                                `suspend:${company.id}`,
                                () =>
                                  api(`/main/super-admin/companies/${company.id}/status`, {
                                    method: "PUT",
                                    body: JSON.stringify({ status: "SUSPENDED" }),
                                  }),
                                "Company suspended",
                              )
                            }
                          >
                            <X className="h-4 w-4" /> Suspend
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="new-company" className="mt-4">
            <Card>
              <CardHeader>
                <CardTitle>Create a company</CardTitle>
                <CardDescription>Super admins create companies directly; no self-registration required.</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="companyName">Company name</Label>
                  <Input
                    id="companyName"
                    value={newCompany.companyName}
                    onChange={(e) => setNewCompany((c) => ({ ...c, companyName: e.target.value }))}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="companyEmail">Email</Label>
                  <Input
                    id="companyEmail"
                    value={newCompany.email}
                    onChange={(e) => setNewCompany((c) => ({ ...c, email: e.target.value }))}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="companyPhone">Phone</Label>
                  <Input
                    id="companyPhone"
                    value={newCompany.phone}
                    onChange={(e) => setNewCompany((c) => ({ ...c, phone: e.target.value }))}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="companyAddress">Address</Label>
                  <Input
                    id="companyAddress"
                    value={newCompany.address}
                    onChange={(e) => setNewCompany((c) => ({ ...c, address: e.target.value }))}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="companyCity">City</Label>
                  <Input
                    id="companyCity"
                    value={newCompany.city}
                    onChange={(e) => setNewCompany((c) => ({ ...c, city: e.target.value }))}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="companyStatus">Status</Label>
                  <select
                    id="companyStatus"
                    className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                    value={newCompany.status}
                    onChange={(e) => setNewCompany((c) => ({ ...c, status: e.target.value }))}
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="INACTIVE">INACTIVE</option>
                    <option value="SUSPENDED">SUSPENDED</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <Button
                    disabled={busy !== null || !newCompany.companyName.trim()}
                    onClick={() =>
                      void run(
                        "create-company",
                        async () => {
                          await api("/main/super-admin/companies", {
                            method: "POST",
                            body: JSON.stringify(newCompany),
                          })
                          setNewCompany(emptyCompany)
                          setTab("companies")
                        },
                        "Company created",
                      )
                    }
                  >
                    {busy === "create-company" ? <Loader2 className="animate-spin" /> : <Plus />}
                    Create company
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="requests" className="mt-4 space-y-3">
            <Card>
              <CardHeader>
                <CardTitle>Company admin requests</CardTitle>
                <CardDescription>Approve or reject pending administrator access requests across all companies.</CardDescription>
              </CardHeader>
            </Card>
            {loading ? (
              <Skeleton className="h-24 w-full" />
            ) : adminRequests.length === 0 ? (
              <Card>
                <CardContent className="py-8 text-center text-sm text-muted-foreground">
                  No pending company administrator requests.
                </CardContent>
              </Card>
            ) : (
              adminRequests.map((request) => (
                <Card key={request.id}>
                  <CardContent className="flex flex-col gap-4 py-5 md:flex-row md:items-center md:justify-between">
                    <div className="min-w-0">
                      <p className="font-medium">{displayName(request, request.nexxauthUserId)}</p>
                      <p className="truncate text-sm text-muted-foreground">
                        {[
                          request.email,
                          request.phone,
                          request.companyName ? `Company ${request.companyName}` : null,
                          request.companyCode ? `Code ${request.companyCode}` : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                      <Badge variant="outline" className="mt-2">
                        {request.role || "ADMIN"}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        disabled={busy !== null}
                        onClick={() =>
                          void run(
                            `approve:${request.id}`,
                            () =>
                              api(`/main/super-admin/admin-access-requests/${request.id}/approve`, {
                                method: "POST",
                              }),
                            "Company administrator request approved",
                          )
                        }
                      >
                        {busy === `approve:${request.id}` ? <Loader2 className="animate-spin" /> : <Check />}
                        Approve
                      </Button>
                      <Button
                        variant="outline"
                        disabled={busy !== null}
                        onClick={() =>
                          void run(
                            `reject:${request.id}`,
                            () =>
                              api(`/main/super-admin/admin-access-requests/${request.id}/reject`, {
                                method: "POST",
                                body: JSON.stringify({}),
                              }),
                            "Company administrator request rejected",
                          )
                        }
                      >
                        <X /> Reject
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </TabsContent>

          <TabsContent value="super-admins" className="mt-4 space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Add or manage a super admin</CardTitle>
                <CardDescription>
                  Super admins are global Nexxauth users. Look up an existing user by Nexxauth user ID to grant or revoke
                  the role.
                </CardDescription>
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
                    disabled={busy !== null || !userId.trim()}
                    onClick={() =>
                      void run(
                        "lookup",
                        async () => {
                          const found = await api<NexxUserLookup>(`/main/super-admin/users/${userId.trim()}`)
                          setLookedUp(found)
                        },
                        "User loaded",
                      )
                    }
                  >
                    {busy === "lookup" ? <Loader2 className="animate-spin" /> : null}
                    Look up user
                  </Button>
                </div>
                {lookedUp && (
                  <div className="rounded-md border p-4 space-y-3">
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
                        disabled={busy !== null}
                        onClick={() =>
                          void run(
                            `grant:${lookedUp.userId}`,
                            async () => {
                              await api(`/main/super-admin/users/${lookedUp.userId}/super-admin`, { method: "POST" })
                              setLookedUp(await api<NexxUserLookup>(`/main/super-admin/users/${lookedUp.userId}`))
                            },
                            "Super admin access granted",
                          )
                        }
                      >
                        {busy === `grant:${lookedUp.userId}` ? <Loader2 className="animate-spin" /> : <ShieldCheck />}
                        Grant super admin
                      </Button>
                      <Button
                        variant="outline"
                        disabled={busy !== null}
                        onClick={() =>
                          void run(
                            `revoke:${lookedUp.userId}`,
                            async () => {
                              await api(`/main/super-admin/users/${lookedUp.userId}/super-admin`, { method: "DELETE" })
                              setLookedUp(await api<NexxUserLookup>(`/main/super-admin/users/${lookedUp.userId}`))
                            },
                            "Super admin access revoked",
                          )
                        }
                      >
                        <X /> Revoke super admin
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </main>
  )
}
