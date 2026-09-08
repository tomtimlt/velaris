import { useEffect, useRef, useState } from 'react'
import { Power, Volume2, VolumeX } from 'lucide-react'
import { cn } from '@/lib/utils'
import SegmentedControl from './SegmentedControl'

interface RadioStation {
  value: string
  label: string
  name: string
  url: string
}

/** Live news radio, one stream per language. */
const STATIONS: RadioStation[] = [
  {
    value: 'EN',
    label: 'EN',
    name: 'BBC World Service',
    url: 'https://stream.live.vc.bbcmedia.co.uk/bbc_world_service',
  },
  {
    value: 'FR',
    label: 'FR',
    name: 'France Info',
    url: 'https://icecast.radiofrance.fr/franceinfo-midfi.mp3',
  },
]

/**
 * Audio bar with a language switch and a power toggle.
 * Playback only starts on an explicit click — browsers block autoplay anyway.
 */
export default function RadioBar({ className }: { className?: string }) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const [lang, setLang] = useState(STATIONS[0].value)
  const [on, setOn] = useState(false)
  const [muted, setMuted] = useState(false)
  const [failed, setFailed] = useState(false)

  const station = STATIONS.find((s) => s.value === lang) ?? STATIONS[0]

  // Drives the <audio> element from state; failure is reported from the
  // rejection callback rather than synchronously, so no cascading render.
  useEffect(() => {
    const el = audioRef.current
    if (!el) return
    if (!on) {
      el.pause()
      return
    }
    el.load()
    el.play().catch(() => setFailed(true))
  }, [on, station.url])

  const toggle = () => {
    setFailed(false)
    setOn((v) => !v)
  }

  return (
    <div
      className={cn(
        'flex h-10 shrink-0 items-center gap-3 border-t border-border px-4',
        className,
      )}
    >
      <span className="text-section-label uppercase text-text-secondary">Radio</span>
      <span className="min-w-0 flex-1 truncate text-mono-sm text-text-primary">
        {failed ? 'Stream unavailable' : on ? station.name : '—'}
      </span>

      <SegmentedControl
        options={STATIONS}
        value={lang}
        onChange={(v) => {
          setFailed(false)
          setLang(v)
        }}
      />

      <button
        type="button"
        onClick={() => setMuted((m) => !m)}
        disabled={!on}
        className={cn(
          'transition-colors duration-100',
          on ? 'text-text-secondary hover:text-text-primary' : 'text-text-disabled',
        )}
      >
        {muted ? <VolumeX size={14} strokeWidth={1.5} /> : <Volume2 size={14} strokeWidth={1.5} />}
      </button>

      <button
        type="button"
        onClick={toggle}
        title={on ? 'Stop' : 'Play'}
        className={cn(
          'flex h-6 w-6 items-center justify-center rounded-full transition-colors duration-150',
          on ? 'bg-up text-white' : 'bg-bg-input text-text-secondary hover:text-text-primary',
        )}
      >
        <Power size={13} strokeWidth={1.5} />
      </button>

      <audio ref={audioRef} src={station.url} muted={muted} preload="none" />
    </div>
  )
}
