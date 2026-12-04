import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, setUnauthorizedHandler, tokenStore } from '@/lib/api'

export type Role = 'admin' | 'viewer'
export type User = { email: string; role: Role }

type AuthValue = {
  user: User | null
  login: (email: string, password: string) => Promise<void>
  logout: () => void
}

const STORAGE_KEY = 'vanta_user'
const AuthContext = createContext<AuthValue | null>(null)

function loadUser(): User | null {
  const raw = localStorage.getItem(STORAGE_KEY)
  return raw ? (JSON.parse(raw) as User) : null
}

function clearSession() {
  tokenStore.clear()
  localStorage.removeItem(STORAGE_KEY)
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(loadUser)

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearSession()
      setUser(null)
    })
    return () => setUnauthorizedHandler(null)
  }, [])

  async function login(email: string, password: string) {
    const data = await api<{ token: string; user: User }>('/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    })
    tokenStore.set(data.token)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data.user))
    setUser(data.user)
  }

  function logout() {
    clearSession()
    setUser(null)
  }

  return (
    <AuthContext value={{ user, login, logout }}>{children}</AuthContext>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}