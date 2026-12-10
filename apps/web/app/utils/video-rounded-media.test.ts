import { describe, expect, it, vi } from 'vitest'
import { paintRoundedMedia } from './video-rounded-media'

const context = () => ({ save: vi.fn(), restore: vi.fn(), beginPath: vi.fn(), roundRect: vi.fn(), clip: vi.fn(), drawImage: vi.fn() })

describe('rounded fitted media', () => {
  it('rounds a landscape image inside a portrait slot rather than the empty margins', () => {
    const drawing = context()
    paintRoundedMedia(drawing as unknown as CanvasRenderingContext2D, {} as CanvasImageSource, 1600, 900, 768, 1024, 'contain', 32)
    expect(drawing.roundRect).toHaveBeenCalledWith(0, 296, 768, 432, 32)
    expect(drawing.drawImage).toHaveBeenCalledWith({}, 0, 296, 768, 432)
  })

  it('rounds the cropped slot when filling', () => {
    const drawing = context()
    paintRoundedMedia(drawing as unknown as CanvasRenderingContext2D, {} as CanvasImageSource, 900, 1600, 400, 400, 'cover', 24)
    expect(drawing.roundRect).toHaveBeenCalledWith(0, 0, 400, 400, 24)
  })

  it('limits radius to the fitted image dimensions', () => {
    const drawing = context()
    paintRoundedMedia(drawing as unknown as CanvasRenderingContext2D, {} as CanvasImageSource, 2000, 100, 400, 400, 'contain', 100)
    expect(drawing.roundRect).toHaveBeenCalledWith(0, 190, 400, 20, 10)
  })
})
