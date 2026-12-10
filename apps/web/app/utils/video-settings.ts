import type { VideoComposerSettings, VideoTemplate } from '../types/video-composer';
import { normalizeVideoDuration } from '../types/video-composer';
import { defaultVideoBackground } from './video-background';
export const defaultVideoSettings: Readonly<VideoComposerSettings> = { templateId: 'flicker-01', format: 'portrait', fit: 'contain', transition: 'fade', secondsPerSlide: 6, showTitles: false, direction: 'up', gap: 40, tilt: 0, scaleCenter: false, tiltMode: 'off', easing: 'glide', cornerRadius: 0, distance: 100, centerScale: 1.4, fade: 0, offsetX: 0, offsetY: 0, scaleFocus: 'center', solo: false, visibleCount: 6, planeSize: 100, planeRotation: 0, cycles: 1, loop: true, staggerFrames: 2, delayFrames: 0, cycleDegrees: 360, orbitRadius: 280, perspective: 140, rotationX: 0, rotationY: 0, rotationZ: 0, reverse: false, spin: 0, spread: 0, staggerSeconds: .4, scaleStyle: 'bloom', growFrom: 'center', imageFit: 'fit', flickerEffect: 'off', flipMaterial: 'lit', flipLightIntensity: 100, lightX: -3, lightY: 4, lightZ: 5, flipRoughness: 72, flipGridColumns: 1, flipGridRows: 1, flipGridGap: 4, flipStagger: 0, flickerPacing: 'equal', scaleDirection: 'forward', driftDirection: 'up', scaleAmount: 30, driftAmount: 30, gridMoveDistance: 300, gridStaggerCurve: 'linear', gridLayout: 'flat', gridTubeBend: 'outside', gridTubeMotion: 'continuous', gridTubeStepRotation: 20, gridTubeEmphasisStyle: 'stable', gridCameraZoom: 100, gridTubeStagger: 0, gridScatter: 0, gridRotationVariance: 0, gridScaleVariance: 0, gridEmphasis: 'none', gridEmphasisAmount: 0, gridEmphasisCurve: 'smooth', delaySeconds: 0, fps: 30, safeArea: false, exportMotionBlur: false, glassEffect: false, glassStrength: 55, ...defaultVideoBackground, globeMinScale: 10, globeMaxScale: 20, globeAxis: 'y', globeMotion: 'continuous', globeStops: 8, globeShuffle: false, globeFaceCamera: true, globeShowBackfaces: true, globeFlipImage: false, storiesBigScale: 115, storiesBigDrift: 40, storiesThumbSize: 85, storiesThumbAspect: '1:1', storiesContainerOpacity: 40, storiesContainerBlur: 60, storiesSelectorPad: 5, storiesSelectorStroke: 2, storiesDimAmount: 20, swipeAlternating: true };
/** Only canvas/output choices survive a preset change. Scene state starts fresh. */
export const resolveVideoSettings = (template: VideoTemplate, previous?: VideoComposerSettings): VideoComposerSettings => {
    const settings = { ...defaultVideoSettings, ...template.preset, templateId: template.id };
    if (previous) {
        for (const key of ['format', 'fps', 'safeArea', 'exportMotionBlur', 'backgroundType', 'backgroundColor', 'backgroundGradientColor', 'backgroundGradientAngle'] as const) {
            Object.assign(settings, { [key]: previous[key] });
        }
    }
    settings.secondsPerSlide = normalizeVideoDuration(settings.secondsPerSlide);
    return settings;
};
