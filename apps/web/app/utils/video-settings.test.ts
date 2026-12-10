import { describe, expect, it } from 'vitest'
import { videoTemplates } from './video-templates'
import { resolveVideoSettings } from './video-settings'
import { videoCueSchedule, videoTimelineDuration } from './video-timeline'

describe('video scene resolution', () => {
  it('discards scene edits when switching presets while retaining canvas choices', () => {
    const template = videoTemplates.find(item => item.collection === 'carousel')!
    const previous = { ...resolveVideoSettings(template), fit: 'cover' as const, glassEffect: true, rotationZ: 77, format: 'square' as const, fps: 60 as const }
    const next = resolveVideoSettings(template, previous)
    expect(next.fit).toBe('contain')
    expect(next.glassEffect).toBe(false)
    expect(next.rotationZ).toBe(0)
    expect(next.format).toBe('square')
    expect(next.fps).toBe(60)
    expect(previous.rotationZ).toBe(77)
  })

  it('produces fresh settings rather than mutating preset definitions', () => {
    const template = videoTemplates[0]!
    const settings = resolveVideoSettings(template)
    settings.secondsPerSlide = 99
    expect(resolveVideoSettings(template).secondsPerSlide).not.toBe(99)
  })

  it('keeps sound cues inside the composition duration for every preset', () => {
    for (const template of videoTemplates) {
      const settings = resolveVideoSettings(template)
      const duration = videoTimelineDuration(settings, template, 8)
      const schedule = videoCueSchedule(settings, template, 8)
      expect(duration, template.id).toBeGreaterThan(0)
      expect(schedule.times.every(time => time > 0 && time < duration), template.id).toBe(true)
      expect(schedule.windows.every(window => window.start < duration), template.id).toBe(true)
    }
  })
})
