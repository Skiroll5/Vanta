import { Button } from '@/components/ui/button'
import { useAuth } from '@/lib/auth'

export default function Home() {
  const { user, logout } = useAuth()

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4">
      <h1 className="text-2xl font-semibold">Welcome to Vanta</h1>
      <p className="text-muted-foreground">
        {user?.email} ({user?.role})
      </p>
      <Button variant="outline" onClick={logout}>
        Sign out
      </Button>
    </div>
  )
}