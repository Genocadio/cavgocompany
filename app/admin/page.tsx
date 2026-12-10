"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import {
  ArrowLeft,
  Building2,
  CarFront,
  Check,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  UserCog,
  UserRound,
  Users,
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
import { useAuth } from "@/context/auth-context"
import { authenticatedFetch, getGatewayBaseUrl } from "@/lib/auth-client"

type Role = "ADMIN" | "DRIVER" | "FLEET_MANAGER" | "SUPERVISOR" | "WORKER"
type CompanyStatus = "ACTIVE" | "INACTIVE" | "SUSPENDED"

interface CompanyStaff {
  id: number
  firstName?: string
  lastName?: string
  email?: string
  phone?: string
  status?: string
  role?: Role | null
  vehicle?: { id: number; licensePlate?: string } | null
}

interface CompanyRequest {
  id: number
  nexxauthUserId: number
  firstName?: string
  lastName?: string
  email?: string
  phone?: string
  role?: Role | null
  status?: string
}

interface AdminRequest extends CompanyRequest {
  companyCode: string
  companyId?: number
  companyName?: string
}

interface Company {
  id: number
  companyName: string
  companyCode: string
  email?: string
  phone?: string
  address?: string
  city?: string
  status?: CompanyStatus
}

interface NexxUserLookup {
  userId: number
  roles?: string[]
  email?: string
  phone?: string
  firstName?: string
  lastName?: string
  enabled?: boolean
  local?: CompanyStaff | null
}

const SELECTED_COMPANY_KEY = "cavgo:selectedCompanyId"

async function adminApi<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await authenticatedFetch(`${getGatewayBaseUrl()}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...init?.headers,
      },
    })
  } catch {
    throw new Error("Could not reach Cavgo. Check your connection and try again.")
  }

  if (!response.ok) {
    const body = await response.text()
    let message = `Request failed (HTTP ${response.status})`
    if (body) {
      try {
        const parsed = JSON.parse(body) as { message?: unknown; error?: unknown }
        if (typeof parsed.message === "string") message = parsed.message
        else if (typeof parsed.error === "string") message = parsed.error
      } catch {
        message = body
      }
    }
    throw new Error(message)
  }
  if (response.status === 204) return undefined as T
  const text = await response.text()
  if (!text) return undefined as T
  return JSON.parse(text) as T
}

function displayName(person: { firstName?: string; lastName?: string; email?: string; phone?: string }, id: number) {
  const name = [person.firstName, person.lastName].filter(Boolean).join(" ").trim()
  return name || person.email || person.phone || `User ${id}`
}

function statusVariant(status?: string): "default" | "secondary" | "destructive" | "outline" {
  if (status === "ACTIVE" || status === "APPROVED") return "default"
  if (status === "SUSPENDED" || status === "REJECTED") return "destructive"
  return "secondary"
}

export default function CompanyAdminPage() {
  const { user, isAuthenticated, isLoading: authLoading, isSuperAdmin } = useAuth()
  const router = useRouter()
  const { toast } = useToast()

  const [companies, setCompanies] = useState<Company[]>([])
  const [selectedCompanyId, setSelectedCompanyId] = useState<number | null>(null)
  const [staff, setStaff] = useState<CompanyStaff[]>([])
  const [accessRequests, setAccessRequests] = useState<CompanyRequest[]>([])
  const [adminRequests, setAdminRequests] = useState<AdminRequest[]>([])
  const [globalAdminRequests, setGlobalAdminRequests] = useState<AdminRequest[]>([])
  const [activeTab, setActiveTab] = useState("companies")
  const [roleDrafts, setRoleDrafts] = useState<Record<number, Role>>({})
  const [loading, setLoading] = useState(true)
  const [busyAction, setBusyAction] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const busyRef = useRef(false)

  // New company form
  const [newCompany, setNewCompany] = useState({
    companyName: "",
    email: "",
    phone: "",
    address: "",
    city: "",
    status: "ACTIVE" as CompanyStatus,
  })

  // Super-admin lookup/grant
  const [superAdminUserId, setSuperAdminUserId] = useState("")
  const [lookedUpUser, setLookedUpUser] = useState<NexxUserLookup | null>(null)

  const isCompanyAdmin = user?.companyUserRole?.toUpperCase() === "ADMIN"
  const ownCompanyId = user?.companyId ?? null
  const effectiveCompanyId = isSuperAdmin ? selectedCompanyId : ownCompanyId
  const selectedCompany = companies.find((c) => c.id === effectiveCompanyId) ?? null
  const canManageCompany = isSuperAdmin || (isCompanyAdmin && ownCompanyId != null)

  useEffect(() => {
    if (!isSuperAdmin) return
    const stored = window.localStorage.getItem(SELECTED_COMPANY_KEY)
    if (stored && !Number.isNaN(Number(stored))) {
      setSelectedCompanyId(Number(stored))
    }
  }, [isSuperAdmin])

  useEffect(() => {
    if (isSuperAdmin && selectedCompanyId != null) {
      window.localStorage.setItem(SELECTED_COMPANY_KEY, String(selectedCompanyId))
    }
  }, [isSuperAdmin, selectedCompanyId])

  const loadGlobalData = useCallback(async (showSpinner = true) => {
    if (!isSuperAdmin) return
    if (showSpinner) setLoading(true)
    try {
      const [nextCompanies, nextGlobalRequests] = await Promise.all([
        adminApi<Company[]>(`/main/super-admin/companies`),
        adminApi<AdminRequest[]>(`/main/super-admin/admin-access-requests`),
      ])
      setCompanies(nextCompanies)
      setGlobalAdminRequests(nextGlobalRequests)
      setSelectedCompanyId((current) => {
        if (current && nextCompanies.some((c) => c.id === current)) return current
        const stored = typeof window !== "undefined" ? window.localStorage.getItem(SELECTED_COMPANY_KEY) : null
        const storedId = stored ? Number(stored) : null
        if (storedId && nextCompanies.some((c) => c.id === storedId)) return storedId
        return nextCompanies[0]?.id ?? null
      })
      setError(null)
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load super admin data")
      throw loadError
    } finally {
      setLoading(false)
    }
  }, [isSuperAdmin])

  const loadCompanyData = useCallback(async (showSpinner = true) => {
    if (!effectiveCompanyId || !canManageCompany) return
    if (showSpinner) setLoading(true)
    try {
      const base = `/main/company-admin/companies/${effectiveCompanyId}`
      const [nextStaff, nextAccessRequests, nextAdminRequests] = await Promise.all([
        adminApi<CompanyStaff[]>(`${base}/staff`),
        adminApi<CompanyRequest[]>(`${base}/access-requests`),
        adminApi<AdminRequest[]>(`${base}/admin-access-requests`),
      ])
      setStaff(nextStaff)
      setAccessRequests(nextAccessRequests)
      setAdminRequests(nextAdminRequests)
      setRoleDrafts(Object.fromEntries(nextStaff.map((member) => [member.id, member.role ?? "WORKER"])))
      setError(null)
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load company management data")
      throw loadError
    } finally {
      setLoading(false)
    }
  }, [canManageCompany, effectiveCompanyId])

  const refresh = useCallback(async (showSpinner = true) => {
    if (isSuperAdmin) {
      await loadGlobalData(showSpinner)
      if (effectiveCompanyId) await loadCompanyData(false)
      return
    }
    await loadCompanyData(showSpinner)
  }, [effectiveCompanyId, isSuperAdmin, loadCompanyData, loadGlobalData])

  useEffect(() => {
    if (authLoading) return
    if (isSuperAdmin) {
      void loadGlobalData().catch(() => undefined)
      setActiveTab("companies")
      return
    }
    if (ownCompanyId && isCompanyAdmin) {
      void loadCompanyData().catch(() => undefined)
      setActiveTab("users")
      return
    }
    setLoading(false)
  }, [authLoading, isSuperAdmin, ownCompanyId, isCompanyAdmin, loadGlobalData, loadCompanyData])

  useEffect(() => {
    if (!isSuperAdmin || !effectiveCompanyId) return
    void loadCompanyData(false).catch(() => undefined)
  }, [isSuperAdmin, effectiveCompanyId, loadCompanyData])

  const performAction = useCallback(async (key: string, action: () => Promise<void>, successMessage: string) => {
    if (busyRef.current) return
    busyRef.current = true
    setBusyAction(key)
    setError(null)
    try {
      await action()
      await refresh(false)
      toast({ title: "Success", description: successMessage })
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "The action could not be completed")
    } finally {
      busyRef.current = false
      setBusyAction(null)
    }
  }, [refresh, toast])

  const companyBase = effectiveCompanyId ? `/main/company-admin/companies/${effectiveCompanyId}` : ""

  if (authLoading || loading || !isAuthenticated) {
    return (
      <main className="min-h-screen bg-background">
        <AppHeader showViewSwitcher={false} />
        <div className="mx-auto max-w-6xl space-y-4 p-6">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      </main>
    )
  }

  if (!user || (!isSuperAdmin && (!ownCompanyId || !isCompanyAdmin))) {
    return (
      <main className="min-h-screen bg-background">
        <AppHeader showViewSwitcher={false} />
        <div className="mx-auto max-w-2xl p-6">
          <Alert variant="destructive">
            <ShieldCheck />
            <AlertTitle>Administrator access required</AlertTitle>
            <AlertDescription>
              This area is available only to company administrators or super administrators.
            </AlertDescription>
          </Alert>
          <Button className="mt-4" variant="outline" onClick={() => router.push("/")}>
            <ArrowLeft /> Back to fleet
          </Button>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-background">
      <AppHeader showViewSwitcher={false} />
      <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Button variant="outline" size="icon" aria-label="Back to fleet" onClick={() => router.push("/")}>
              <ArrowLeft />
            </Button>
            <div>
              <h1 className="text-2xl font-semibold">
                {isSuperAdmin ? "Super admin console" : "Company user management"}
              </h1>
              <p className="text-sm text-muted-foreground">
                {isSuperAdmin
                  ? "Manage companies globally, approve access, and administer any company."
                  : user.companyName || "Your company"}
              </p>
            </div>
          </div>
          <Button variant="outline" disabled={busyAction !== null} onClick={() => void refresh().catch(() => undefined)}>
            <RefreshCw /> Refresh
          </Button>
        </div>

        {error && (
          <Alert variant="destructive">
            <AlertTitle>Could not complete the request</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {isSuperAdmin && (
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList className="w-full flex-wrap h-auto sm:w-auto">
              <TabsTrigger value="companies"><Building2 /> Companies ({companies.length})</TabsTrigger>
              <TabsTrigger value="admin-requests"><ShieldCheck /> Admin requests ({globalAdminRequests.length})</TabsTrigger>
              <TabsTrigger value="company"><Users /> Company management</TabsTrigger>
              <TabsTrigger value="super-admins"><UserCog /> Super admins</TabsTrigger>
            </TabsList>

            <TabsContent value="companies" className="mt-4 space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Create company</CardTitle>
                  <CardDescription>Create a company directly. Super admins do not need to belong to a company.</CardDescription>
                </CardHeader>
                <CardContent className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1 sm:col-span-2">
                    <Label htmlFor="companyName">Company name</Label>
                    <Input id="companyName" value={newCompany.companyName} onChange={(e) => setNewCompany((c) => ({ ...c, companyName: e.target.value }))} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="companyEmail">Email</Label>
                    <Input id="companyEmail" value={newCompany.email} onChange={(e) => setNewCompany((c) => ({ ...c, email: e.target.value }))} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="companyPhone">Phone</Label>
                    <Input id="companyPhone" value={newCompany.phone} onChange={(e) => setNewCompany((c) => ({ ...c, phone: e.target.value }))} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="companyAddress">Address</Label>
                    <Input id="companyAddress" value={newCompany.address} onChange={(e) => setNewCompany((c) => ({ ...c, address: e.target.value }))} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="companyCity">City</Label>
                    <Input id="companyCity" value={newCompany.city} onChange={(e) => setNewCompany((c) => ({ ...c, city: e.target.value }))} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="companyStatus">Status</Label>
                    <select id="companyStatus" className="h-9 w-full rounded-md border bg-background px-3 text-sm" value={newCompany.status} onChange={(e) => setNewCompany((c) => ({ ...c, status: e.target.value as CompanyStatus }))}>
                      <option value="ACTIVE">ACTIVE</option>
                      <option value="INACTIVE">INACTIVE</option>
                      <option value="SUSPENDED">SUSPENDED</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <Button
                      disabled={busyAction !== null || !newCompany.companyName.trim()}
                      onClick={() => void performAction(
                        "create-company",
                        async () => {
                          await adminApi<Company>("/main/super-admin/companies", {
                            method: "POST",
                            body: JSON.stringify(newCompany),
                          })
                          setNewCompany({ companyName: "", email: "", phone: "", address: "", city: "", status: "ACTIVE" })
                        },
                        "Company created",
                      )}
                    >
                      {busyAction === "create-company" ? <Loader2 className="animate-spin" /> : <Plus />}
                      Create company
                    </Button>
                  </div>
                </CardContent>
              </Card>

              {companies.length === 0 ? (
                <Card><CardContent className="py-8 text-center text-sm text-muted-foreground">No companies found.</CardContent></Card>
              ) : companies.map((company) => (
                <Card key={company.id} className={company.id === effectiveCompanyId ? "border-primary/40" : undefined}>
                  <CardContent className="flex flex-col gap-4 py-5 md:flex-row md:items-center md:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium">{company.companyName}</p>
                        <Badge variant={statusVariant(company.status)}>{company.status || "UNKNOWN"}</Badge>
                        {company.id === effectiveCompanyId && <Badge variant="outline">Selected</Badge>}
                      </div>
                      <p className="truncate text-sm text-muted-foreground">
                        {[`Code ${company.companyCode}`, company.email, company.phone, company.city].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button variant="outline" onClick={() => { setSelectedCompanyId(company.id); setActiveTab("company") }}>
                        <Users /> Manage
                      </Button>
                      {company.status !== "ACTIVE" && (
                        <Button
                          variant="outline"
                          disabled={busyAction !== null}
                          onClick={() => void performAction(
                            `company-status:${company.id}:ACTIVE`,
                            () => adminApi<void>(`/main/super-admin/companies/${company.id}/status`, { method: "PUT", body: JSON.stringify({ status: "ACTIVE" }) }),
                            "Company activated",
                          )}
                        >
                          Activate
                        </Button>
                      )}
                      {company.status !== "SUSPENDED" && (
                        <Button
                          variant="outline"
                          disabled={busyAction !== null}
                          onClick={() => void performAction(
                            `company-status:${company.id}:SUSPENDED`,
                            () => adminApi<void>(`/main/super-admin/companies/${company.id}/status`, { method: "PUT", body: JSON.stringify({ status: "SUSPENDED" }) }),
                            "Company suspended",
                          )}
                        >
                          Suspend
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </TabsContent>

            <TabsContent value="admin-requests" className="mt-4 space-y-3">
              <Card>
                <CardHeader>
                  <CardTitle>Company admin requests</CardTitle>
                  <CardDescription>Approve or reject pending administrator access requests across all companies.</CardDescription>
                </CardHeader>
              </Card>
              {globalAdminRequests.length === 0 ? (
                <Card><CardContent className="py-8 text-center text-sm text-muted-foreground">No pending company administrator requests.</CardContent></Card>
              ) : globalAdminRequests.map((request) => (
                <RequestCard
                  key={request.id}
                  title={displayName(request, request.nexxauthUserId)}
                  detail={[request.email, request.phone, request.companyName ? `Company ${request.companyName}` : null, request.companyCode ? `Code ${request.companyCode}` : null].filter(Boolean).join(" · ")}
                  role="ADMIN"
                  busy={busyAction !== null}
                  admin
                  onApprove={() => {
                    if (window.confirm(`Grant company administrator access to ${displayName(request, request.nexxauthUserId)}?`)) {
                      void performAction(
                        `global-admin-approve:${request.id}`,
                        () => adminApi<void>(`/main/super-admin/admin-access-requests/${request.id}/approve`, { method: "POST" }),
                        "Company administrator request approved",
                      )
                    }
                  }}
                  onReject={() => void performAction(
                    `global-admin-reject:${request.id}`,
                    () => adminApi<void>(`/main/super-admin/admin-access-requests/${request.id}/reject`, { method: "POST", body: JSON.stringify({}) }),
                    "Company administrator request rejected",
                  )}
                />
              ))}
            </TabsContent>

            <TabsContent value="company" className="mt-4 space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Company management</CardTitle>
                  <CardDescription>Select a company to manage its users and access requests. Super admins can manage any company.</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <div className="flex-1 space-y-1">
                    <Label htmlFor="companySelect">Company</Label>
                    <select
                      id="companySelect"
                      className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                      value={effectiveCompanyId ?? ""}
                      onChange={(e) => setSelectedCompanyId(e.target.value ? Number(e.target.value) : null)}
                    >
                      <option value="">Select a company</option>
                      {companies.map((company) => (
                        <option key={company.id} value={company.id}>
                          {company.companyName} ({company.companyCode})
                        </option>
                      ))}
                    </select>
                  </div>
                  {selectedCompany && (
                    <div className="text-sm text-muted-foreground">
                      Managing <span className="font-medium text-foreground">{selectedCompany.companyName}</span> · {selectedCompany.companyCode}
                    </div>
                  )}
                </CardContent>
              </Card>

              {!effectiveCompanyId ? (
                <Card><CardContent className="py-8 text-center text-sm text-muted-foreground">Select a company to manage its users and requests.</CardContent></Card>
              ) : (
                <CompanyManagementTabs
                  staff={staff}
                  accessRequests={accessRequests}
                  adminRequests={adminRequests}
                  roleDrafts={roleDrafts}
                  setRoleDrafts={setRoleDrafts}
                  busyAction={busyAction}
                  currentUserId={user.userId}
                  companyBase={companyBase}
                  performAction={performAction}
                />
              )}
            </TabsContent>

            <TabsContent value="super-admins" className="mt-4 space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Add or manage a super admin</CardTitle>
                  <CardDescription>
                    Super admins are global Nexxauth users. Enter an existing Nexxauth user ID to grant or revoke the SUPER_ADMIN role. This does not require company registration.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                    <div className="flex-1 space-y-1">
                      <Label htmlFor="superAdminUserId">Nexxauth user ID</Label>
                      <Input
                        id="superAdminUserId"
                        value={superAdminUserId}
                        onChange={(e) => setSuperAdminUserId(e.target.value)}
                        placeholder="e.g. 123"
                      />
                    </div>
                    <Button
                      variant="outline"
                      disabled={busyAction !== null || !superAdminUserId.trim()}
                      onClick={() => void performAction(
                        "lookup-user",
                        async () => {
                          const lookedUp = await adminApi<NexxUserLookup>(`/main/super-admin/users/${superAdminUserId.trim()}`)
                          setLookedUpUser(lookedUp)
                        },
                        "User loaded",
                      )}
                    >
                      {busyAction === "lookup-user" ? <Loader2 className="animate-spin" /> : null}
                      Look up user
                    </Button>
                  </div>

                  {lookedUpUser && (
                    <div className="rounded-md border p-3 space-y-3">
                      <div>
                        <p className="font-medium">{displayName(lookedUpUser, lookedUpUser.userId)}</p>
                        <p className="text-sm text-muted-foreground">
                          {[lookedUpUser.email, lookedUpUser.phone, `ID ${lookedUpUser.userId}`].filter(Boolean).join(" · ")}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {(lookedUpUser.roles ?? []).length === 0 ? (
                            <Badge variant="secondary">No roles</Badge>
                          ) : (lookedUpUser.roles ?? []).map((role) => (
                            <Badge key={role} variant={role.toUpperCase() === "SUPER_ADMIN" ? "default" : "secondary"}>{role}</Badge>
                          ))}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          disabled={busyAction !== null}
                          onClick={() => void performAction(
                            `grant-super-admin:${lookedUpUser.userId}`,
                            async () => {
                              await adminApi<void>(`/main/super-admin/users/${lookedUpUser.userId}/super-admin`, { method: "POST" })
                              const refreshed = await adminApi<NexxUserLookup>(`/main/super-admin/users/${lookedUpUser.userId}`)
                              setLookedUpUser(refreshed)
                            },
                            "Super admin access granted",
                          )}
                        >
                          <ShieldCheck /> Grant super admin
                        </Button>
                        <Button
                          variant="outline"
                          disabled={busyAction !== null}
                          onClick={() => void performAction(
                            `revoke-super-admin:${lookedUpUser.userId}`,
                            async () => {
                              await adminApi<void>(`/main/super-admin/users/${lookedUpUser.userId}/super-admin`, { method: "DELETE" })
                              const refreshed = await adminApi<NexxUserLookup>(`/main/super-admin/users/${lookedUpUser.userId}`)
                              setLookedUpUser(refreshed)
                            },
                            "Super admin access revoked",
                          )}
                        >
                          Revoke super admin
                        </Button>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        )}

        {!isSuperAdmin && (
          <CompanyManagementTabs
            staff={staff}
            accessRequests={accessRequests}
            adminRequests={adminRequests}
            roleDrafts={roleDrafts}
            setRoleDrafts={setRoleDrafts}
            busyAction={busyAction}
            currentUserId={user.userId}
            companyBase={companyBase}
            performAction={performAction}
          />
        )}
      </div>
    </main>
  )
}

function CompanyManagementTabs({
  staff,
  accessRequests,
  adminRequests,
  roleDrafts,
  setRoleDrafts,
  busyAction,
  currentUserId,
  companyBase,
  performAction,
}: {
  staff: CompanyStaff[]
  accessRequests: CompanyRequest[]
  adminRequests: AdminRequest[]
  roleDrafts: Record<number, Role>
  setRoleDrafts: React.Dispatch<React.SetStateAction<Record<number, Role>>>
  busyAction: string | null
  currentUserId: number
  companyBase: string
  performAction: (key: string, action: () => Promise<void>, successMessage: string) => Promise<void>
}) {
  const [tab, setTab] = useState("users")

  return (
    <Tabs value={tab} onValueChange={setTab}>
      <TabsList className="w-full sm:w-auto">
        <TabsTrigger value="users"><Users /> Users ({staff.length})</TabsTrigger>
        <TabsTrigger value="requests"><UserRound /> User requests ({accessRequests.length})</TabsTrigger>
        <TabsTrigger value="admin-requests"><ShieldCheck /> Admin requests ({adminRequests.length})</TabsTrigger>
      </TabsList>

      <TabsContent value="users" className="mt-4 space-y-3">
        {staff.length === 0 ? (
          <Card><CardContent className="py-8 text-center text-sm text-muted-foreground">No company members found.</CardContent></Card>
        ) : staff.map((member) => {
          const isSelf = member.id === currentUserId
          const role = member.role ?? "WORKER"
          const isProtectedSupervisor = role === "SUPERVISOR"
          const isBusy = busyAction !== null
          return (
            <Card key={member.id}>
              <CardContent className="flex flex-col gap-4 py-5 md:flex-row md:items-center md:justify-between">
                <div className="min-w-0">
                  <p className="font-medium">{displayName(member, member.id)}</p>
                  <p className="truncate text-sm text-muted-foreground">
                    {[member.email, member.phone].filter(Boolean).join(" · ") || `User ID ${member.id}`}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-full bg-secondary px-2 py-1">{role.replaceAll("_", " ")}</span>
                    {member.status && <span className="text-muted-foreground">{member.status}</span>}
                    {member.vehicle && (
                      <span className="inline-flex items-center gap-1 text-muted-foreground">
                        <CarFront className="h-3.5 w-3.5" />
                        {member.vehicle.licensePlate || `Vehicle ${member.vehicle.id}`}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {member.vehicle && role === "DRIVER" && (
                    <Button
                      variant="outline"
                      disabled={isBusy}
                      onClick={() => void performAction(
                        `unassign:${member.id}`,
                        () => adminApi<void>(`${companyBase}/staff/${member.id}/driver-assignments`, { method: "DELETE" }),
                        "Driver vehicle assignment removed",
                      )}
                    >
                      {busyAction === `unassign:${member.id}` ? <Loader2 className="animate-spin" /> : <CarFront />}
                      Remove car
                    </Button>
                  )}
                  {!isProtectedSupervisor && (
                    <>
                      <select
                        aria-label={`Role for ${displayName(member, member.id)}`}
                        className="h-9 rounded-md border bg-background px-3 text-sm"
                        value={roleDrafts[member.id] ?? role}
                        disabled={isSelf || isBusy}
                        onChange={(event) => setRoleDrafts((current) => ({
                          ...current,
                          [member.id]: event.target.value as Role,
                        }))}
                      >
                        <option value="FLEET_MANAGER">FLEET_MANAGER</option>
                        <option value="DRIVER">DRIVER</option>
                        <option value="WORKER">WORKER</option>
                      </select>
                      <Button
                        variant="outline"
                        disabled={isSelf || isBusy || roleDrafts[member.id] === role}
                        onClick={() => void performAction(
                          `role:${member.id}`,
                          async () => {
                            await adminApi<CompanyStaff>(`${companyBase}/staff/${member.id}/role`, {
                              method: "PUT",
                              body: JSON.stringify({ role: roleDrafts[member.id] }),
                            })
                          },
                          "Company role updated",
                        )}
                      >
                        {busyAction === `role:${member.id}` ? <Loader2 className="animate-spin" /> : null}
                        Update role
                      </Button>
                      <Button
                        variant="destructive"
                        disabled={isSelf || isBusy}
                        onClick={() => {
                          if (window.confirm(`Remove ${displayName(member, member.id)} from this company?`)) {
                            void performAction(
                              `remove:${member.id}`,
                              () => adminApi<void>(`${companyBase}/staff/${member.id}`, { method: "DELETE" }),
                              "User removed from company",
                            )
                          }
                        }}
                      >
                        {busyAction === `remove:${member.id}` ? <Loader2 className="animate-spin" /> : null}
                        Remove user
                      </Button>
                    </>
                  )}
                  {isSelf && <span className="text-xs text-muted-foreground">You cannot change your own access.</span>}
                  {isProtectedSupervisor && <span className="text-xs text-muted-foreground">Supervisor access is managed separately.</span>}
                </div>
              </CardContent>
            </Card>
          )
        })}
      </TabsContent>

      <TabsContent value="requests" className="mt-4 space-y-3">
        {accessRequests.length === 0 ? (
          <Card><CardContent className="py-8 text-center text-sm text-muted-foreground">No pending company user requests.</CardContent></Card>
        ) : accessRequests.map((request) => (
          <RequestCard
            key={request.id}
            title={displayName(request, request.nexxauthUserId)}
            detail={[request.email, request.phone].filter(Boolean).join(" · ")}
            role={request.role}
            busy={busyAction !== null}
            onApprove={() => void performAction(
              `access-approve:${request.id}`,
              () => adminApi<void>(`${companyBase}/access-requests/${request.id}/approve`, { method: "POST" }),
              "Company user request approved",
            )}
            onReject={() => void performAction(
              `access-reject:${request.id}`,
              () => adminApi<void>(`${companyBase}/access-requests/${request.id}/reject`, { method: "POST", body: JSON.stringify({}) }),
              "Company user request rejected",
            )}
          />
        ))}
      </TabsContent>

      <TabsContent value="admin-requests" className="mt-4 space-y-3">
        {adminRequests.length === 0 ? (
          <Card><CardContent className="py-8 text-center text-sm text-muted-foreground">No pending company administrator requests.</CardContent></Card>
        ) : adminRequests.map((request) => (
          <RequestCard
            key={request.id}
            title={displayName(request, request.nexxauthUserId)}
            detail={[request.email, request.phone, `Company code ${request.companyCode}`].filter(Boolean).join(" · ")}
            role="ADMIN"
            busy={busyAction !== null}
            admin
            onApprove={() => {
              if (window.confirm(`Grant company administrator access to ${displayName(request, request.nexxauthUserId)}?`)) {
                void performAction(
                  `admin-approve:${request.id}`,
                  () => adminApi<void>(`${companyBase}/admin-access-requests/${request.id}/approve`, { method: "POST" }),
                  "Company administrator request approved",
                )
              }
            }}
            onReject={() => void performAction(
              `admin-reject:${request.id}`,
              () => adminApi<void>(`${companyBase}/admin-access-requests/${request.id}/reject`, { method: "POST", body: JSON.stringify({}) }),
              "Company administrator request rejected",
            )}
          />
        ))}
      </TabsContent>
    </Tabs>
  )
}

function RequestCard({
  title,
  detail,
  role,
  busy,
  admin = false,
  onApprove,
  onReject,
}: {
  title: string
  detail: string
  role?: Role | null | string
  busy: boolean
  admin?: boolean
  onApprove: () => void
  onReject: () => void
}) {
  return (
    <Card>
      <CardHeader className="pb-0">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle>{title}</CardTitle>
            <CardDescription className="mt-1">{detail || "No contact information provided"}</CardDescription>
          </div>
          {role && <span className="rounded-full bg-secondary px-2 py-1 text-xs">{String(role).replaceAll("_", " ")}</span>}
        </div>
      </CardHeader>
      <CardContent className="flex gap-2 pt-4">
        <Button disabled={busy} onClick={onApprove}>
          {busy ? <Loader2 className="animate-spin" /> : admin ? <ShieldCheck /> : <UserRound />}
          {admin ? "Approve admin" : "Approve user"}
        </Button>
        <Button variant="outline" disabled={busy} onClick={onReject}>Reject</Button>
      </CardContent>
    </Card>
  )
}
