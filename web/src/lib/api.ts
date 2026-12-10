export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

// The text to show for a failed request.
export function errorMessage(err: unknown) {
  return err instanceof Error ? err.message : 'Something went wrong'
}

let unauthorizedHandler: (() => void) | null = null

export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  // A FormData body needs no Content-Type: the browser adds one with the boundary.
  const isForm = init.body instanceof FormData
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: {
      ...(isForm ? {} : { 'Content-Type': 'application/json' }),
      ...init.headers,
    },
  })

  const data = await res.json().catch(() => null)
  if (res.status === 401 && path !== '/login') unauthorizedHandler?.()
  if (!res.ok) throw new ApiError(res.status, data?.error ?? 'Request failed')
  return data as T
}
