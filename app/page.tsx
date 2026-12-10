"use client"

import { Skeleton } from "@/components/ui/skeleton"
import { Button } from "@/components/ui/button"
import CompanyDashboard from "@/components/company-dashboard"
import SuperAdminDashboard from "@/components/super-admin/super-admin-dashboard"
import { useAuth } from "@/context/auth-context"

export default function HomePage() {
  const { user, isAuthenticated, isLoading, isSuperAdmin, logout } = useAuth()

  if (isLoading || !isAuthenticated || !user) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-background">
        <div className="w-full max-w-4xl mx-auto p-4 space-y-4">
          <Skeleton className="mx-auto h-14 w-64 rounded-full" />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {[...Array(6)].map((_, i) => (
              <Skeleton key={i} className="h-36 w-full rounded-2xl" />
            ))}
          </div>
        </div>
      </div>
    )
  }

  // Super admins land on the global company dashboard; company users land on
  // their own fleet dashboard.
  if (isSuperAdmin) {
    return <SuperAdminDashboard />
  }

  if (!user.companyId) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background p-4">
        <div className="w-full max-w-lg space-y-4 rounded-2xl border border-border bg-card p-6 text-center">
          <h1 className="text-xl font-semibold">Company access required</h1>
          <p className="text-sm text-muted-foreground">
            Your account is signed in, but it does not have an active Cavgo company membership. Ask your company
            administrator to add or approve your account.
          </p>
          <Button onClick={() => void logout()}>Sign out</Button>
        </div>
      </main>
    )
  }

  return (
    <CompanyDashboard
      companyId={user.companyId}
      companyName={user.companyName}
    />
  )
}
