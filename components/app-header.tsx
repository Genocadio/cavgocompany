"use client"

import { useState, useEffect } from "react"
import Image from "next/image"
import { useRouter } from "next/navigation"
import { LayoutDashboard, MapIcon, Clock3, Moon, Sun, Monitor, Package, UserCog, RotateCcw, UserRound, ShieldCheck } from "lucide-react"
import { cn } from "@/lib/utils"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { useAuth } from "@/context/auth-context"
import { useTheme } from "next-themes"
import { isDemoMode } from "@/lib/demo/mode"
import { HOME_HREF, goHome } from "@/lib/navigation"
import { getSelectedCompanyId } from "@/lib/super-admin-company"
import { demoSwitchAccount } from "@/lib/demo/session"
import { resetDemoStore } from "@/lib/demo/store"
import { saveNexxauthSession } from "@/lib/auth-client"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { LogOut } from "lucide-react"

interface AppHeaderProps {
  activeTab?: "management" | "map"
  onToggleView?: () => void
  showViewSwitcher?: boolean
  /** Optional title shown next to logo (e.g. company name). */
  title?: string
}

export default function AppHeader({ activeTab = "management", onToggleView, showViewSwitcher = true, title }: AppHeaderProps) {
  const { user, logout, isSuperAdmin } = useAuth()
  const router = useRouter()
  const [currentTime, setCurrentTime] = useState("")
  const { theme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    const updateTime = () => {
      const now = new Date()
      setCurrentTime(
        now.toLocaleTimeString(undefined, {
          hour: "2-digit",
          minute: "2-digit",
        })
      )
    }

    updateTime()
    const interval = setInterval(updateTime, 1000)

    return () => clearInterval(interval)
  }, [])

  const getUserInitials = () => {
    if (!user?.username) return "U"
    const parts = user.username.trim().split(" ")
    if (parts.length >= 2) {
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
    }
    return user.username.slice(0, 2).toUpperCase()
  }

  const switchDemoAccount = (role: "SUPER_ADMIN" | "COMPANY_ADMIN") => {
    const response = demoSwitchAccount(role)
    saveNexxauthSession(response)
    // A role change needs a full reload, and home shows the new role's page.
    window.location.assign(HOME_HREF)
  }

  const resetDemo = () => {
    resetDemoStore()
    window.location.assign(HOME_HREF)
  }

  // The Users item is a shortcut to one company's users. It needs a company,
  // and only a company admin may manage that company's users.
  const selectedCompanyId = getSelectedCompanyId()
  const usersHref = isSuperAdmin
    ? selectedCompanyId
      ? `/company/${selectedCompanyId}?tab=users`
      : null
    : user?.companyUserRole?.toUpperCase() === "ADMIN" && user.companyId != null
      ? `/company/${user.companyId}?tab=users`
      : null

  return (
    <header className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b border-border bg-card/80 px-3 backdrop-blur-xl sm:px-5">
      <div className="flex items-center gap-2 min-w-0">
        {/* The logo is the only way home. It does nothing when already home. */}
        <button
          onClick={() => goHome(router)}
          className="w-8 h-8 flex items-center justify-center overflow-hidden rounded-md transition-opacity hover:opacity-80"
          aria-label="Cavgo home"
          title="Home"
        >
          <Image src="/logo.webp" alt="Cavgo" width={32} height={32} priority />
        </button>
        {title && <span className="text-sm font-medium truncate max-w-[200px] sm:max-w-xs">{title}</span>}
      </div>

      <div className="flex-1 flex items-center justify-center">
        {showViewSwitcher && onToggleView && (
          <button
            onClick={onToggleView}
            className="flex items-center gap-2 rounded-full border border-border bg-muted/60 px-3.5 py-1.5 shadow-sm transition-colors hover:bg-muted"
            title="Switch view"
          >
            {activeTab === "management" ? (
              <>
                <MapIcon className="w-4 h-4" />
                <span className="text-sm font-medium hidden sm:inline">Map View</span>
              </>
            ) : (
              <>
                <LayoutDashboard className="w-4 h-4" />
                <span className="text-sm font-medium hidden sm:inline">Management</span>
              </>
            )}
          </button>
        )}
      </div>

      <div className="flex items-center gap-3">
        {isDemoMode() && (
          <span className="hidden sm:inline-flex items-center rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-amber-600 dark:text-amber-400">
            DEMO DATA
          </span>
        )}
        <div className="hidden items-center gap-2 rounded-full border border-border bg-secondary px-3 py-1 text-xs font-medium sm:flex">
          <Clock3 className="w-3.5 h-3.5" />
          {currentTime}
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="w-9 h-9 border border-border bg-muted rounded-full overflow-hidden hover:border-primary/50 transition-colors">
              <Avatar className="w-9 h-9">
                <AvatarFallback className="bg-primary/20 text-primary font-semibold">
                  {getUserInitials()}
                </AvatarFallback>
              </Avatar>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56 z-[2001]">
            <DropdownMenuLabel className="flex flex-col gap-1">
              <span className="font-medium">{user?.username || "User"}</span>
              <span className="text-xs text-muted-foreground font-normal">{user?.email || ""}</span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-[11px] uppercase tracking-wide text-muted-foreground">
              Appearance
            </DropdownMenuLabel>
            <div className="flex items-center gap-1 px-1 pb-1">
              {(
                [
                  { value: "system", label: "System", icon: Monitor },
                  { value: "light", label: "Light", icon: Sun },
                  { value: "dark", label: "Dark", icon: Moon },
                ] as const
              ).map(({ value, label, icon: Icon }) => {
                const active = mounted && theme === value
                return (
                  <button
                    key={value}
                    type="button"
                    title={label}
                    aria-label={`${label} theme`}
                    aria-pressed={active}
                    onClick={() => setTheme(value)}
                    className={cn(
                      "flex h-8 flex-1 items-center justify-center rounded-md border transition-colors",
                      active
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </button>
                )
              })}
            </div>
            {isDemoMode() && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  Demo account
                </DropdownMenuLabel>
                <DropdownMenuItem onClick={() => switchDemoAccount("SUPER_ADMIN")} className="cursor-pointer">
                  <UserCog className="w-4 h-4 mr-2" />
                  Sign in as super admin
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => switchDemoAccount("COMPANY_ADMIN")} className="cursor-pointer">
                  <UserRound className="w-4 h-4 mr-2" />
                  Sign in as company admin
                </DropdownMenuItem>
                <DropdownMenuItem onClick={resetDemo} className="cursor-pointer">
                  <RotateCcw className="w-4 h-4 mr-2" />
                  Reset demo data
                </DropdownMenuItem>
              </>
            )}
            {usersHref ? (
              <DropdownMenuItem onClick={() => router.push(usersHref)} className="cursor-pointer">
                <UserCog className="w-4 h-4 mr-2" />
                Users
              </DropdownMenuItem>
            ) : null}
            {isSuperAdmin && (
              <DropdownMenuItem onClick={() => router.push("/admins")} className="cursor-pointer">
                <ShieldCheck className="w-4 h-4 mr-2" />
                Super admins
              </DropdownMenuItem>
            )}
            {(user?.companyId != null || isSuperAdmin) && (
              <DropdownMenuItem onClick={() => router.push("/packages")} className="cursor-pointer">
                <Package className="w-4 h-4 mr-2" />
                Packages
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={logout} className="text-destructive focus:text-destructive cursor-pointer">
              <LogOut className="w-4 h-4 mr-2" />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}
