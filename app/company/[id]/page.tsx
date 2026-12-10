"use client"

import { useEffect, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import CompanyDashboard from "@/components/company-dashboard"
import { useAuth } from "@/context/auth-context"
import { authenticatedFetch, getGatewayBaseUrl } from "@/lib/auth-client"
import { setSelectedCompanyId } from "@/lib/super-admin-company"

interface Company {
  id: number
  companyName: string
  companyCode: string
  status?: string
}

export default function CompanyPage() {
  const params = useParams()
  const router = useRouter()
  const { isAuthenticated, isLoading: authLoading, isSuperAdmin } = useAuth()
  const id = Number(params.id)
  const [company, setCompany] = useState<Company | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isSuperAdmin) return
    if (!id || Number.isNaN(id)) {
      setError("Invalid company")
      setLoading(false)
      return
    }
    let cancelled = false
    ;(async () => {
      try {
        const res = await authenticatedFetch(`${getGatewayBaseUrl()}/main/super-admin/companies`)
        if (!res.ok) throw new Error("Could not load company")
        const data = (await res.json()) as Company[]
        const found = data.find((c) => c.id === id) ?? null
        if (!cancelled) {
          setCompany(found)
          if (found) setSelectedCompanyId(found.id)
          if (!found) setError("Company not found")
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Could not load company")
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [id, isSuperAdmin])

  if (authLoading || (isSuperAdmin && loading)) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-background">
        <div className="w-full max-w-4xl mx-auto p-4 space-y-4">
          <Skeleton className="h-16 w-full rounded-lg" />
          <Skeleton className="h-32 w-full rounded-lg" />
        </div>
      </div>
    )
  }

  if (!isAuthenticated) return null

  if (!isSuperAdmin) {
    return (
      <main className="min-h-screen bg-background p-6">
        <div className="mx-auto max-w-2xl">
          <Alert variant="destructive">
            <AlertTitle>Access denied</AlertTitle>
            <AlertDescription>Only super administrators can view this page.</AlertDescription>
          </Alert>
          <Button className="mt-4" variant="outline" onClick={() => router.push("/")}>Go to dashboard</Button>
        </div>
      </main>
    )
  }

  if (error || !company) {
    return (
      <main className="min-h-screen bg-background p-6">
        <div className="mx-auto max-w-2xl">
          <Alert variant="destructive">
            <AlertTitle>Could not open company</AlertTitle>
            <AlertDescription>{error || "Company not found."}</AlertDescription>
          </Alert>
          <Button className="mt-4" variant="outline" onClick={() => router.push("/")}>Back to companies</Button>
        </div>
      </main>
    )
  }

  return <CompanyDashboard companyId={company.id} companyName={company.companyName} showCompanySwitcher />
}
