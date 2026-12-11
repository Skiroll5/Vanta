import { useRef, useState } from 'react'
import { FileVideo, Upload } from 'lucide-react'
import { formatBytes } from '@/lib/format'
import { cn } from '@/lib/utils'

// Drag a video here or click to pick one. The parent owns the chosen File.
export default function FileDropzone({
  file,
  onChange,
  accept = 'video/*',
  disabled = false,
}: {
  file: File | null
  onChange: (file: File | null) => void
  accept?: string
  disabled?: boolean
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)

  function pick(list: FileList | null) {
    const picked = list?.[0]
    // Dropped files bypass the input's accept filter, so check the type here too.
    if (picked && picked.type.startsWith(accept.replace('*', ''))) onChange(picked)
  }

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => inputRef.current?.click()}
      onDragOver={(e) => {
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault()
        setDragging(false)
        if (!disabled) pick(e.dataTransfer.files)
      }}
      className={cn(
        'flex w-full flex-col items-center gap-2 rounded-xl border border-dashed px-4 py-8 text-center transition-colors outline-none hover:bg-muted/50 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50',
        dragging && 'border-primary bg-accent',
      )}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          pick(e.target.files)
          e.target.value = '' // lets the same file be picked again
        }}
        tabIndex={-1}
      />
      {file ? (
        <>
          <FileVideo className="size-8 text-primary" />
          <span className="max-w-full truncate text-sm font-medium">
            {file.name}
          </span>
          <span className="text-xs text-muted-foreground">
            {formatBytes(file.size)} · click or drop to replace
          </span>
        </>
      ) : (
        <>
          <Upload className="size-8 text-muted-foreground" />
          <span className="text-sm font-medium">
            Drop a video here, or click to choose
          </span>
          <span className="text-xs text-muted-foreground">MP4, MOV, WebM</span>
        </>
      )}
    </button>
  )
}
