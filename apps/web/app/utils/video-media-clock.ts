/** Resolve only when the decoder has reached the requested composition time. */
export const seekVideoFrame = (video: HTMLVideoElement, time: number, signal: AbortSignal, tolerance = .001): Promise<void> => {
  if (signal.aborted) return Promise.reject(new DOMException('Rendering cancelled', 'AbortError'))
  if (!Number.isFinite(video.duration) || video.duration <= 0) return Promise.resolve()
  const target = Math.min(Math.max(0, video.duration - .001), ((time % video.duration) + video.duration) % video.duration)
  if (!video.seeking && Math.abs(video.currentTime - target) <= tolerance) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timeout)
      video.removeEventListener('seeked', ready)
      video.removeEventListener('error', failed)
      signal.removeEventListener('abort', aborted)
    }
    const ready = () => { cleanup(); resolve() }
    const failed = () => { cleanup(); reject(new Error('Could not decode the requested video frame')) }
    const aborted = () => { cleanup(); reject(new DOMException('Rendering cancelled', 'AbortError')) }
    const timeout = setTimeout(failed, 15000)
    video.addEventListener('seeked', ready, { once: true })
    video.addEventListener('error', failed, { once: true })
    signal.addEventListener('abort', aborted, { once: true })
    try { if (Math.abs(video.currentTime - target) > tolerance) video.currentTime = target } catch { failed() }
  })
}
