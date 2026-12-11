import PageHeader from '@/components/PageHeader'
import { useAuth } from '@/lib/auth'

export default function Home() {
  const { user } = useAuth()

  return (
    <PageHeader
      title="Dashboard"
      description={`Signed in as ${user?.email}`}
    />
  )
}