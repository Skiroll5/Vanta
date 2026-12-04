import { LogOut, ShieldCheck } from 'lucide-react'
import { NavLink } from 'react-router'
import { ThemeToggle } from '@/components/ThemeToggle'
import { Button } from '@/components/ui/button'
import { navItems } from '@/config/nav'
import { useAuth } from '@/lib/auth'
import { cn } from '@/lib/utils'

export default function Sidebar() {
  const { user, logout } = useAuth()

  const items = navItems.filter(
    (item) => !item.roles || (user && item.roles.includes(user.role)),
  )

  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground">
      <div className="flex h-14 items-center gap-2 border-b border-sidebar-border px-4">
        <ShieldCheck className="size-5 text-sidebar-primary" />
        <span className="font-semibold tracking-tight">Vanta</span>
      </div>

      <nav className="flex flex-1 flex-col gap-1 p-2">
        {items.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end
            className={({ isActive }) =>
              cn(
                'flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors',
                isActive
                  ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                  : 'text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground',
              )
            }
          >
            <Icon className="size-4" />
            {label}
          </NavLink>
        ))}
      </nav>

      <div className="flex items-center justify-between gap-2 border-t border-sidebar-border p-3">
        <div className="min-w-0">
          <p className="truncate text-sm">{user?.email}</p>
          <p className="text-xs text-muted-foreground capitalize">
            {user?.role}
          </p>
        </div>
        <div className="flex shrink-0">
          <ThemeToggle />
          <Button
            variant="ghost"
            size="icon"
            onClick={logout}
            aria-label="Sign out"
          >
            <LogOut />
          </Button>
        </div>
      </div>
    </aside>
  )
}