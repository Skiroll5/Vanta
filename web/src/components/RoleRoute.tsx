import { Navigate, Outlet } from 'react-router'
import { useAuth, type Role } from '@/lib/auth'

export default function RoleRoute({ roles }: { roles: Role[] }) {
  const { user } = useAuth()

  if (!user || !roles.includes(user.role)) {
    return <Navigate to="/" replace />
  }
  return <Outlet />
}