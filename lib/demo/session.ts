"use client"

import { getDemoStore, demoCompanyById, demoUserById } from "./store"

const SESSION_KEY = "cavgo:demo:session"
const LOGGED_OUT_KEY = "cavgo:demo:logged-out"

export const DEMO_SUPER_ADMIN_ID = 3557955762732533
export const DEMO_COMPANY_ADMIN_ID = 3557955700000001
const DEMO_COMPANY_ID = 1

export type DemoAccountRole = "SUPER_ADMIN" | "COMPANY_ADMIN"

interface DemoSession {
  userId: number
  role: DemoAccountRole
}

export interface DemoAuthUser {
  id: number
  firstName?: string
  lastName?: string
  username?: string
  email?: string
  phone?: string
  enabled: boolean
  roles: string[]
}

export interface DemoAuthResponse {
  accessToken: string
  refreshToken: string | null
  expiresInSeconds?: number
  user: DemoAuthUser
}

export interface DemoMembership {
  id: number
  companyId: number | null
  companyName: string | null
  firstName?: string
  lastName?: string
  email?: string
  phone?: string
  role?: string | null
  status?: string
}

function base64Url(value: string): string {
  const encoded = btoa(unescape(encodeURIComponent(value)))
  return encoded.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

function makeDemoToken(user: DemoAuthUser): string {
  const now = Math.floor(Date.now() / 1000)
  const header = base64Url(JSON.stringify({ alg: "none", typ: "JWT" }))
  const payload = base64Url(
    JSON.stringify({
      sub: String(user.id),
      userId: user.id,
      username: user.username,
      email: user.email,
      roles: user.roles,
      iat: now,
      exp: now + 60 * 60 * 24 * 7,
    }),
  )
  return `${header}.${payload}.demo`
}

export function getDemoSession(): DemoSession | null {
  if (typeof window === "undefined") return null
  try {
    const raw = window.localStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as DemoSession
    if (!parsed?.userId) return null
    return parsed
  } catch {
    return null
  }
}

function setDemoSession(session: DemoSession): void {
  if (typeof window === "undefined") return
  window.localStorage.setItem(SESSION_KEY, JSON.stringify(session))
  window.localStorage.removeItem(LOGGED_OUT_KEY)
}

export function isDemoLoggedOut(): boolean {
  if (typeof window === "undefined") return false
  return window.localStorage.getItem(LOGGED_OUT_KEY) === "1"
}

export function demoAuthUserFor(role: DemoAccountRole): DemoAuthUser {
  const store = getDemoStore()
  const userId = role === "COMPANY_ADMIN" ? DEMO_COMPANY_ADMIN_ID : DEMO_SUPER_ADMIN_ID
  const user = demoUserById(userId) ?? store.users[0]
  return {
    id: user.userId,
    firstName: user.firstName,
    lastName: user.lastName,
    username: `${user.firstName} ${user.lastName}`.trim(),
    email: user.email,
    phone: user.phone,
    enabled: user.enabled,
    roles: [...user.roles],
  }
}

export function demoLogin(identifier: string, _password: string): DemoAuthResponse {
  const normalized = identifier.trim().toLowerCase()
  const role: DemoAccountRole =
    /company|fleet|kigali|admin@kigalicitybuses|operator/.test(normalized) ? "COMPANY_ADMIN" : "SUPER_ADMIN"
  const authUser = demoAuthUserFor(role)
  setDemoSession({ userId: authUser.id, role })
  return {
    accessToken: makeDemoToken(authUser),
    refreshToken: "demo-refresh-token",
    expiresInSeconds: 60 * 60 * 24 * 7,
    user: authUser,
  }
}

export function demoSwitchAccount(role: DemoAccountRole): DemoAuthResponse {
  const authUser = demoAuthUserFor(role)
  setDemoSession({ userId: authUser.id, role })
  return {
    accessToken: makeDemoToken(authUser),
    refreshToken: "demo-refresh-token",
    expiresInSeconds: 60 * 60 * 24 * 7,
    user: authUser,
  }
}

export function demoSessionAuthUser(): DemoAuthUser | null {
  const session = getDemoSession()
  if (!session) return null
  return demoAuthUserFor(session.role)
}

export function demoMembership(): DemoMembership | null {
  const session = getDemoSession()
  if (!session) return null
  if (session.role === "SUPER_ADMIN") return null
  const user = demoUserById(session.userId)
  const company = demoCompanyById(DEMO_COMPANY_ID)
  if (!user || !company) return null
  return {
    id: user.userId,
    companyId: company.id,
    companyName: company.companyName,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    phone: user.phone,
    role: "ADMIN",
    status: "ACTIVE",
  }
}

export function demoLogout(): void {
  if (typeof window === "undefined") return
  window.localStorage.removeItem(SESSION_KEY)
  window.localStorage.setItem(LOGGED_OUT_KEY, "1")
}

export function demoRefreshToken(): string | null {
  if (typeof window === "undefined") return null
  return window.localStorage.getItem("authToken")
}
