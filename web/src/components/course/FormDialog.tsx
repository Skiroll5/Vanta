import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  // false while a request is running: the dialog cannot be closed then.
  dismissible?: boolean
  children: ReactNode
}

// The frame every create/edit dialog shares: title, description, content.
export default function FormDialog({
  open,
  onOpenChange,
  title,
  description,
  dismissible = true,
  children,
}: Props) {
  return (
    <Dialog open={open} onOpenChange={(next) => dismissible && onOpenChange(next)}>
      <DialogContent showCloseButton={dismissible}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  )
}

// Error line plus Cancel and submit buttons, at the bottom of a form.
export function FormActions({
  error,
  busy,
  submitLabel,
  busyLabel,
  disabled,
  onCancel,
}: {
  error: string
  busy: boolean
  submitLabel: string
  busyLabel: string
  disabled?: boolean
  onCancel?: () => void
}) {
  return (
    <>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={busy || disabled}>
          {busy ? busyLabel : submitLabel}
        </Button>
      </div>
    </>
  )
}
