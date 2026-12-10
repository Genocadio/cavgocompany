export const SELECTED_COMPANY_KEY = "cavgo:selectedCompanyId"

export function getSelectedCompanyId(): number | null {
  if (typeof window === "undefined") return null
  const value = window.localStorage.getItem(SELECTED_COMPANY_KEY)
  if (!value) return null
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

export function setSelectedCompanyId(companyId: number | null) {
  if (typeof window === "undefined") return
  if (companyId == null) window.localStorage.removeItem(SELECTED_COMPANY_KEY)
  else window.localStorage.setItem(SELECTED_COMPANY_KEY, String(companyId))
}
