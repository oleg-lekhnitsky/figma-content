import { describe, expect, it, vi } from 'vitest'
import { seekVideoFrame } from './video-media-clock'

const video = () => Object.assign(new EventTarget(), { currentTime: 0, duration: 5, seeking: false }) as unknown as HTMLVideoElement

describe('composition media clock', () => {
  it('waits for decoding and wraps composition time into clip duration', async () => {
    const media = video()
    const ready = vi.fn()
    const pending = seekVideoFrame(media, 7, new AbortController().signal).then(ready)
    expect(media.currentTime).toBe(2)
    await Promise.resolve()
    expect(ready).not.toHaveBeenCalled()
    media.dispatchEvent(new Event('seeked'))
    await pending
    expect(ready).toHaveBeenCalledOnce()
  })

  it('cancels a pending seek when the rendering session closes', async () => {
    const controller = new AbortController()
    const pending = seekVideoFrame(video(), 1, controller.signal)
    controller.abort()
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('propagates decoder errors', async () => {
    const media = video()
    const pending = seekVideoFrame(media, 1, new AbortController().signal)
    media.dispatchEvent(new Event('error'))
    await expect(pending).rejects.toThrow('decode')
  })
})
