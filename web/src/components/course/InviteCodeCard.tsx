import { useState } from 'react'
import { Copy, KeyRound, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import ConfirmDialog from '@/components/common/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'

export default function InviteCodeCard({
  courseId,
  code,
  onRegenerated,
}: {
  courseId: string
  code: string
  onRegenerated: () => void
}) {
  const [confirming, setConfirming] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(code)
      toast.success('Invitation code copied')
    } catch {
      toast.error('Could not copy. Select the code and copy it by hand.')
    }
  }

  async function regenerate() {
    await api(`/courses/${courseId}/invite-code`, { method: 'POST' })
    onRegenerated()
    toast.success('New invitation code created')
  }

  return (
    <div className="flex flex-col gap-4 rounded-xl border bg-card p-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-4">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
          <KeyRound className="size-5" />
        </div>
        <div>
          <p className="text-sm text-muted-foreground">Invitation code</p>
          <p className="font-mono text-2xl font-semibold tracking-widest select-all">{code}</p>
        </div>
      </div>
      <div className="flex gap-2">
        <Button onClick={copy}>
          <Copy />
          Copy
        </Button>
        <Button variant="outline" onClick={() => setConfirming(true)}>
          <RefreshCw />
          Regenerate
        </Button>
      </div>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Create a new invitation code?"
        description="The old code stops working. Students who already joined keep their access."
        confirmLabel="Regenerate"
        onConfirm={regenerate}
      />
    </div>
  )
}
