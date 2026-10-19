import { call, request } from './client'
import { forgetThisBrowser } from './push'

const BASE = '/api/auth/browser/v1'

export interface SessionUser {
  id: string
  email: string
  display: string
}

interface ApiErrorDetail {
  message: string
  code?: string
  param?: string
}

interface AllauthBody<T> {
  status: number
  data: T
  meta?: Record<string, unknown>
  errors?: ApiErrorDetail[]
}

export class AuthError extends Error {
  errors: ApiErrorDetail[]

  constructor(errors: ApiErrorDetail[]) {
    super(errors[0]?.message ?? 'Authentication failed')
    this.errors = errors
  }
}

// GET'ing config is what makes Django set the csrftoken cookie -- call this
// once before any login/signup/logout POST.
export async function bootstrapCsrf(): Promise<void> {
  await request(`${BASE}/config`)
}

export async function getSession(): Promise<SessionUser | null> {
  const { body } = await request<AllauthBody<{ user: SessionUser }>>(`${BASE}/auth/session`)
  return body.status === 200 ? body.data.user : null
}

export async function signup(email: string, password: string): Promise<SessionUser> {
  const { body } = await request<AllauthBody<{ user: SessionUser }>>(`${BASE}/auth/signup`, {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  })
  if (body.status !== 200) throw new AuthError(body.errors ?? [])
  return body.data.user
}

export async function login(email: string, password: string): Promise<SessionUser> {
  const { body } = await request<AllauthBody<{ user: SessionUser }>>(`${BASE}/auth/login`, {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  })
  if (body.status !== 200) throw new AuthError(body.errors ?? [])
  return body.data.user
}

export async function loginWithGoogle(idToken: string): Promise<SessionUser> {
  const { body } = await request<AllauthBody<{ user: SessionUser }>>(
    `${BASE}/auth/provider/token`,
    {
      method: 'POST',
      body: JSON.stringify({
        provider: 'google',
        process: 'login',
        token: {
          client_id: import.meta.env.VITE_GOOGLE_CLIENT_ID,
          id_token: idToken,
        },
      }),
    },
  )
  if (body.status !== 200) throw new AuthError(body.errors ?? [])
  return body.data.user
}

export async function changePassword(
  newPassword: string,
  currentPassword?: string,
): Promise<SessionUser> {
  const { body } = await request<AllauthBody<{ user: SessionUser }>>(
    `${BASE}/account/password/change`,
    {
      method: 'POST',
      body: JSON.stringify({
        new_password: newPassword,
        ...(currentPassword ? { current_password: currentPassword } : {}),
      }),
    },
  )
  if (body.status !== 200) throw new AuthError(body.errors ?? [])
  return body.data.user
}

export async function logout(): Promise<void> {
  // A failure here must not stop the logout itself.
  await forgetThisBrowser().catch(() => undefined)
  await request(`${BASE}/auth/session`, { method: 'DELETE' })
}

// Always answers 200 for existing and unknown emails alike (anti-enumeration),
// so a non-400 response only means "if that account exists, a mail is on its way".
export async function requestPasswordReset(email: string): Promise<void> {
  const { body } = await request<AllauthBody<unknown>>(`${BASE}/auth/password/request`, {
    method: 'POST',
    body: JSON.stringify({ email }),
  })
  if (body.status === 400) throw new AuthError(body.errors ?? [])
}

export async function resetPassword(key: string, password: string): Promise<void> {
  const { body } = await request<AllauthBody<unknown>>(`${BASE}/auth/password/reset`, {
    method: 'POST',
    body: JSON.stringify({ key, password }),
  })
  // A successful reset deliberately leaves the user logged out, which
  // allauth reports as 401 (here's-how-to-authenticate) -- only 400 means
  // the key or password was actually rejected.
  if (body.status === 400) throw new AuthError(body.errors ?? [])
}

export async function verifyEmail(key: string): Promise<void> {
  const { body } = await request<AllauthBody<unknown>>(`${BASE}/auth/email/verify`, {
    method: 'POST',
    body: JSON.stringify({ key }),
  })
  if (body.status === 400) throw new AuthError(body.errors ?? [])
}

// Plain DRF endpoint (not allauth headless) -- pops a one-shot session flag,
// so this only ever returns true once per occurrence.
export async function consumePasswordClearedNotice(): Promise<boolean> {
  const { password_cleared } = await call<{ password_cleared: boolean }>(
    '/api/password-cleared-notice/',
  )
  return password_cleared
}
