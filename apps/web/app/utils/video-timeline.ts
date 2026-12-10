import type { VideoComposerSettings, VideoTemplate } from '../types/video-composer';
export const easingCurves: Record<VideoComposerSettings['easing'], readonly [
    number,
    number,
    number,
    number
]> = {
    flow: [.2, 0, .2, 1],
    glide: [.33, 0, 0, 1],
    linear: [0, 0, 1, 1],
    ease: [.25, .1, .25, 1],
    sweep: [.86, .14, .14, .86],
    smooth: [.76, 0, .24, 1]
};
export const cubicBezierProgress = (progress: number, [x1, y1, x2, y2]: readonly [
    number,
    number,
    number,
    number
]) => {
    if (progress <= 0 || progress >= 1 || (x1 === y1 && x2 === y2))
        return progress;
    const sample = (time: number, first: number, second: number) => ((1 - 3 * second + 3 * first) * time + (3 * second - 6 * first)) * time * time + 3 * first * time;
    let low = 0, high = 1, time = progress;
    for (let iteration = 0; iteration < 20; iteration++) {
        time = (low + high) / 2;
        if (sample(time, x1, x2) < progress)
            low = time;
        else
            high = time;
    }
    return sample(time, y1, y2);
};
export const inverseEasedProgress = (target: number, curve: readonly [
    number,
    number,
    number,
    number
]) => {
    let low = 0;
    let high = 1;
    for (let iteration = 0; iteration < 24; iteration += 1) {
        const midpoint = (low + high) / 2;
        if (cubicBezierProgress(midpoint, curve) < target)
            low = midpoint;
        else
            high = midpoint;
    }
    return (low + high) / 2;
};
export const videoTimelineDuration = (settings: VideoComposerSettings, template: VideoTemplate, assetCount: number) => template.collection === 'scale'
    ? Math.max(1, settings.visibleCount) * settings.staggerSeconds
    : template.collection === 'globe' && settings.globeMotion === 'stepped'
        ? settings.secondsPerSlide + Math.max(1, Math.round(settings.cycles * Math.min(settings.visibleCount, settings.globeStops))) * settings.delaySeconds
        : template.collection === 'orbit' ? Math.max(.5, settings.secondsPerSlide) + Math.max(0, settings.delaySeconds) * Math.max(1, settings.cycles * Math.max(1, Math.round(settings.visibleCount)))
            : template.collection === 'grid' && settings.gridBuildUp && settings.loop ? (settings.secondsPerSlide + (settings.gridLayout === 'tube' && settings.gridTubeMotion === 'continuous' ? 0 : settings.delaySeconds)) * settings.cycles * 2
                : template.collection === 'grid' ? (settings.secondsPerSlide + (settings.gridLayout === 'tube' && settings.gridTubeMotion === 'continuous' ? 0 : settings.delaySeconds)) * settings.cycles
                    : template.collection === 'carousel-3d' || template.collection === 'globe' ? settings.secondsPerSlide * settings.cycles
                        : template.collection === 'flicker' || template.collection === 'test' || template.collection === 'swipe-depth' ? settings.secondsPerSlide * settings.cycles
                            : template.collection === 'stories' ? settings.secondsPerSlide * settings.cycles
                                : Math.max(1, assetCount) * settings.secondsPerSlide;
export type MotionWindow = {
    start: number;
    duration: number;
    curve: readonly [
        number,
        number,
        number,
        number
    ];
};
export const videoCueSchedule = (settings: VideoComposerSettings, template: VideoTemplate, count: number) => {
    const motionCurve = (template.collection === 'grid' || template.collection === 'test' || (template.collection === 'flicker' && settings.flickerEffect === 'flip')) ? easingCurves[settings.easing] : template.bezier ?? easingCurves[settings.easing];
    const totalDuration = videoTimelineDuration(settings, template, count);
    const assetCount = Math.max(1, count);
    const visibleCount = Math.max(1, Math.round(settings.visibleCount));
    const duration = Math.max(.12, settings.secondsPerSlide);
    const cycles = Math.max(.01, settings.cycles);
    const collection = template.collection;
    const timelineDuration = Math.max(.12, totalDuration);
    const times: number[] = [];
    const windows: MotionWindow[] = [];
    let spacing = duration;
    const add = (time: number) => {
        if (time > .001 && time < timelineDuration - .001 && times.length < 1200)
            times.push(time);
    };
    const repeat = (first: number, span: number) => {
        spacing = Math.max(.001, span);
        for (let time = first; time < timelineDuration - .001 && times.length < 1200; time += spacing)
            add(time);
    };
    const addMotion = (start: number, motionDuration: number, curve = motionCurve) => {
        if (start < timelineDuration - .001 && windows.length < 1200)
            windows.push({ start, duration: motionDuration, curve });
        add(start + motionDuration * inverseEasedProgress(.995, curve));
    };
    const repeatMotion = (first: number, span: number, motionDuration: number, curve = motionCurve) => {
        spacing = Math.max(.001, span);
        for (let start = first; start < timelineDuration - .001 && windows.length < 1200; start += spacing)
            addMotion(start, motionDuration, curve);
    };
    if (collection === 'flicker') {
        const count = Math.min(30, visibleCount);
        const slotDuration = duration / count;
        const delay = Math.min(slotDuration * .95, Math.max(0, settings.delaySeconds));
        const activeRatio = (slotDuration - delay) / slotDuration;
        spacing = slotDuration;
        if (settings.flickerPacing === 'eased') {
            const boundaries = Array.from({ length: count + 1 }, (_, index) => inverseEasedProgress(index / count, motionCurve));
            const cycleTotal = Math.max(1, Math.ceil(timelineDuration / duration));
            for (let cycle = 0; cycle < cycleTotal; cycle += 1) {
                for (let index = 0; index < count; index += 1) {
                    const start = (boundaries[index] ?? 0) * duration;
                    const end = (boundaries[index + 1] ?? 1) * duration;
                    if (settings.flickerEffect === 'off')
                        add(cycle * duration + start);
                    else
                        addMotion(cycle * duration + start, (end - start) * activeRatio);
                }
            }
        }
        else if (settings.flickerEffect === 'off')
            repeat(slotDuration, slotDuration);
        else
            repeatMotion(0, slotDuration, slotDuration - delay);
    }
    else if (collection === 'test') {
        const count = Math.min(30, visibleCount, Math.max(2, assetCount));
        const slotDuration = duration / count;
        const delay = Math.min(slotDuration * .95, Math.max(0, settings.delaySeconds));
        const activeDuration = Math.max(.001, slotDuration - delay);
        const gridCount = Math.max(1, Math.round(settings.flipGridColumns) * Math.round(settings.flipGridRows));
        const lastCellDelay = Math.max(0, gridCount - 1) * Math.max(0, settings.flipStagger);
        repeatMotion(0, slotDuration, lastCellDelay + activeDuration);
    }
    else if (collection === 'stories') {
        const count = Math.min(12, Math.max(3, visibleCount));
        const slotDuration = duration / count;
        const delay = Math.min(slotDuration * .95, Math.max(0, settings.delaySeconds));
        const activeDuration = slotDuration - delay;
        repeatMotion(delay, slotDuration, activeDuration);
    }
    else if (collection === 'carousel') {
        const activeDuration = duration / cycles;
        repeatMotion(Math.max(0, settings.delayFrames) / 30, activeDuration, activeDuration);
    }
    else if (collection === 'carousel-3d') {
        repeatMotion(Math.max(0, settings.delayFrames) / 30, duration, duration);
    }
    else if (collection === 'orbit') {
        const activeDuration = duration / (cycles * visibleCount);
        repeatMotion(0, activeDuration + Math.max(0, settings.delaySeconds), activeDuration);
    }
    else if (collection === 'globe' && settings.globeMotion === 'stepped') {
        const stopCount = Math.max(1, Math.min(visibleCount, Math.round(settings.globeStops)));
        const stepCount = Math.max(1, Math.round(cycles * stopCount));
        const transitionDuration = duration / stepCount;
        const delay = Math.max(0, settings.delaySeconds);
        repeatMotion(delay, transitionDuration + delay, transitionDuration);
    }
    else if (collection === 'globe') {
        repeatMotion(Math.max(0, settings.delaySeconds), duration, duration);
    }
    else if (collection === 'swipe-depth') {
        const activeDuration = duration / (visibleCount * cycles);
        repeatMotion(Math.max(0, settings.delayFrames) / 30, activeDuration, activeDuration);
    }
    else if (collection === 'scale') {
        const count = Math.max(1, Math.min(20, Math.floor(visibleCount)));
        const stagger = Math.max(.02, settings.staggerSeconds);
        const transitionDuration = Math.min(duration, Math.max(1, count - 1) * stagger);
        repeatMotion(0, stagger, transitionDuration);
    }
    else if (collection === 'grid') {
        const delay = settings.gridLayout === 'tube' && settings.gridTubeMotion === 'continuous'
            ? 0
            : Math.max(0, settings.delaySeconds);
        repeatMotion(0, duration + delay, duration);
    }
    else if (settings.transition === 'cut') {
        repeat(duration, duration);
    }
    else {
        repeatMotion(duration * .78, duration, duration * .22, easingCurves.linear);
    }
    return { times: times.sort((left, right) => left - right), windows, spacing };
};
