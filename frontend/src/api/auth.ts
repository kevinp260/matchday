import { request } from './client'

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

export async function logout(): Promise<void> {
  await request(`${BASE}/auth/session`, { method: 'DELETE' })
}
