import { useState } from 'react'
import { Play } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface VideoEmbedProps {
  /**
   * YouTube video id of the stream itself.
   *
   * Not a channel id: the `embed/live_stream?channel=` form that resolves a
   * channel's current broadcast now answers with "Error 153 — video player
   * configuration error" and plays nothing. Pointing at the video directly is
   * the only form that still works, and both streams here are permanent 24/7
   * channels whose ids are stable.
   */
  videoId: string
  title: string
  /** Render the iframe immediately instead of behind a click-to-play cover. */
  autoLoad?: boolean
  className?: string
}

/**
 * Click-to-play YouTube live embed.
 *
 * The iframe is only mounted after an explicit click: three concurrent live
 * players would otherwise start buffering on page load, and the cover keeps
 * the panel cheap until the user actually wants the stream.
 */
export default function VideoEmbed({
  videoId,
  title,
  autoLoad = false,
  className,
}: VideoEmbedProps) {
  const [playing, setPlaying] = useState(autoLoad)

  return (
    <div className={cn('relative min-h-0 flex-1 bg-bg-app', className)}>
      {playing ? (
        <iframe
          title={title}
          src={`https://www.youtube.com/embed/${videoId}?autoplay=1&mute=1&playsinline=1`}
          allow="accelerometer; autoplay; encrypted-media; picture-in-picture"
          allowFullScreen
          className="absolute inset-0 h-full w-full border-0"
        />
      ) : (
        <button
          type="button"
          onClick={() => setPlaying(true)}
          className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-text-secondary transition-colors duration-100 hover:bg-bg-panel-raised hover:text-text-primary"
        >
          <Play size={20} strokeWidth={1.5} />
          <span className="text-label-sm">Play {title} live</span>
        </button>
      )}
    </div>
  )
}
