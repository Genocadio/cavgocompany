"use client"

import { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Building2, ChevronRight, Loader2, Plus, ShieldCheck } from "lucide-react"
import AppHeader from "@/components/app-header"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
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
import { Skeleton } from "@/components/ui/skeleton"
import { useToast } from "@/hooks/use-toast"
import { statusVariant, superAdminApi, type AdminRequest, type Company } from "@/lib/super-admin-api"

const emptyCompany = { companyName: "", email: "", phone: "", address: "", city: "", status: "ACTIVE" }

export default function SuperAdminDashboard() {
  const router = useRouter()
  const { toast } = useToast()
  const [companies, setCompanies] = useState<Company[]>([])
  const [adminRequests, setAdminRequests] = useState<AdminRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [newCompany, setNewCompany] = useState(emptyCompany)

  const load = useCallback(async (showSpinner = true) => {
    if (showSpinner) setLoading(true)
    try {
      const [nextCompanies, nextRequests] = await Promise.all([
        superAdminApi<Company[]>("/main/super-admin/companies"),
        superAdminApi<AdminRequest[]>("/main/super-admin/admin-access-requests"),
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

  const createCompany = async () => {
    if (!newCompany.companyName.trim()) return
    setBusy("create-company")
    setError(null)
    try {
      await superAdminApi("/main/super-admin/companies", {
        method: "POST",
        body: JSON.stringify(newCompany),
      })
      setNewCompany(emptyCompany)
      setAddOpen(false)
      await load(false)
      toast({ title: "Company created", description: `${newCompany.companyName.trim()} was added.` })
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create the company")
    } finally {
      setBusy(null)
    }
  }

  const activeCompanies = companies.filter((c) => c.status === "ACTIVE").length

  return (
    <main className="min-h-screen bg-background">
      <AppHeader showViewSwitcher={false} />

      <div className="mx-auto max-w-5xl space-y-5 p-4 pb-28 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">Companies</h1>
            <p className="text-sm text-muted-foreground">Open a company to manage its fleet, users and settings.</p>
          </div>
          <Button variant="outline" className="rounded-full" onClick={() => router.push("/admins")}>
            <ShieldCheck /> Super admins
            {adminRequests.length > 0 && (
              <Badge variant="secondary" className="ml-1 h-5 px-1.5 text-[10px]">
                {adminRequests.length}
              </Badge>
            )}
          </Button>
        </div>

        <div className="grid grid-cols-3 gap-3">
          {[
            { label: "Companies", value: companies.length },
            { label: "Active", value: activeCompanies },
            { label: "Admin requests", value: adminRequests.length },
          ].map((item) => (
            <Card key={item.label} className="gap-0 py-0">
              <CardContent className="px-4 py-3">
                <p className="truncate text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  {item.label}
                </p>
                <p className="mt-0.5 text-xl font-semibold sm:text-2xl">{item.value}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {error && (
          <Alert variant="destructive" className="rounded-2xl">
            <AlertTitle>Could not complete the request</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-44 w-full rounded-2xl" />
            ))}
          </div>
        ) : companies.length === 0 ? (
          <div className="rounded-2xl border border-border bg-card p-10 text-center">
            <Building2 className="mx-auto h-8 w-8 text-muted-foreground/60" />
            <p className="mt-2 text-sm font-medium">No companies yet</p>
            <p className="mt-1 text-sm text-muted-foreground">Use the + button to add the first company.</p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {companies.map((company) => (
              <Card
                key={company.id}
                role="button"
                tabIndex={0}
                onClick={() => router.push(`/company/${company.id}`)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault()
                    router.push(`/company/${company.id}`)
                  }
                }}
                className="min-w-0 cursor-pointer transition hover:border-primary/50 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="rounded-xl bg-primary/10 p-2">
                      <Building2 className="h-5 w-5 text-primary" />
                    </div>
                    <Badge variant={statusVariant(company.status)}>{company.status || "UNKNOWN"}</Badge>
                  </div>
                  <CardTitle className="mt-2 text-lg">{company.companyName}</CardTitle>
                  <p className="text-sm text-muted-foreground">Code {company.companyCode}</p>
                </CardHeader>
                <CardContent className="flex min-w-0 flex-1 flex-col">
                  <p className="truncate text-sm text-muted-foreground">
                    {[company.email, company.phone, company.city].filter(Boolean).join(" · ") || "No contact details"}
                  </p>
                  <div className="mt-auto flex items-center justify-end gap-1 pt-4 text-sm font-medium text-primary">
                    Open <ChevronRight className="h-4 w-4" />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Floating add button replaces the old tab. */}
      <button
        type="button"
        onClick={() => setAddOpen(true)}
        aria-label="Add company"
        className="fixed bottom-6 right-6 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition hover:bg-primary/90 active:scale-95"
      >
        <Plus className="h-6 w-6" />
      </button>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="grid-cols-1 max-h-[85vh] overflow-y-auto rounded-2xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add company</DialogTitle>
            <DialogDescription>Super admins create companies directly.</DialogDescription>
          </DialogHeader>

          <div className="grid gap-3">
            <div className="space-y-1">
              <Label htmlFor="companyName">Company name</Label>
              <Input
                id="companyName"
                value={newCompany.companyName}
                onChange={(e) => setNewCompany((c) => ({ ...c, companyName: e.target.value }))}
                placeholder="Kigali City Buses"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="companyEmail">Email</Label>
              <Input
                id="companyEmail"
                type="email"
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
              <Label htmlFor="companyCity">City</Label>
              <Input
                id="companyCity"
                value={newCompany.city}
                onChange={(e) => setNewCompany((c) => ({ ...c, city: e.target.value }))}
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
              <Label htmlFor="companyStatus">Status</Label>
              <select
                id="companyStatus"
                className="h-9 w-full rounded-xl border border-border bg-background px-3 text-sm"
                value={newCompany.status}
                onChange={(e) => setNewCompany((c) => ({ ...c, status: e.target.value }))}
              >
                <option value="ACTIVE">ACTIVE</option>
                <option value="INACTIVE">INACTIVE</option>
                <option value="SUSPENDED">SUSPENDED</option>
              </select>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" className="rounded-full" onClick={() => setAddOpen(false)} disabled={busy !== null}>
              Cancel
            </Button>
            <Button
              className="rounded-full"
              disabled={busy !== null || !newCompany.companyName.trim()}
              onClick={() => void createCompany()}
            >
              {busy === "create-company" ? <Loader2 className="animate-spin" /> : <Plus />}
              Create company
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  )
}
