"use client"

import { useEffect, useRef, useState } from "react"
import { getAccessToken, getGraphqlEndpoint } from "@/lib/auth-client"
import type { TripSubscriptionData } from "@/hooks/use-trip-subscription"
import { isDemoMode } from "@/lib/demo/mode"
import { demoActiveTrips, demoGraphqlTrip, subscribeDemo } from "@/lib/demo/store"

const ACTIVE_COMPANY_TRIPS_SUBSCRIPTION = `#graphql
  subscription ActiveCompanyTrips($companyId: ID!) {
    activeCompanyTrips(companyId: $companyId) {
      id
      createdAt
      updatedAt
      totalDistance
      status
      origin {
        id
        addres
        lat
        lng
      }
      destinations {
        id
        addres
        lat
        lng
        index
        fare
        remainingDistance
        isPassed
        passedTime
      }
    }
  }
`

/** After this many tries we stop and ask for a reload. */
const MAX_RECONNECT_ATTEMPTS = 10

interface UseActiveCompanyTripsResult {
  /** All active trips for the company, pushed by the backend on every change. */
  trips: TripSubscriptionData[]
  isConnected: boolean
  /** True only after the backend's initial payload has arrived. */
  isReady: boolean
  error: string | null
}

/**
 * Company-wide live trip subscription.
 *
 * Unlike per-trip subscriptions (which only work for trips already known to the
 * UI), `activeCompanyTrips` is seeded with the current active trips and then
 * re-emitted whenever a trip is created, updated, completed or cancelled. This
 * is what makes new/ended trips appear in the dashboard without a manual
 * `carsByCompany` refetch.
 */
export function useActiveCompanyTrips(companyId?: string | number | null): UseActiveCompanyTripsResult {
  const [trips, setTrips] = useState<TripSubscriptionData[]>([])
  const [isConnected, setIsConnected] = useState(false)
  const [isReady, setIsReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const wsRef = useRef<WebSocket | null>(null)
  const shouldReconnectRef = useRef(false)
  const reconnectAttemptsRef = useRef(0)
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (!companyId) {
      setTrips([])
      setIsReady(false)
      return
    }

    if (isDemoMode()) {
      const sync = () => {
        setTrips(demoActiveTrips(Number(companyId)).map((trip) => demoGraphqlTrip(trip) as unknown as TripSubscriptionData))
        setIsConnected(true)
        setIsReady(true)
        setError(null)
      }
      sync()
      const unsubscribe = subscribeDemo(sync)
      return () => {
        unsubscribe()
        setIsConnected(false)
      }
    }

    setIsReady(false)

    let disposed = false
    shouldReconnectRef.current = true

    /** Send only on an open socket. A closing socket must not throw. */
    const send = (socket: WebSocket, payload: Record<string, unknown>) => {
      if (socket.readyState !== WebSocket.OPEN) return
      try {
        socket.send(JSON.stringify(payload))
      } catch (err) {
        console.warn("[ActiveCompanyTrips] Could not send to the live socket:", err)
      }
    }

    const scheduleReconnect = () => {
      if (disposed || !shouldReconnectRef.current) return
      if (reconnectAttemptsRef.current >= MAX_RECONNECT_ATTEMPTS) {
        setError("Live updates stopped. Reload the page to try again.")
        return
      }
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current)
      const delay = Math.min(1000 * 2 ** reconnectAttemptsRef.current, 30000)
      reconnectAttemptsRef.current += 1
      reconnectTimerRef.current = setTimeout(() => {
        reconnectTimerRef.current = null
        connect()
      }, delay)
    }

    const connect = () => {
      if (disposed || !shouldReconnectRef.current) return

      // Never open a second socket over a live or pending one.
      const existing = wsRef.current
      if (
        existing &&
        (existing.readyState === WebSocket.CONNECTING || existing.readyState === WebSocket.OPEN)
      ) {
        return
      }

      const graphqlUrl = getGraphqlEndpoint()
      const wsUrl = graphqlUrl.replace(/^http/, "ws")

      // The backend uses graphql-transport-ws. Negotiating the subprotocol
      // explicitly avoids 4406 "subprotocol not acceptable" closes at gateways.
      let ws: WebSocket
      try {
        ws = new WebSocket(wsUrl, "graphql-transport-ws")
      } catch (err) {
        console.warn("[ActiveCompanyTrips] Could not open the live socket:", err)
        setIsConnected(false)
        scheduleReconnect()
        return
      }
      wsRef.current = ws

      ws.onopen = () => {
        if (disposed) return
        setIsConnected(true)
        setError(null)
        reconnectAttemptsRef.current = 0
        const token = getAccessToken()
        const init: Record<string, unknown> = { type: "connection_init", payload: {} }
        if (token) (init.payload as Record<string, string>).Authorization = `Bearer ${token}`
        send(ws, init)
      }

      ws.onmessage = (event) => {
        if (disposed) return
        try {
          const message = JSON.parse(event.data)

          switch (message.type) {
            case "connection_ack":
              send(ws, {
                id: `active-company-trips-${companyId}`,
                type: "subscribe",
                payload: {
                  query: ACTIVE_COMPANY_TRIPS_SUBSCRIPTION,
                  variables: { companyId: String(companyId) },
                },
              })
              break

            case "next":
            case "data": {
              const data = message.payload?.data?.activeCompanyTrips
              if (Array.isArray(data)) {
                setTrips(data as TripSubscriptionData[])
                setIsReady(true)
                setError(null)
              }
              break
            }

            // graphql-transport-ws keepalive: answer server pings, and ignore
            // server pongs. Without this, idle proxies can drop the socket.
            case "ping":
              send(ws, { type: "pong", payload: message.payload ?? {} })
              break
            case "pong":
              break

            case "error":
              console.warn("[ActiveCompanyTrips] subscription error:", message.payload)
              setError(message.payload?.message || "Subscription error")
              break

            case "complete":
              break

            default:
              break
          }
        } catch (err) {
          console.warn("[ActiveCompanyTrips] Ignored a message we could not parse:", err)
        }
      }

      ws.onerror = () => {
        // The browser gives no detail in this event. `onclose` always follows
        // and drives the retry, so only the state changes here. This stops the
        // empty `{}` event from filling the console with errors.
        if (disposed) return
        setIsConnected(false)
      }

      ws.onclose = (event) => {
        if (disposed) return
        setIsConnected(false)
        if (wsRef.current === ws) wsRef.current = null

        // 1000 is a normal close, usually our own unmount.
        if (event.code === 1000) return

        // A rejected subprotocol does not fix itself. Stop and tell the user.
        if (event.code === 4406) {
          console.warn("[ActiveCompanyTrips] Server rejected the live protocol (4406).")
          setError("Live updates are not supported by the server.")
          return
        }

        scheduleReconnect()
      }
    }

    connect()

    return () => {
      disposed = true
      shouldReconnectRef.current = false
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current)
      const ws = wsRef.current
      wsRef.current = null
      if (ws && ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(JSON.stringify({ id: `active-company-trips-${companyId}`, type: "complete" }))
        } catch {
          /* ignore */
        }
      }
      reconnectAttemptsRef.current = 0
      try {
        ws?.close(1000, "unmount")
      } catch {
        /* ignore */
      }
    }
  }, [companyId])

  return { trips, isConnected, isReady, error }
}
