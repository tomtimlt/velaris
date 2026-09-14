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
  className?: string
}

/**
 * YouTube live embed with the native player chrome.
 *
 * Autoplay is off: the stream only starts when the user hits YouTube's own
 * play control, so two live players do not start buffering on page load.
 */
export default function VideoEmbed({ videoId, title, className }: VideoEmbedProps) {
  return (
    <div className={cn('relative min-h-0 flex-1 bg-bg-app', className)}>
      <iframe
        title={title}
        src={`https://www.youtube.com/embed/${videoId}?autoplay=0&controls=1&playsinline=1&rel=0`}
        allow="accelerometer; autoplay; encrypted-media; picture-in-picture"
        allowFullScreen
        className="absolute inset-0 h-full w-full border-0"
      />
    </div>
  )
}
