import { Outlet } from 'react-router'
import { ThemeToggle } from '@/components/ThemeToggle'

export default function Layout() {
  return (
    <>
      <div className="fixed top-4 right-4 z-50 text-white lg:text-foreground">
        <ThemeToggle />
      </div>
      <Outlet />
    </>
  )
}