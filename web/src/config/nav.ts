import {
  BookOpen,
  LayoutDashboard,
  SearchCheck,
  Users,
  type LucideIcon,
} from 'lucide-react'
import type { Role } from '@/lib/types'

export type NavItem = {
  to: string
  label: string
  icon: LucideIcon
  roles?: Role[] // omitted: everyone
}

export const navItems: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/courses', label: 'Courses', icon: BookOpen },
  {
    to: '/investigations',
    label: 'Investigations',
    icon: SearchCheck,
    roles: ['admin', 'teacher'],
  },
  { to: '/users', label: 'Users', icon: Users, roles: ['admin'] },
]
