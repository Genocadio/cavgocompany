type RouterLike = { back: () => void; push: (href: string) => void }

/**
 * Navigation rules for the whole app:
 *
 * 1. Home is one path. `app/page.tsx` decides what home shows: the companies
 *    list for a super admin, the fleet dashboard for a company admin.
 * 2. The logo in the header is the only control that goes home. Menus, error
 *    screens and back buttons use the rules below instead.
 * 3. A back control goes back one step. Only a page opened with no history (a
 *    new tab or a deep link) falls back to the page the caller names.
 * 4. A finished action goes to its own result page, not home: after a company
 *    delete, the companies list; after a sign-in, home.
 */
export const HOME_HREF = "/"

/** Goes home. The logo uses this; other screens should not. */
export function goHome(router: RouterLike) {
  if (typeof window !== "undefined" && window.location.pathname === HOME_HREF) return
  router.push(HOME_HREF)
}

/** Goes back one step. The fallback applies only when there is no history. */
export function goBack(router: RouterLike, fallback = HOME_HREF) {
  if (typeof window !== "undefined" && window.history.length > 1) {
    router.back()
    return
  }
  router.push(fallback)
}
