"use client"

import { useEffect, useRef, useState, useCallback } from "react"
import { getAccessToken, getGraphqlEndpoint } from "@/lib/auth-client"
import { isDemoMode } from "@/lib/demo/mode"
import { demoGraphqlTrip, demoTripById, subscribeDemo } from "@/lib/demo/store"

const TRIP_SUBSCRIPTION = `#graphql
  subscription Trip($tripId: ID!) {
    trip(tripId: $tripId) {
      createdAt
      updatedAt
      totalDistance
      status
      id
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

export interface TripDestination {
  id: string
  addres: string
  lat: number
  lng: number
  index: number
  fare?: number
  remainingDistance?: number
  isPassed?: boolean
  passedTime?: string
}

export interface TripOrigin {
  id: string
  addres: string
  lat: number
  lng: number
}

export interface TripSubscriptionData {
  id: string
  createdAt: string
  updatedAt: string
  totalDistance: number
  status: string
  origin: TripOrigin
  destinations: TripDestination[]
}

interface UseTripSubscriptionOptions {
  tripId: string | null | undefined
  enabled?: boolean
  onUpdate?: (data: TripSubscriptionData) => void
  onError?: (error: Error) => void
}

interface UseTripSubscriptionResult {
  data: TripSubscriptionData | null
  isConnected: boolean
  error: string | null
  reconnect: () => void
}

export function useTripSubscription({
  tripId,
  enabled = true,
  onUpdate,
  onError,
}: UseTripSubscriptionOptions): UseTripSubscriptionResult {
  const [data, setData] = useState<TripSubscriptionData | null>(null)
  const [isConnected, setIsConnected] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reconnectTrigger, setReconnectTrigger] = useState(0)
  const wsRef = useRef<WebSocket | null>(null)
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  const reconnectAttemptsRef = useRef(0)
  const maxReconnectAttempts = 5
  const shouldReconnectRef = useRef(false)
  const isConnectingRef = useRef(false)
  const onUpdateRef = useRef(onUpdate)
  const onErrorRef = useRef(onError)

  // Keep refs updated
  useEffect(() => {
    onUpdateRef.current = onUpdate
    onErrorRef.current = onError
  }, [onUpdate, onError])

  const cleanup = useCallback(() => {
    shouldReconnectRef.current = false
    isConnectingRef.current = false
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current)
      reconnectTimeoutRef.current = null
    }
    if (wsRef.current) {
      wsRef.current.close()
      wsRef.current = null
    }
    setIsConnected(false)
  }, [])

  // Effect to manage connection lifecycle based on tripId and enabled state
  useEffect(() => {
    if (!enabled || !tripId) {
      shouldReconnectRef.current = false
      reconnectAttemptsRef.current = 0
      cleanup()
      return
    }

    if (isDemoMode()) {
      const sync = () => {
        const trip = demoTripById(String(tripId))
        if (!trip) {
          setData(null)
          return
        }
        const payload = demoGraphqlTrip(trip) as unknown as TripSubscriptionData
        setData(payload)
        setIsConnected(true)
        setError(null)
        onUpdateRef.current?.(payload)
      }
      sync()
      const unsubscribe = subscribeDemo(sync)
      return () => {
        unsubscribe()
        setIsConnected(false)
      }
    }

    // Prevent multiple simultaneous connection attempts
    if (isConnectingRef.current) {
      console.log("[TripSubscription] Already connecting, skipping")
      return
    }

    // Don't create new connection if already connected or connecting
    const currentState = wsRef.current?.readyState
    if (currentState === WebSocket.CONNECTING || currentState === WebSocket.OPEN) {
      console.log("[TripSubscription] Connection already exists (state:", currentState, "), skipping")
      return
    }

    const graphqlUrl = getGraphqlEndpoint()

    const wsUrl = graphqlUrl.replace(/^http/, "ws")
    cleanup()
    isConnectingRef.current = true

    /** Send only on an open socket. A closing socket must not throw. */
    const send = (socket: WebSocket, payload: Record<string, unknown>) => {
      if (socket.readyState !== WebSocket.OPEN) return
      try {
        socket.send(JSON.stringify(payload))
      } catch (err) {
        console.warn("[TripSubscription] Could not send to the live socket:", err)
      }
    }

    try {
      // Negotiate the subprotocol the graphql-ws server expects; a bare socket
      // is closed with 4406 by gateways that require it.
      const ws = new WebSocket(wsUrl, "graphql-transport-ws")
      wsRef.current = ws
      shouldReconnectRef.current = true

      ws.onopen = () => {
        isConnectingRef.current = false
        setIsConnected(true)
        setError(null)
        reconnectAttemptsRef.current = 0

        const token = getAccessToken()
        const initMessage: Record<string, any> = {
          type: "connection_init",
          payload: {}
        }
        
        if (token) {
          initMessage.payload.Authorization = `Bearer ${token}`
        }
        
        send(ws, initMessage)
      }

      ws.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data)

          switch (message.type) {
            case "connection_ack":
              send(ws, {
                id: `trip-${tripId}`,
                type: "subscribe",
                payload: {
                  query: TRIP_SUBSCRIPTION,
                  variables: { tripId: String(tripId) },
                },
              })
              break

            case "next":
            case "data":
              if (message.payload?.data?.trip) {
                const tripData = message.payload.data.trip as TripSubscriptionData
                setData(tripData)
                onUpdateRef.current?.(tripData)
              }
              break

            case "error": {
              console.warn("[TripSubscription] Subscription error:", message.payload)
              const err = new Error(message.payload?.message || "Subscription error")
              setError(err.message)
              onErrorRef.current?.(err)
              break
            }

            case "complete":
              break

            // graphql-transport-ws keepalive
            case "ping":
              send(ws, { type: "pong", payload: message.payload ?? {} })
              break
            case "pong":
              break

            default:
              break
          }
        } catch (err) {
          console.warn("[TripSubscription] Ignored a message we could not parse:", err)
        }
      }

      ws.onerror = () => {
        // The browser gives no detail in this event. `onclose` always follows
        // and drives the retry, so only the state changes here. This stops the
        // empty `{}` event from filling the console with errors.
        isConnectingRef.current = false
        setIsConnected(false)
      }

      ws.onclose = (event) => {
        isConnectingRef.current = false
        setIsConnected(false)
        if (wsRef.current === ws) wsRef.current = null

        // 1000 is a normal close, usually our own cleanup.
        if (event.code === 1000) return

        if (event.code === 4406) {
          console.warn("[TripSubscription] Server rejected the live protocol (4406).")
          const err = new Error("Live updates are not supported by the server.")
          setError(err.message)
          onErrorRef.current?.(err)
          return
        }

        // Attempt reconnection with exponential backoff
        if (
          shouldReconnectRef.current &&
          enabled &&
          tripId &&
          reconnectAttemptsRef.current < maxReconnectAttempts
        ) {
          reconnectAttemptsRef.current++
          const delay = Math.min(1000 * Math.pow(2, reconnectAttemptsRef.current), 30000)
          reconnectTimeoutRef.current = setTimeout(() => {
            // Trigger reconnection by updating state
            if (shouldReconnectRef.current && enabled && tripId) {
              setReconnectTrigger(prev => prev + 1)
            }
          }, delay)
          return
        }

        // No more retries: tell the page once, so the user is not left guessing.
        if (shouldReconnectRef.current && enabled && tripId) {
          const err = new Error("Live trip updates stopped. Reload the page to try again.")
          setError(err.message)
          onErrorRef.current?.(err)
        }
      }
    } catch (err) {
      console.warn("[TripSubscription] Could not open the live socket:", err)
      isConnectingRef.current = false
      const error = err instanceof Error ? err : new Error("Failed to create WebSocket")
      setError(error.message)
      onErrorRef.current?.(error)
    }

    return cleanup
  }, [tripId, enabled, cleanup, reconnectTrigger])

  return {
    data,
    isConnected,
    error,
    reconnect: () => setReconnectTrigger((value) => value + 1),
  }
}
