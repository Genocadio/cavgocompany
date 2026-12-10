"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { Skeleton } from "@/components/ui/skeleton"
import { useAuth } from "@/context/auth-context"
import { getSelectedCompanyId } from "@/lib/super-admin-company"

/**
 * Users live on the company page, which both super admins and company admins
 * use. This route only sends the visitor to the right company.
 */
export default function UsersRedirectPage() {
  const router = useRouter()
  const { user, isAuthenticated, isLoading, isSuperAdmin } = useAuth()

  useEffect(() => {
    if (isLoading) return

    if (!isAuthenticated || !user) {
      router.replace("/login")
      return
    }

    if (isSuperAdmin) {
      const companyId = getSelectedCompanyId()
      router.replace(companyId ? `/company/${companyId}?tab=users` : "/")
      return
    }

    if (user.companyId != null) {
      router.replace(`/company/${user.companyId}?tab=users`)
      return
    }

    router.replace("/")
  }, [isLoading, isAuthenticated, isSuperAdmin, user, router])

  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-md space-y-3">
        <Skeleton className="mx-auto h-8 w-40 rounded-full" />
        <Skeleton className="h-24 w-full rounded-2xl" />
      </div>
    </main>
  )
}
