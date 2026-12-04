import { createContext, useContext, useState, type ReactNode } from 'react'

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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(loadUser)

  async function login(email: string, password: string) {
    // FAKE: the real version will POST to the auth service.
    if (password !== 'password') {
      throw new Error('Invalid email or password')
    }
    const next: User = {
      email,
      role: email.startsWith('admin') ? 'admin' : 'viewer',
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    setUser(next)
  }

  function logout() {
    localStorage.removeItem(STORAGE_KEY)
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