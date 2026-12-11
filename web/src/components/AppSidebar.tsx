import { LogOut } from 'lucide-react'
import { Link, useLocation } from 'react-router'
import Logo, { LogoMark } from '@/components/brand/Logo'
import UserAvatar from '@/components/common/UserAvatar'
import { Button } from '@/components/ui/button'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
  SidebarRail,
  useSidebar,
} from '@/components/ui/sidebar'
import { navItems } from '@/config/nav'
import { useAuth } from '@/lib/auth'
import { coverGradient } from '@/lib/cover'
import type { Course } from '@/lib/types'
import { useApi } from '@/lib/useApi'

const MAX_COURSES = 6

export default function AppSidebar() {
  const { user, logout } = useAuth()
  const { pathname } = useLocation()
  const { setOpenMobile } = useSidebar()
  const { data } = useApi<{ courses: Course[] }>('/courses')

  const items = navItems.filter(
    (item) => !item.roles || (user && item.roles.includes(user.role)),
  )
  const courses = data?.courses.slice(0, MAX_COURSES)

  // On mobile the sidebar is a sheet: close it after choosing a page.
  const closeMobile = () => setOpenMobile(false)

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              render={<Link to="/" />}
              onClick={closeMobile}
              aria-label="Vanta Learn home"
            >
              {/* Full logo when open, only the mark when collapsed to icons. */}
              <Logo className="group-data-[collapsible=icon]:hidden" />
              <LogoMark
                size={24}
                className="hidden group-data-[collapsible=icon]:block"
              />
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {items.map(({ to, label, icon: Icon }) => (
                <SidebarMenuItem key={to}>
                  <SidebarMenuButton
                    render={<Link to={to} />}
                    onClick={closeMobile}
                    isActive={
                      to === '/'
                        ? pathname === '/'
                        : pathname === to || pathname.startsWith(`${to}/`)
                    }
                    tooltip={label}
                  >
                    <Icon />
                    <span>{label}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {(!courses || courses.length > 0) && (
          <SidebarGroup>
            <SidebarGroupLabel>My courses</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {!courses &&
                  [0, 1, 2].map((i) => <SidebarMenuSkeleton key={i} showIcon />)}
                {courses?.map((course) => (
                  <SidebarMenuItem key={course.id}>
                    <SidebarMenuButton
                      render={<Link to={`/courses/${course.id}`} />}
                      onClick={closeMobile}
                      isActive={pathname.startsWith(`/courses/${course.id}`)}
                      tooltip={course.title}
                    >
                      <CourseDot id={course.id} />
                      <span>{course.title}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>

      <SidebarFooter>
        {user && (
          <div className="flex items-center gap-2 rounded-lg p-1 group-data-[collapsible=icon]:justify-center">
            <Link
              to="/profile"
              onClick={closeMobile}
              className="flex min-w-0 flex-1 items-center gap-2 rounded-md p-1 outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-ring group-data-[collapsible=icon]:flex-none"
              aria-label="Your profile"
            >
              <UserAvatar name={user.name} />
              <span className="min-w-0 leading-tight group-data-[collapsible=icon]:hidden">
                <span className="block truncate text-sm font-medium">
                  {user.name}
                </span>
                <span className="block text-xs text-muted-foreground capitalize">
                  {user.role}
                </span>
              </span>
            </Link>
            <Button
              variant="ghost"
              size="icon"
              onClick={logout}
              aria-label="Sign out"
              className="group-data-[collapsible=icon]:hidden"
            >
              <LogOut />
            </Button>
          </div>
        )}
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  )
}

// Small coloured square in the course's cover colour.
function CourseDot({ id }: { id: string }) {
  return (
    <span
      className="size-4 shrink-0 rounded-[5px]"
      style={{ backgroundImage: coverGradient(id).css }}
    />
  )
}
