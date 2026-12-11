import { useId, type ComponentProps } from 'react'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'

// A labelled textarea, the multi-line twin of FormField.
export default function TextareaField({
  label,
  ...props
}: { label: string } & ComponentProps<'textarea'>) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Textarea id={id} {...props} />
    </div>
  )
}
