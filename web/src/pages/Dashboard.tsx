import PageHeader from '@/components/common/PageHeader'
import { useAuth } from '@/lib/auth'

export default function Dashboard() {
  const { user } = useAuth()

  return (
    <PageHeader
      title="Dashboard"
      description={`Signed in as ${user?.email}`}
    />
  )
}