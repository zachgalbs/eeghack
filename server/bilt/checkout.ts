// Bilt Checkout (staging) partner API: client-credentials token + hosted sessions.
// The client secret comes from BILT_CLIENT_SECRET and is never logged.
import { randomUUID } from 'node:crypto';

const TOKEN_ENDPOINT = 'https://staging.biltrewards.com/realms/enterprise-partner/protocol/openid-connect/token';
const API_BASE = 'https://staging.partnerapi.biltrewards.com/partner/checkout/v1';
const CHECKOUT_PAGE = 'https://staging.biltrewards.com/checkout';

export interface CheckoutLineItem {
  integratorSkuId: string;
  title: string;
  lineItemType: 'PRODUCT';
  quantity: number;
  unitPriceCents: number;
  amountCents: number;
  currency: 'USD';
}

export interface CreateSessionInput {
  integratorCustomerId: string;
  orderId: string;
  lineItems: CheckoutLineItem[];
  metadata?: Record<string, string>;
  redirectOverrides?: { paymentSuccess?: string; sessionCancel?: string; sessionExpired?: string };
}

export interface CheckoutSession {
  sessionId: string;
  mode: string;
  status: 'OPEN' | 'COMPLETED' | 'CANCELLED' | 'EXPIRED' | 'FAILED' | 'REVERSED' | string;
  orderId: string;
  amounts?: { subtotalCents: number; currency: string };
  checkoutPaymentId?: string | null;
  launchCode?: string;
  launchCodeExpiresAt?: string;
  expiresAt?: string;
}

export class CheckoutError extends Error {
  status: number;
  code: string;
  requestId?: string;
  constructor(status: number, code: string, message: string, requestId?: string) {
    super(`Bilt Checkout ${status} ${code}: ${message}${requestId ? ` (requestId ${requestId})` : ''}`);
    this.status = status;
    this.code = code;
    this.requestId = requestId;
  }
}

let cached: { token: string; expiresAt: number } | null = null;

async function accessToken(force = false): Promise<string> {
  if (!force && cached && cached.expiresAt - 60_000 > Date.now()) return cached.token;
  const secret = process.env.BILT_CLIENT_SECRET;
  if (!secret) throw new Error('BILT_CLIENT_SECRET is not set (put it in .env; see .env.example).');
  const res = await fetch(TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: process.env.BILT_CLIENT_ID ?? 'partner-bilt-hackathon',
      client_secret: secret,
    }),
  });
  const body = (await res.json().catch(() => ({}))) as any;
  if (!res.ok) throw new Error(`Bilt Checkout token ${res.status}: ${body.error ?? 'unknown'} ${body.error_description ?? ''}`);
  cached = { token: body.access_token, expiresAt: Date.now() + body.expires_in * 1000 };
  return cached.token;
}

async function api(path: string, init: RequestInit = {}, retried = false): Promise<any> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${await accessToken(retried)}` },
  });
  if (res.status === 401 && !retried) return api(path, init, true);
  const body = (await res.json().catch(() => ({}))) as any;
  if (!res.ok) {
    const e = body.error ?? {};
    throw new CheckoutError(res.status, e.code ?? 'UNKNOWN', e.message ?? res.statusText, e.requestId);
  }
  return body.data;
}

/** Reuse the same idempotencyKey to get a fresh launchCode for an open, unused session. */
export function createSession(input: CreateSessionInput, idempotencyKey: string = randomUUID()): Promise<CheckoutSession> {
  return api('/checkout-sessions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify(input),
  });
}

export function getSession(sessionId: string): Promise<CheckoutSession> {
  return api(`/checkout-sessions/${encodeURIComponent(sessionId)}`);
}

/** The launch code goes in the URL fragment only; do not log this URL. */
export function checkoutUrl(session: Pick<CheckoutSession, 'sessionId' | 'launchCode'>): string {
  return `${CHECKOUT_PAGE}/${session.sessionId}#launchCode=${session.launchCode}`;
}
