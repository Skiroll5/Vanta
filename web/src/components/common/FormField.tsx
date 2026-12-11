import { useId, type ComponentProps } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

// A labelled input with an optional hint or error underneath.
export default function FormField({
  label,
  hint,
  error,
  ...inputProps
}: { label: string; hint?: string; error?: string } & ComponentProps<'input'>) {
  const id = useId()
  const messageId = `${id}-message`
  const message = error ?? hint

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={message ? messageId : undefined}
        {...inputProps}
      />
      {message && (
        <p
          id={messageId}
          className={
            error
              ? 'text-xs text-destructive'
              : 'text-xs text-muted-foreground'
          }
        >
          {message}
        </p>
      )}
    </div>
  )
}
