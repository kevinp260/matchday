export interface RawResponse<T> {
  httpStatus: number
  body: T
}

function getCookie(name: string): string | null {
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`))
  return match ? decodeURIComponent(match[1]) : null
}

export async function request<T = unknown>(
  path: string,
  options: RequestInit = {},
): Promise<RawResponse<T>> {
  const method = (options.method ?? 'GET').toUpperCase()
  const headers = new Headers(options.headers)

  if (!['GET', 'HEAD'].includes(method)) {
    const csrftoken = getCookie('csrftoken')
    if (csrftoken) headers.set('X-CSRFToken', csrftoken)
  }
  if (options.body) headers.set('Content-Type', 'application/json')

  const res = await fetch(path, {
    ...options,
    method,
    headers,
    credentials: 'same-origin',
  })

  const body = res.status === 204 ? (null as T) : ((await res.json()) as T)
  return { httpStatus: res.status, body }
}

// For plain DRF endpoints (not allauth headless, which has its own
// {status, data, errors} envelope handled separately in api/auth.ts).
function extractErrorMessage(status: number, body: unknown): string {
  // DRF renders a bare `raise ValidationError("msg")` as a top-level JSON
  // array (`["msg"]`), and `raise ValidationError({"detail": "msg"})` as
  // `{"detail": ["msg"]}` -- both wrap the message in a list.
  if (Array.isArray(body) && body.length > 0) return String(body[0])
  if (body && typeof body === 'object' && 'detail' in body) {
    const detail = (body as { detail: unknown }).detail
    return Array.isArray(detail) ? String(detail[0]) : String(detail)
  }
  // kvn-notify's endpoints (/api/notify/) answer errors as {"error": "msg"}.
  if (body && typeof body === 'object' && 'error' in body) {
    return String((body as { error: unknown }).error)
  }
  return `Request failed (${status})`
}

export class ApiError extends Error {
  status: number
  body: unknown

  constructor(status: number, body: unknown) {
    super(extractErrorMessage(status, body))
    this.status = status
    this.body = body
  }
}

export async function call<T>(path: string, options?: RequestInit): Promise<T> {
  const { httpStatus, body } = await request<T>(path, options)
  if (httpStatus >= 400) throw new ApiError(httpStatus, body)
  return body
}
