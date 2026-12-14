"use client"

import { useState, useEffect } from "react"
import Image from "next/image"
import { useRouter } from "next/navigation"
import { useAuth } from "@/context/auth-context"
import {
  registerWithNexxauth,
  requestCompanyAdminAccess,
  validateCompanyCode,
} from "@/lib/auth-client"
import { isDemoMode } from "@/lib/demo/mode"
import { HOME_HREF } from "@/lib/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Skeleton } from "@/components/ui/skeleton"
import { SkeletonLoginForm } from "@/components/ui/skeleton-card"
import { Spinner } from "@/components/ui/spinner"

export default function LoginPage() {
  const router = useRouter()
  const { login, isAuthenticated, isLoading: authLoading, error } = useAuth()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isRegistering, setIsRegistering] = useState(false)
  const [firstName, setFirstName] = useState("")
  const [lastName, setLastName] = useState("")
  const [emailOrPhone, setEmailOrPhone] = useState("")
  const [phone, setPhone] = useState("")
  const [companyCode, setCompanyCode] = useState("")
  const [password, setPassword] = useState("")
  const [formError, setFormError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [retryRequest, setRetryRequest] = useState<{ companyCode: string; accessToken: string } | null>(null)

  // Signed-in visitors go to home. Home shows the page for their role.
  useEffect(() => {
    if (!authLoading && isAuthenticated) {
      router.push(HOME_HREF)
    }
  }, [isAuthenticated, authLoading, router])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    setFormError(null)
    setNotice(null)
    try {
      if (!isRegistering) {
        await login(emailOrPhone, password)
        router.push(HOME_HREF)
        return
      }

      const code = companyCode.trim()
      if (!code) {
        throw new Error("Company code is required to register for Cavgo Company.")
      }
      const trimmedPhone = phone.trim()
      const phoneDigits = trimmedPhone.replace(/\D/g, "")
      if (!/^\+[0-9\s().-]+$/.test(trimmedPhone) || phoneDigits.length < 7 || phoneDigits.length > 15) {
        throw new Error("Enter a valid phone number, including its country code.")
      }
      await validateCompanyCode(code)

      const authResponse = await registerWithNexxauth({
        firstName,
        lastName,
        email: emailOrPhone,
        phone: trimmedPhone.replace(/[\s().-]/g, ""),
        password,
      })
      const request = { companyCode: code, accessToken: authResponse.accessToken }
      setRetryRequest(request)
      await requestCompanyAdminAccess(request.companyCode, request.accessToken)
      setRetryRequest(null)
      setNotice("Your account and company ADMIN access request were submitted. You can sign in once ADMIN access is granted.")
      setIsRegistering(false)
    } catch (err) {
      const message = err instanceof Error ? err.message : "The request could not be completed."
      setFormError(message)
    } finally {
      setIsSubmitting(false)
    }
  }

  const retryCompanyRequest = async () => {
    if (!retryRequest) return
    setIsSubmitting(true)
    setFormError(null)
    try {
      await requestCompanyAdminAccess(retryRequest.companyCode, retryRequest.accessToken)
      setRetryRequest(null)
      setIsRegistering(false)
      setNotice("Your company ADMIN access request was submitted. You can sign in once ADMIN access is granted.")
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "The company access request could not be sent.")
    } finally {
      setIsSubmitting(false)
    }
  }

  const signInToDemo = async (role: "SUPER_ADMIN" | "COMPANY_ADMIN") => {
    setIsSubmitting(true)
    setFormError(null)
    setNotice(null)
    try {
      const identifier = role === "SUPER_ADMIN" ? "superadmin@demo.cavgo" : "companyadmin@demo.cavgo"
      await login(identifier, "demo")
      router.push(HOME_HREF)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not start the demo session.")
    } finally {
      setIsSubmitting(false)
    }
  }

  // Show loading state while checking auth
  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="space-y-1">
            <div className="flex items-center justify-center mb-4">
              <Skeleton className="w-12 h-12 rounded-xl" />
            </div>
            <Skeleton className="h-8 w-48 mx-auto" />
            <Skeleton className="h-4 w-full" />
          </CardHeader>
          <CardContent>
            <SkeletonLoginForm />
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-1">
          <div className="flex items-center justify-center mb-4">
            <div className="rounded-2xl border border-primary/20 bg-primary/10 p-3">
              <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-xl bg-primary shadow-lg shadow-primary/20">
                <Image src="/logo.webp" alt="Cavgo" width={48} height={48} priority />
              </div>
            </div>
          </div>
          <CardTitle className="text-2xl text-center">
            {isRegistering ? "Create your account" : "Welcome back"}
          </CardTitle>
          <CardDescription className="text-center">
            {isRegistering
              ? "Register with your company code."
              : "Sign in to manage your fleet."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {isRegistering && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="firstName">First name</Label>
                  <Input
                    id="firstName"
                    autoComplete="given-name"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    required
                    disabled={isSubmitting}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="lastName">Last name</Label>
                  <Input
                    id="lastName"
                    autoComplete="family-name"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    required
                    disabled={isSubmitting}
                  />
                </div>
              </>
            )}
            <div className="space-y-2">
              <Label htmlFor="emailOrPhone">{isRegistering ? "Email" : "Email or Phone"}</Label>
              <Input
                id="emailOrPhone"
                type={isRegistering ? "email" : "text"}
                placeholder={isRegistering ? "Enter your email" : "Enter your email or phone"}
                autoComplete={isRegistering ? "email" : "username"}
                value={emailOrPhone}
                onChange={(e) => setEmailOrPhone(e.target.value)}
                required
                disabled={isSubmitting}
              />
            </div>
            {isRegistering && (
              <div className="space-y-2">
                <Label htmlFor="phone">Phone number</Label>
                <Input
                  id="phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="+250 7XX XXX XXX"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                  disabled={isSubmitting}
                />
              </div>
            )}
            {isRegistering && (
              <div className="space-y-2">
                <Label htmlFor="companyCode">Company code</Label>
                <Input
                  id="companyCode"
                  placeholder="Enter your company code"
                  value={companyCode}
                  onChange={(e) => setCompanyCode(e.target.value)}
                  required
                  disabled={isSubmitting}
                />
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                disabled={isSubmitting}
              />
            </div>

            {(formError || (!isRegistering && error)) && (
              <Alert variant="destructive">
                <AlertDescription>{formError || error}</AlertDescription>
              </Alert>
            )}
            {notice && (
              <Alert>
                <AlertDescription>{notice}</AlertDescription>
              </Alert>
            )}

            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Spinner className="mr-2 h-4 w-4" />
                  Signing in...
                </>
              ) : (
                isRegistering ? "Register and request admin access" : "Sign in"
              )}
            </Button>
            {retryRequest && (
              <Button type="button" variant="outline" className="w-full" onClick={retryCompanyRequest} disabled={isSubmitting}>
                Retry company access request
              </Button>
            )}
          </form>
          {isDemoMode() && (
            <div className="mt-4 space-y-2 rounded-xl border border-dashed border-amber-500/50 bg-amber-500/5 p-3">
              <p className="text-xs font-medium text-amber-700 dark:text-amber-300">Demo mode</p>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-full"
                  disabled={isSubmitting}
                  onClick={() => void signInToDemo("SUPER_ADMIN")}
                >
                  Super admin
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-full"
                  disabled={isSubmitting}
                  onClick={() => void signInToDemo("COMPANY_ADMIN")}
                >
                  Company admin
                </Button>
              </div>
            </div>
          )}
          {!retryRequest && (
            <p className="mt-4 text-center text-sm text-muted-foreground">
              {isRegistering ? "Already registered?" : "Need a company account?"}{" "}
              <button
                type="button"
                className="font-medium text-primary underline-offset-4 hover:underline"
                onClick={() => {
                  setIsRegistering((value) => !value)
                  setFormError(null)
                  setNotice(null)
                }}
              >
                {isRegistering ? "Sign in" : "Register"}
              </button>
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
