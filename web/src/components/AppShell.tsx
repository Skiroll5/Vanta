import { Outlet } from 'react-router'
import AppBreadcrumbs from '@/components/AppBreadcrumbs'
import AppSidebar from '@/components/AppSidebar'
import { ThemeToggle } from '@/components/ThemeToggle'
import UserMenu from '@/components/UserMenu'
import { Separator } from '@/components/ui/separator'
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from '@/components/ui/sidebar'
import { Toaster } from '@/components/ui/sonner'
import { BreadcrumbProvider } from '@/lib/breadcrumbs'
import { CoursesProvider } from '@/lib/courses'

export default function AppShell() {
  return (
    <SidebarProvider>
      <BreadcrumbProvider>
        <CoursesProvider>
        <AppSidebar />
        <SidebarInset className="min-w-0">
          <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b bg-background/80 px-4 backdrop-blur">
            <SidebarTrigger />
            <Separator orientation="vertical" className="mx-1 h-5 self-center" />
            <AppBreadcrumbs />
            <div className="ml-auto flex items-center gap-1">
              <ThemeToggle />
              <UserMenu />
            </div>
          </header>
          <div className="mx-auto w-full max-w-6xl flex-1 p-4 md:p-8">
            <Outlet />
          </div>
        </SidebarInset>
        </CoursesProvider>
      </BreadcrumbProvider>
      <Toaster />
    </SidebarProvider>
  )
}
