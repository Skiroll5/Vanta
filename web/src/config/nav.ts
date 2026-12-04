import {
  BookOpen,
  LayoutDashboard,
  Users,
  type LucideIcon,
} from 'lucide-react'
import type { Role } from '@/lib/auth'

export type NavItem = {
  to: string
  label: string
  icon: LucideIcon
  roles?: Role[]
}

export const navItems: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/courses', label: 'Courses', icon: BookOpen },
  { to: '/users', label: 'Users', icon: Users, roles: ['admin'] },
]