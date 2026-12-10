import type { VideoComposerSettings, VideoTemplate } from '../types/video-composer';
import type { GeneratedSound, GeneratedSoundLayer, RecipeSound, SoundRecipe } from '../types/video-sound';
import type { VideoMainSoundKind as MainSoundKind, VideoKickKind } from './video-accent-events';
import { generatedSoundLayers } from './video-sound-parameters';
export interface VideoSoundState {
    settings: VideoComposerSettings;
    template: VideoTemplate;
    stepDuration: number;
    volume: number;
}
export const createVideoSoundEngine = (state: () => VideoSoundState) => {
    const clamp = (value: number, minimum: number, maximum: number) => Math.min(maximum, Math.max(minimum, value));
    const toneFor = (step: number, selectedSound: GeneratedSoundLayer, kind: MainSoundKind, outputVolume = state().volume) => {
        const collection = state().template.collection;
        const baseFrequency = {
            flicker: 270,
            stories: 190,
            grid: 125,
            orbit: 150,
            globe: 135,
            scale: 220,
            'carousel-3d': 165,
            'swipe-depth': 175,
            carousel: 205,
            test: 240,
        }[collection ?? 'carousel'] ?? 205;
        const intervals = [0, 3, 7, 10];
        const pitchScale = kind === 'transition' ? .84 : 1;
        const gainScale = kind === 'transition' ? .32 : 1;
        const durationScale = kind === 'transition' ? .55 : 1;
        const frequency = baseFrequency * selectedSound.frequency * pitchScale * 2 ** ((intervals[step % intervals.length] ?? 0) / 12);
        const rising = ['up', 'right'].includes(state().settings.direction) !== state().settings.reverse;
        const motion = Math.max(Math.abs(state().settings.driftAmount) / 200, Math.abs(state().settings.scaleAmount) / 100, Math.abs(state().settings.tilt) / 100, Math.abs(state().settings.distance) / 1000);
        return {
            startFrequency: rising ? frequency / selectedSound.sweep : frequency * selectedSound.sweep,
            endFrequency: rising ? frequency * selectedSound.sweep : frequency / selectedSound.sweep,
            duration: clamp(state().stepDuration * .18 * selectedSound.duration * durationScale, .025, .24),
            gain: outputVolume / 100 * (.18 + clamp(motion, 0, 1) * .1) * selectedSound.gain * gainScale,
            wave: selectedSound.wave,
            filter: selectedSound.filter,
            resonance: selectedSound.resonance,
            pan: state().settings.direction === 'left' ? -.35 : state().settings.direction === 'right' ? .35 : 0,
        } as const;
    };
    const playRecipe = (audio: AudioContext, recipe: SoundRecipe, kind: MainSoundKind, destination: AudioNode = audio.destination, when = audio.currentTime, outputVolume = state().volume) => {
        const now = when;
        const pan = state().settings.direction === 'left' ? -.35 : state().settings.direction === 'right' ? .35 : 0;
        const layers = 'layers' in recipe ? recipe.layers : [recipe];
        const gainScale = kind === 'transition' ? .32 : 1;
        const pitchScale = kind === 'transition' ? .84 : 1;
        for (const layer of layers) {
            const envelope = audio.createGain();
            const panner = audio.createStereoPanner();
            const start = now + (layer.delay ?? 0);
            const attackEnd = start + layer.envelope.attack;
            const decayEnd = attackEnd + layer.envelope.decay;
            const releaseEnd = decayEnd + layer.envelope.release;
            const peakGain = layer.gain * outputVolume / 100 * gainScale;
            const sustainGain = peakGain * layer.envelope.sustain;
            let source: AudioScheduledSourceNode;
            if (layer.source.type === 'noise') {
                const noise = audio.createBufferSource();
                const sampleCount = Math.max(1, Math.ceil(audio.sampleRate * (releaseEnd - start + .01)));
                const buffer = audio.createBuffer(1, sampleCount, audio.sampleRate);
                const samples = buffer.getChannelData(0);
                for (let index = 0; index < samples.length; index += 1)
                    samples[index] = Math.random() * 2 - 1;
                noise.buffer = buffer;
                source = noise;
            }
            else {
                const oscillator = audio.createOscillator();
                const frequency = layer.source.frequency;
                oscillator.type = layer.source.type;
                if (typeof frequency === 'number') {
                    oscillator.frequency.setValueAtTime(frequency * pitchScale, start);
                }
                else {
                    oscillator.frequency.setValueAtTime(frequency.start * pitchScale, start);
                    oscillator.frequency.exponentialRampToValueAtTime(frequency.end * pitchScale, releaseEnd);
                }
                source = oscillator;
            }
            panner.pan.value = pan;
            envelope.gain.setValueAtTime(0, start);
            if (layer.envelope.attack > 0)
                envelope.gain.linearRampToValueAtTime(peakGain, attackEnd);
            else
                envelope.gain.setValueAtTime(peakGain, start);
            if (layer.envelope.decay > 0)
                envelope.gain.linearRampToValueAtTime(sustainGain, decayEnd);
            else
                envelope.gain.setValueAtTime(sustainGain, decayEnd);
            envelope.gain.linearRampToValueAtTime(0, releaseEnd);
            if (layer.filter) {
                const filter = audio.createBiquadFilter();
                filter.type = layer.filter.type;
                filter.frequency.setValueAtTime(layer.filter.frequency * pitchScale, start);
                filter.Q.setValueAtTime(layer.filter.Q, start);
                source.connect(filter).connect(envelope);
            }
            else {
                source.connect(envelope);
            }
            envelope.connect(panner).connect(destination);
            source.start(start);
            source.stop(releaseEnd + .01);
        }
    };
    const playKick = (audio: AudioContext, kind: VideoKickKind, destination: AudioNode = audio.destination, when = audio.currentTime, outputVolume = state().volume) => {
        const now = when;
        const duration = kind === 'start' ? .18 : kind === 'rhythm' ? .2 : .22;
        const oscillator = audio.createOscillator();
        const filter = audio.createBiquadFilter();
        const envelope = audio.createGain();
        const panner = audio.createStereoPanner();
        const peakGain = outputVolume / 100 * (kind === 'start' ? .52 : kind === 'rhythm' ? .62 : .68);
        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(kind === 'start' ? 96 : kind === 'rhythm' ? 104 : 110, now);
        oscillator.frequency.exponentialRampToValueAtTime(48, now + duration);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(240, now);
        filter.Q.setValueAtTime(.7, now);
        envelope.gain.setValueAtTime(Math.max(.0001, peakGain), now);
        envelope.gain.exponentialRampToValueAtTime(.0001, now + duration);
        panner.pan.value = state().settings.direction === 'left' ? -.12 : state().settings.direction === 'right' ? .12 : 0;
        oscillator.connect(filter).connect(envelope).connect(panner).connect(destination);
        oscillator.start(now);
        oscillator.stop(now + duration + .01);
    };
    const scheduleGeneratedTone = (audio: AudioContext, step: number, selectedSound: GeneratedSoundLayer, kind: MainSoundKind, destination: AudioNode = audio.destination, when = audio.currentTime, outputVolume = state().volume) => {
        const tone = toneFor(step, selectedSound, kind, outputVolume);
        const oscillator = audio.createOscillator();
        const filter = audio.createBiquadFilter();
        const envelope = audio.createGain();
        const panner = audio.createStereoPanner();
        oscillator.type = tone.wave;
        oscillator.frequency.setValueAtTime(Math.max(20, tone.startFrequency), when);
        oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, tone.endFrequency), when + tone.duration);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(tone.filter + Math.min(2200, Math.abs(state().settings.fade) * 22), when);
        filter.Q.value = tone.resonance;
        envelope.gain.setValueAtTime(.0001, when);
        envelope.gain.exponentialRampToValueAtTime(Math.max(.0001, tone.gain), when + .008);
        envelope.gain.exponentialRampToValueAtTime(.0001, when + tone.duration);
        panner.pan.value = tone.pan;
        oscillator.connect(filter).connect(envelope).connect(panner).connect(destination);
        oscillator.start(when);
        oscillator.stop(when + tone.duration + .01);
    };
    const scheduleMainTone = (audio: AudioContext, selectedSound: RecipeSound | GeneratedSound, step: number, kind: MainSoundKind, destination: AudioNode = audio.destination, when = audio.currentTime, outputVolume = state().volume) => {
        if (selectedSound.kind === 'recipe') {
            playRecipe(audio, selectedSound.recipe, kind, destination, when, outputVolume);
        }
        else {
            for (const layer of generatedSoundLayers(selectedSound)) {
                scheduleGeneratedTone(audio, step, layer, kind, destination, when, outputVolume);
            }
        }
    };
    return { playKick, scheduleMainTone };
};
