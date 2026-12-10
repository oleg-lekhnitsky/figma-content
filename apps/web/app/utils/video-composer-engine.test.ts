import { afterEach, describe, expect, it, vi } from 'vitest'
import { ref, shallowRef } from 'vue'
import { createVideoComposerEngine } from './video-composer-engine'
import { recordVideoSession } from './video-export-session'

vi.mock('./video-export-session', () => ({ recordVideoSession: vi.fn() }))
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks() })

describe('isolated export renderer', () => {
  it('keeps export settings and canvas separate from subsequent editor changes', async () => {
    vi.stubGlobal('cancelAnimationFrame', vi.fn())
    vi.stubGlobal('document', { createElement: () => ({}) })
    let finish!: () => void
    vi.mocked(recordVideoSession).mockImplementation(() => new Promise(resolve => { finish = resolve }))
    const editor = createVideoComposerEngine(shallowRef([]), ref('Board'), 'flicker-01', { reactive: false })
    const preview = {} as HTMLCanvasElement
    editor.setCanvas(preview)
    const exporting = editor.renderVideo()
    const session = vi.mocked(recordVideoSession).mock.calls[0]![0]
    const originalDuration = session.duration
    editor.settings.value.secondsPerSlide = 99
    editor.settings.value.format = 'square'
    expect(session.settings.secondsPerSlide).not.toBe(99)
    expect(session.settings.format).toBe('portrait')
    expect(session.duration).toBe(originalDuration)
    expect(session.canvas).not.toBe(preview)
    expect(editor.exporting.value).toBe(true)
    await editor.renderVideo()
    expect(recordVideoSession).toHaveBeenCalledOnce()
    editor.dispose()
    expect(session.signal.aborted).toBe(true)
    finish()
    await exporting
    expect(editor.exporting.value).toBe(false)
  })
})
