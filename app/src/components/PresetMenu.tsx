import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import * as Popover from '@radix-ui/react-popover'
import { Check, Plus, Settings, SlidersHorizontal } from 'lucide-react'
import { trpc } from '@/providers/trpc'
import { setActivePreset, usePresets } from '@/lib/presets'
import { cn } from '@/lib/utils'

/**
 * Quick preset switcher in the topbar: apply a saved view, duplicate the
 * current one under a new name, or jump to the management page.
 */
export default function PresetMenu() {
  const { query, presets, active } = usePresets()
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [name, setName] = useState('')
  const navigate = useNavigate()
  const utils = trpc.useUtils()

  const create = trpc.presets.create.useMutation({
    onSuccess: (created) => {
      setActivePreset(created.id)
      void utils.presets.list.invalidate()
      setName('')
      setSaving(false)
    },
  })

  const submitDuplicate = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !active) return
    create.mutate({ name: name.trim(), hiddenPaths: active.hiddenPaths })
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          className="flex h-7 items-center gap-1.5 rounded-md border border-border-strong bg-bg-input px-2 text-mono-sm text-text-primary transition-colors duration-150 hover:border-text-secondary hover:bg-bg-panel-raised"
        >
          <SlidersHorizontal size={13} strokeWidth={2} className="shrink-0 text-accent" />
          <span className="max-w-[96px] truncate">{active?.name ?? 'Default'}</span>
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={2}
          className="z-50 min-w-[210px] overflow-hidden rounded-xl ui-glass py-1"
        >
          <div className="px-3 pb-1 pt-1.5 text-section-label uppercase text-text-muted">
            Apply preset
          </div>
          {presets.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setActivePreset(p.id)
                setOpen(false)
              }}
              className={cn(
                'flex h-8 w-full items-center gap-2 px-3 text-left text-label-sm transition-colors duration-100',
                p.id === active?.id
                  ? 'bg-accent/15 text-text-primary'
                  : 'text-text-secondary hover:bg-bg-input hover:text-text-primary',
              )}
            >
              <span className="min-w-0 flex-1 truncate">{p.name}</span>
              {p.hiddenPaths.length > 0 && (
                <span className="shrink-0 text-mono-sm text-text-disabled">
                  {p.hiddenPaths.length} hidden
                </span>
              )}
              {p.id === active?.id && <Check size={13} strokeWidth={2.5} className="shrink-0 text-accent" />}
            </button>
          ))}
          {query.isLoading && <div className="px-3 py-2 text-label-sm text-text-muted">Loading presets…</div>}

          <div className="my-1 h-px bg-white/10" />

          {saving ? (
            <form onSubmit={submitDuplicate} className="flex items-center gap-1.5 px-3 py-1.5">
              <input
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Preset name"
                className="h-7 min-w-0 flex-1 rounded-sm border border-border bg-bg-input px-2 text-label-sm text-text-primary outline-none focus:border-border-strong"
              />
              <button
                type="submit"
                disabled={!name.trim() || create.isPending}
                className="flex h-7 shrink-0 items-center rounded-sm bg-accent-solid px-2 text-label-sm font-semibold text-white transition-colors duration-100 hover:bg-accent-solid-hover disabled:opacity-50"
              >
                {create.isPending ? 'Saving' : 'Save'}
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setSaving(true)}
              className="flex h-8 w-full items-center gap-2 px-3 text-left text-label-sm text-text-secondary transition-colors duration-100 hover:bg-bg-input hover:text-text-primary"
            >
              <Plus size={13} strokeWidth={2} className="shrink-0" />
              Save current as…
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setOpen(false)
              navigate('/presets')
            }}
            className="flex h-8 w-full items-center justify-between gap-2 px-3 text-left text-label-sm text-text-secondary transition-colors duration-100 hover:bg-bg-input hover:text-text-primary"
          >
            Manage presets
            <Settings size={12} strokeWidth={2} className="text-text-muted" />
          </button>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
