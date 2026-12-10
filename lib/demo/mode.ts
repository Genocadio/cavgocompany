/**
 * Demo mode lets the whole admin console run locally with realistic dummy data
 * and no Cavgo/Nexxauth backend. Enable it with NEXT_PUBLIC_DEMO_MODE=true.
 */
export function isDemoMode(): boolean {
  return process.env.NEXT_PUBLIC_DEMO_MODE === "true"
}
