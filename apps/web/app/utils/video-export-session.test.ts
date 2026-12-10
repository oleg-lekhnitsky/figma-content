import { afterEach, describe, expect, it, vi } from 'vitest'
import { recordVideoSession, type VideoRecordingSession } from './video-export-session'
import { defaultVideoSettings } from './video-settings'

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

const setup = () => {
  let time = 0
  const stop = vi.fn()
  const click = vi.fn()
  const tracks = [{ stop, requestFrame: vi.fn() }]
  const stream = { getTracks: () => tracks, getVideoTracks: () => tracks, addTrack: vi.fn() }
  let activeRecorder: Recorder | undefined
  class Recorder {
    static isTypeSupported = () => true
    state = 'inactive'
    onstop?: () => void
    onerror?: () => void
    start() { this.state = 'recording'; activeRecorder = this }
    stop() { this.state = 'inactive'; this.onstop?.() }
  }
  vi.stubGlobal('MediaRecorder', Recorder)
  vi.stubGlobal('navigator', { userAgent: 'test' })
  vi.stubGlobal('performance', { now: () => time })
  vi.stubGlobal('requestAnimationFrame', (callback: () => void) => setTimeout(() => { time += 1000; callback() }, 0))
  vi.stubGlobal('cancelAnimationFrame', clearTimeout)
  vi.stubGlobal('document', { createElement: () => ({ click }) })
  const controller = new AbortController()
  const feedback = vi.fn()
  const session: VideoRecordingSession = {
    canvas: { captureStream: () => stream } as unknown as HTMLCanvasElement,
    settings: { ...defaultVideoSettings }, duration: 1, title: 'Board',
    signal: controller.signal, cancel: () => controller.abort(),
    prepareMedia: vi.fn().mockResolvedValue(undefined), drawAt: vi.fn().mockResolvedValue(undefined), onFeedback: feedback,
  }
  const dispose = vi.fn()
  const audio = { stream: { getAudioTracks: () => [] } as unknown as MediaStream, start: vi.fn(), advance: vi.fn(), tailDurationMs: 0, dispose }
  return { session, stop, click, feedback, dispose, audio, controller, failRecording: () => activeRecorder?.onerror?.() }
}

describe('recording session cleanup', () => {
  it('downloads only after rendering and stopping the recorder', async () => {
    const test = setup()
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:recorded-video')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    await recordVideoSession(test.session, () => test.audio)
    expect(test.session.drawAt).toHaveBeenLastCalledWith(.999)
    expect(test.feedback).toHaveBeenLastCalledWith('MP4 exported.')
    expect(test.click).toHaveBeenCalledOnce()
    expect(test.stop).toHaveBeenCalledOnce()
    expect(test.dispose).toHaveBeenCalledOnce()
  })

  it('stops recording and releases audio when a later frame fails', async () => {
    const test = setup()
    vi.mocked(test.session.drawAt).mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('decoder failed'))
    await recordVideoSession(test.session, () => test.audio)
    expect(test.feedback).toHaveBeenLastCalledWith(expect.stringContaining('failed'))
    expect(test.stop).toHaveBeenCalledOnce()
    expect(test.dispose).toHaveBeenCalledOnce()
    expect(test.click).not.toHaveBeenCalled()
  })

  it('never downloads a recording after the owner closes', async () => {
    const test = setup()
    vi.mocked(test.session.drawAt).mockImplementation(async time => { if (time > 0) test.controller.abort() })
    await recordVideoSession(test.session, () => test.audio)
    expect(test.feedback).toHaveBeenLastCalledWith('Video export cancelled.')
    expect(test.stop).toHaveBeenCalledOnce()
    expect(test.dispose).toHaveBeenCalledOnce()
    expect(test.click).not.toHaveBeenCalled()
  })

  it('reports recorder failures as errors rather than user cancellation', async () => {
    const test = setup()
    vi.mocked(test.session.drawAt).mockImplementation(async time => { if (time > 0) test.failRecording() })
    await recordVideoSession(test.session, () => test.audio)
    expect(test.feedback).toHaveBeenLastCalledWith(expect.stringContaining('failed'))
    expect(test.dispose).toHaveBeenCalledOnce()
    expect(test.click).not.toHaveBeenCalled()
  })
})
