"use client"

import { useParams, useRouter } from "next/navigation"
import { goBack } from "@/lib/navigation"
import { useEffect } from "react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import CompanyDashboard from "@/components/company-dashboard"
import { useAuth } from "@/context/auth-context"
import { useSuperAdminCompany } from "@/hooks/use-super-admin-company"
import { setSelectedCompanyId } from "@/lib/super-admin-company"

/**
 * Super-admin drill-down into a single company's live fleet dashboard.
 * The overview at /company/[id] links here when the super admin wants the
 * operational map/management view instead of the company summary.
 */
export default function CompanyFleetPage() {
  const params = useParams()
  const router = useRouter()
  const { isAuthenticated, isLoading: authLoading, isSuperAdmin } = useAuth()
  const companyId = Number(params.id)
  const { company, loading, error } = useSuperAdminCompany(
    companyId,
    isSuperAdmin && isAuthenticated,
  )

  useEffect(() => {
    if (isSuperAdmin && Number.isFinite(companyId) && companyId > 0) setSelectedCompanyId(companyId)
  }, [isSuperAdmin, companyId])

  if (authLoading || (isSuperAdmin && loading)) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-background">
        <div className="mx-auto w-full max-w-5xl space-y-4 p-4">
          <Skeleton className="h-16 w-full rounded-lg" />
          <Skeleton className="h-24 w-full rounded-lg" />
          <Skeleton className="h-64 w-full rounded-lg" />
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
            <AlertDescription>Only super administrators can open this company fleet.</AlertDescription>
          </Alert>
          <Button className="mt-4" variant="outline" onClick={() => goBack(router)}>
            Go to dashboard
          </Button>
        </div>
      </main>
    )
  }

  if (error || !company) {
    return (
      <main className="min-h-screen bg-background p-6">
        <div className="mx-auto max-w-2xl">
          <Alert variant="destructive">
            <AlertTitle>Could not open fleet</AlertTitle>
            <AlertDescription>{error || "Company not found."}</AlertDescription>
          </Alert>
          <Button className="mt-4" variant="outline" onClick={() => goBack(router)}>
            Back to companies
          </Button>
        </div>
      </main>
    )
  }

  return (
    <CompanyDashboard
      companyId={company.id}
      companyName={company.companyName}
      companyCode={company.companyCode}
    />
  )
}
