/**
 * Payment Gateways API client functions and hooks.
 */
import { useMutation, useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api-client'
import { queryKeys } from '@/api/query-keys'
export interface GatewayClientConfig {
  id: string
  name: string
  enabled: boolean
  test_mode: boolean
  publishable_key?: string
  client_id?: string
  key_id?: string
}

export interface GatewaysConfigResponse {
  gateways: Record<string, GatewayClientConfig>
}

export interface CheckoutSessionParams {
  invoice_id: number
  gateway?: string
  amount_minor?: number
  customer_email?: string
  success_url?: string
  cancel_url?: string
}

export interface CheckoutSessionResponse {
  gateway: string
  session_id: string
  url: string
  publishable_key?: string
  client_id?: string
  key_id?: string
  payment_link_id?: string
  reference_id?: string
  amount_minor: number
  currency: string
  invoice_id: number
  invoice_number: string
}

/**
 * Retrieves public configurations for active gateways.
 */
export function useGatewaysConfig(options?: { enabled?: boolean }) {
  const isPro = typeof window === 'undefined' || (
    window.CodeCloveConfig?.isPro !== false &&
    window.CodeClovePortalConfig?.isPro !== false
  )
  const isEnabled = options?.enabled !== undefined ? options.enabled : isPro

  return useQuery<GatewaysConfigResponse, Error>({
    queryKey: queryKeys.finance.gatewaysConfig(),
    queryFn: async () => {
      const res = await api.get<GatewaysConfigResponse>('finance/gateways/config')
      return res.data
    },
    staleTime: 60000,
    enabled: isEnabled,
  })
}

/**
 * Hook to initialize a payment checkout session.
 */
export function useCreateCheckoutSession() {
  return useMutation({
    mutationFn: async (params: CheckoutSessionParams): Promise<CheckoutSessionResponse> => {
      const res = await api.post<CheckoutSessionResponse>('finance/gateways/checkout-session', params)
      return res.data
    },
  })
}

export interface PayPalCaptureParams {
  order_id: string
  invoice_id?: number
}

export interface PayPalCaptureResponse {
  success: boolean
  payment?: Record<string, unknown>
  transaction_id: string
  order_id: string
  message?: string
}

/**
 * Hook to capture an authorized PayPal order after approval redirect.
 */
export function useCapturePayPalOrder() {
  return useMutation({
    mutationFn: async (params: PayPalCaptureParams): Promise<PayPalCaptureResponse> => {
      const res = await api.post<PayPalCaptureResponse>('finance/gateways/paypal/capture', params)
      return res.data
    },
  })
}

export interface StripeVerifyParams {
  session_id: string
  invoice_id?: number
}

export interface StripeVerifyResponse {
  success: boolean
  data?: {
    status: string
    session_id: string
    payment_id: number
  }
}

/**
 * Hook to verify and capture a completed Stripe checkout session upon customer return.
 */
export function useVerifyStripeSession() {
  return useMutation({
    mutationFn: async (params: StripeVerifyParams): Promise<StripeVerifyResponse> => {
      const res = await api.post<StripeVerifyResponse>('finance/gateways/stripe/verify', params)
      return res.data
    },
  })
}

export interface RazorpayVerifyParams {
  payment_link_id: string
  invoice_id?: number
  razorpay_payment_link_reference_id?: string
  razorpay_payment_link_status?: string
  razorpay_payment_id?: string
  razorpay_signature?: string
}

export interface RazorpayVerifyResponse {
  success: boolean
  status: string
  session_id: string
  payment_link_id?: string
  razorpay_payment_id?: string
  invoice_id?: number
  payment_id?: number
}

/**
 * Hook to verify a Razorpay Payment Link server-side upon customer return.
 */
export function useVerifyRazorpayPayment() {
  return useMutation({
    mutationFn: async (params: RazorpayVerifyParams): Promise<RazorpayVerifyResponse> => {
      const res = await api.post<RazorpayVerifyResponse>('finance/gateways/razorpay/verify', params)
      return res.data
    },
  })
}
