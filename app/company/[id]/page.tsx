"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import { HOME_HREF, goBack } from "@/lib/navigation"
import {
  Activity,
  Building2,
  CarFront,
  Check,
  ChevronRight,
  Hash,
  Loader2,
  Mail,
  MapPin,
  Package,
  Phone,
  Settings,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from "lucide-react"
import AppHeader from "@/components/app-header"
import { UserManagementPanel } from "@/components/user-management"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Card, CardContent } from "@/components/ui/card"
import { SettingsRow, SettingsSection } from "@/components/settings/settings-section"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useToast } from "@/hooks/use-toast"
import { useAuth } from "@/context/auth-context"
import { useCompanyCars } from "@/hooks/use-company-cars"
import { ALL_PACKAGE_STATUSES, useCompanyPackages } from "@/hooks/use-company-packages"
import { useSuperAdminCompany } from "@/hooks/use-super-admin-company"
import { setSelectedCompanyId } from "@/lib/super-admin-company"
import { statusVariant } from "@/lib/super-admin-api"
import { managementApi, type AdminRequest, type CompanyRequest, type CompanyStaff } from "@/lib/user-management"

const emptySettings = {
  companyName: "",
  email: "",
  phone: "",
  address: "",
  city: "",
}

function localDateString(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

function Metric({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: typeof CarFront
  label: string
  value: string | number
  hint?: string
}) {
  return (
    <Card className="gap-0 py-0">
      <CardContent className="flex items-start justify-between gap-2 px-4 py-3">
        <div className="min-w-0">
          <p className="truncate text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
          <p className="mt-0.5 text-xl font-semibold sm:text-2xl">{value}</p>
          {hint ? <p className="mt-0.5 truncate text-xs text-muted-foreground">{hint}</p> : null}
        </div>
        <div className="rounded-xl bg-primary/10 p-2 text-primary">
          <Icon className="h-4 w-4" />
        </div>
      </CardContent>
    </Card>
  )
}

export default function CompanyOverviewPage() {
  const params = useParams()
  const router = useRouter()
  const { toast } = useToast()
  const { user, isAuthenticated, isLoading: authLoading, isSuperAdmin } = useAuth()
  const companyId = Number(params.id)

  // The same page serves super admins and the company's own administrators.
  const isCompanyAdmin = user?.companyUserRole?.toUpperCase() === "ADMIN"
  const canViewCompany = isSuperAdmin || (isCompanyAdmin && user?.companyId === companyId)

  useEffect(() => {
    if (isSuperAdmin && Number.isFinite(companyId) && companyId > 0) setSelectedCompanyId(companyId)
  }, [isSuperAdmin, companyId])

  const { company: loadedCompany, loading: companyLoading, error: companyError, refetch: refetchCompany } = useSuperAdminCompany(
    companyId,
    isSuperAdmin && isAuthenticated,
  )
  // Company admins read their company from the session instead of the global list.
  // Memoised so effects that depend on `company` do not loop.
  const company = useMemo(
    () =>
      loadedCompany ??
      (isSuperAdmin || !canViewCompany
        ? null
        : {
            id: companyId,
            companyName: user?.companyName ?? "Your company",
            companyCode: "",
            status: "ACTIVE",
          }),
    [loadedCompany, isSuperAdmin, canViewCompany, companyId, user?.companyName],
  )
  const { cars } = useCompanyCars({
    companyId: canViewCompany ? companyId : null,
  })

  const [staff, setStaff] = useState<CompanyStaff[]>([])
  const [accessRequests, setAccessRequests] = useState<CompanyRequest[]>([])
  const [adminRequests, setAdminRequests] = useState<AdminRequest[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState("users")

  // /company/1?tab=users opens the users tab directly. Ignore old links to
  // the removed vehicles tab.
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("tab")
    if (requested === "users" || requested === "settings") setTab(requested)
  }, [])
  const [settingsForm, setSettingsForm] = useState(emptySettings)
  const [editingCompany, setEditingCompany] = useState(false)

  const resetSettingsForm = useCallback(() => {
    if (!company) return
    setSettingsForm({
      companyName: company.companyName ?? "",
      email: company.email ?? "",
      phone: company.phone ?? "",
      address: company.address ?? "",
      city: company.city ?? "",
    })
  }, [company])

  useEffect(() => {
    // Keep what the user typed: the company record refreshes in the background.
    if (editingCompany) return
    resetSettingsForm()
  }, [resetSettingsForm, editingCompany])

  const endDate = useMemo(() => localDateString(new Date()), [])
  const startDate = useMemo(() => {
    const date = new Date()
    date.setDate(date.getDate() - 30)
    return localDateString(date)
  }, [])
  const { data: packageActivity } = useCompanyPackages({
    companyId: canViewCompany ? companyId : null,
    startDate,
    endDate,
    statuses: [...ALL_PACKAGE_STATUSES],
    enabled: canViewCompany && !!companyId,
  })

  const loadManagement = useCallback(
    async () => {
      if (!companyId) return
      try {
        const base = `/main/company-admin/companies/${companyId}`
        const [nextStaff, nextAccess, nextAdmin] = await Promise.all([
          managementApi<CompanyStaff[]>(`${base}/staff`),
          managementApi<CompanyRequest[]>(`${base}/access-requests`),
          managementApi<CompanyRequest[]>(`${base}/admin-access-requests`),
        ])
        setStaff(nextStaff)
        setAccessRequests(nextAccess)
        setAdminRequests(nextAdmin)
        setError(null)
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "Could not load company details")
      }
    },
    [companyId],
  )

  useEffect(() => {
    if (!isAuthenticated || !canViewCompany) return
    void loadManagement()
  }, [isAuthenticated, canViewCompany, loadManagement])

  const run = useCallback(
    async (key: string, action: () => Promise<void>, success: string) => {
      if (busy) return
      setBusy(key)
      setError(null)
      try {
        await action()
        await loadManagement()
        toast({ title: "Success", description: success })
      } catch (actionError) {
        setError(actionError instanceof Error ? actionError.message : "The action could not be completed")
      } finally {
        setBusy(null)
      }
    },
    [busy, loadManagement, toast],
  )

  const changeCompanyStatus = (status: "ACTIVE" | "SUSPENDED") =>
    void run(
      `company:${status}`,
      async () => {
        await managementApi(`/main/super-admin/companies/${companyId}/status`, {
          method: "PUT",
          body: JSON.stringify({ status }),
        })
        refetchCompany()
      },
      status === "ACTIVE" ? "Company activated" : "Company suspended",
    )

  const [deleteOpen, setDeleteOpen] = useState(false)

  const deleteCompany = async () => {
    setBusy("company:DELETE")
    setError(null)
    try {
      await managementApi(`/main/super-admin/companies/${companyId}`, { method: "DELETE" })
      setDeleteOpen(false)
      toast({ title: "Company deleted", description: `${company?.companyName ?? "The company"} was removed.` })
      // The company list and the header's Users link both use the stored
      // company. Forget the deleted one, then open the list, which is the
      // result of this action (and home for a super admin).
      if (isSuperAdmin) setSelectedCompanyId(null)
      router.push(HOME_HREF)
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Could not delete the company")
    } finally {
      setBusy(null)
    }
  }

  const saveSettings = async () => {
    if (!company) return
    if (!settingsForm.companyName.trim()) {
      setError("Company name is required.")
      return
    }
    setBusy("settings:save")
    setError(null)
    try {
      // Details only. Status has its own action, so a stale form value can
      // never put an old status back.
      await managementApi(`/main/super-admin/companies/${company.id}`, {
        method: "PUT",
        body: JSON.stringify({
          companyName: settingsForm.companyName.trim(),
          email: settingsForm.email.trim() || undefined,
          phone: settingsForm.phone.trim() || undefined,
          address: settingsForm.address.trim() || undefined,
          city: settingsForm.city.trim() || undefined,
        }),
      })
      refetchCompany()
      setEditingCompany(false)
      toast({ title: "Company updated", description: "Company details were saved." })
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save company details")
    } finally {
      setBusy(null)
    }
  }

  const metrics = useMemo(() => {
    const online = cars.filter((car) => car.isOnline).length
    const activeTrips = cars.filter((car) => car.currentTrip).length
    return {
      vehicles: cars.length,
      online,
      activeTrips,
      staff: staff.length,
      requests: accessRequests.length + adminRequests.length,
      // The tile says "30 days", so it counts every package in that window,
      // not only the ones still in progress.
      packages: packageActivity.totalPackages,
    }
  }, [cars, staff.length, accessRequests.length, adminRequests.length, packageActivity.totalPackages])

  if (authLoading || (isSuperAdmin && companyLoading && !company)) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-background">
        <div className="mx-auto w-full max-w-5xl space-y-4 p-4">
          <Skeleton className="h-16 w-full rounded-2xl" />
          <Skeleton className="h-24 w-full rounded-2xl" />
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
      </div>
    )
  }

  if (!isAuthenticated) return null

  if (!canViewCompany) {
    return (
      <main className="min-h-screen bg-background p-6">
        <div className="mx-auto max-w-2xl">
          <Alert variant="destructive" className="rounded-2xl">
            <AlertTitle>Access denied</AlertTitle>
            <AlertDescription>You can only open your own company.</AlertDescription>
          </Alert>
          <Button className="mt-4 rounded-full" variant="outline" onClick={() => goBack(router)}>
            Go to dashboard
          </Button>
        </div>
      </main>
    )
  }

  if (isSuperAdmin && (companyError || !company)) {
    return (
      <main className="min-h-screen bg-background p-6">
        <div className="mx-auto max-w-2xl">
          <Alert variant="destructive">
            <AlertTitle>Could not open company</AlertTitle>
            <AlertDescription>{companyError || "Company not found."}</AlertDescription>
          </Alert>
          <Button className="mt-4" variant="outline" onClick={() => goBack(router)}>
            Back to companies
          </Button>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-background">
      <AppHeader showViewSwitcher={false} />
      <div className="mx-auto max-w-5xl space-y-5 p-4 pb-16 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold">{company.companyName}</h1>
              {company.status ? (
                <Badge variant={statusVariant(company.status)}>{company.status}</Badge>
              ) : null}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {[
                company.companyCode ? `Code ${company.companyCode}` : null,
                company.email,
                company.phone,
                company.city,
              ]
                .filter(Boolean)
                .join(" · ") || "Company workspace"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" className="rounded-full" onClick={() => setTab("users")}>
              <Users /> Users
            </Button>
            {/* A company admin's own fleet is home; a super admin opens the
                company's fleet page. */}
            <Button
              className="rounded-full"
              onClick={() => router.push(isSuperAdmin ? `/company/${company.id}/fleet` : HOME_HREF)}
            >
              Live fleet <ChevronRight />
            </Button>
          </div>
        </div>

        {error && (
          <Alert variant="destructive">
            <AlertTitle>Could not complete the request</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Metric icon={CarFront} label="Vehicles" value={metrics.vehicles} hint={`${metrics.online} online`} />
          <Metric icon={Activity} label="Trips" value={metrics.activeTrips} hint="Moving now" />
          <Metric icon={Users} label="Users" value={metrics.staff} hint={`${metrics.requests} pending`} />
          <Metric icon={Package} label="Packages" value={metrics.packages} hint="30 days" />
        </div>

        <Tabs value={tab} onValueChange={setTab} className="space-y-4">
          <TabsList className="h-auto w-full flex-wrap justify-start p-1 sm:w-auto">
            <TabsTrigger value="users">
              <Users /> Users ({staff.length})
            </TabsTrigger>
            <TabsTrigger value="settings">
              <Settings /> Settings
            </TabsTrigger>
          </TabsList>

          <TabsContent value="users" className="mt-2">
            <UserManagementPanel
              companyId={companyId}
              staff={staff}
              accessRequests={accessRequests}
              adminRequests={adminRequests}
              loading={false}
              busy={busy}
              isSuperAdmin={isSuperAdmin}
              viewerRole={isSuperAdmin ? null : user?.companyUserRole}
              currentUserId={user?.userId}
              performAction={run}
            />
          </TabsContent>

          <TabsContent value="settings" className="space-y-4">
            {company ? (
            <>
            <SettingsSection
              icon={Building2}
              title="Company details"
              canEdit={isSuperAdmin}
              editing={editingCompany}
              saving={busy === "settings:save"}
              onEdit={() => setEditingCompany(true)}
              onCancel={() => {
                resetSettingsForm()
                setEditingCompany(false)
              }}
              onSave={() => void saveSettings()}
            >
              {editingCompany ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="settingsCompanyName">Company name</Label>
                  <Input
                    id="settingsCompanyName"
                    disabled={!isSuperAdmin}
                    value={settingsForm.companyName}
                    onChange={(event) =>
                      setSettingsForm((form) => ({ ...form, companyName: event.target.value }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="settingsCompanyEmail">Email</Label>
                  <Input
                    id="settingsCompanyEmail"
                    type="email"
                    disabled={!isSuperAdmin}
                    value={settingsForm.email}
                    onChange={(event) =>
                      setSettingsForm((form) => ({ ...form, email: event.target.value }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="settingsCompanyPhone">Phone</Label>
                  <Input
                    id="settingsCompanyPhone"
                    disabled={!isSuperAdmin}
                    value={settingsForm.phone}
                    onChange={(event) =>
                      setSettingsForm((form) => ({ ...form, phone: event.target.value }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="settingsCompanyCity">City</Label>
                  <Input
                    id="settingsCompanyCity"
                    disabled={!isSuperAdmin}
                    value={settingsForm.city}
                    onChange={(event) =>
                      setSettingsForm((form) => ({ ...form, city: event.target.value }))
                    }
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="settingsCompanyAddress">Address</Label>
                  <Input
                    id="settingsCompanyAddress"
                    disabled={!isSuperAdmin}
                    value={settingsForm.address}
                    onChange={(event) =>
                      setSettingsForm((form) => ({ ...form, address: event.target.value }))
                    }
                  />
                </div>
              </div>
              ) : (
                <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
                  <SettingsRow icon={Building2} label="Name" value={company.companyName} />
                  <SettingsRow icon={Mail} label="Email" value={company.email} />
                  <SettingsRow icon={Phone} label="Phone" value={company.phone} />
                  <SettingsRow icon={MapPin} label="City" value={company.city} />
                  <SettingsRow icon={MapPin} label="Address" value={company.address} />
                  <SettingsRow icon={Hash} label="Code" value={company.companyCode} />
                </div>
              )}
            </SettingsSection>

            {isSuperAdmin && (
            <SettingsSection icon={ShieldCheck} title="Company status" hint="Blocks users and fleet work">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-sm text-muted-foreground">Status</span>
                  <Badge variant={statusVariant(company.status)}>{company.status || "UNKNOWN"}</Badge>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {company.status === "SUSPENDED" || company.status === "INACTIVE" ? (
                    <Button disabled={busy !== null} onClick={() => changeCompanyStatus("ACTIVE")}>
                      {busy === "company:ACTIVE" ? <Loader2 className="animate-spin" /> : <Check />}
                      Activate
                    </Button>
                  ) : (
                    <Button variant="outline" disabled={busy !== null} onClick={() => changeCompanyStatus("SUSPENDED")}>
                      {busy === "company:SUSPENDED" ? <Loader2 className="animate-spin" /> : <X />}
                      Suspend
                    </Button>
                  )}
                  {company.status === "SUSPENDED" && (
                    <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
                      <AlertDialogTrigger asChild>
                        <Button variant="destructive" disabled={busy !== null}>
                          {busy === "company:DELETE" ? <Loader2 className="animate-spin" /> : <Trash2 />}
                          Delete
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Delete {company.companyName}?</AlertDialogTitle>
                          <AlertDialogDescription>
                            This removes the company with its users, vehicles and requests. You cannot undo it.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel disabled={busy !== null}>Cancel</AlertDialogCancel>
                          <AlertDialogAction
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            disabled={busy !== null}
                            onClick={(event) => {
                              event.preventDefault()
                              void deleteCompany()
                            }}
                          >
                            Delete company
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  )}
                </div>
              </div>
              {company.status !== "SUSPENDED" && (
                <p className="text-xs text-muted-foreground">Suspend the company before you delete it.</p>
              )}
            </SettingsSection>
            )}
            </>
            ) : (
              <Skeleton className="h-40 w-full rounded-2xl" />
            )}
          </TabsContent>
        </Tabs>
      </div>
    </main>
  )
}
