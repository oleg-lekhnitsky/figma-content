import type { VideoExportAudioSession } from './video-composer-engine';
import type { SoundPreset } from '../types/video-sound';
import type { VideoSoundEvent } from './video-accent-events';
import { createVideoSoundEngine, type VideoSoundState } from './video-sound-engine';
import { resumeVideoAudioContext } from './video-audio-playback';
export interface VideoAudioSnapshot extends VideoSoundState {
    sound: SoundPreset;
    events: VideoSoundEvent[];
}
export const createVideoAudioExportSession = async (snapshot: VideoAudioSnapshot): Promise<VideoExportAudioSession> => {
    const audio = new AudioContext();
    const destination = audio.createMediaStreamDestination();
    try {
        await resumeVideoAudioContext(audio);
    }
    catch (error) {
        await audio.close();
        throw error;
    }
    const selectedSound = snapshot.sound;
    const outputVolume = snapshot.volume;
    const events = snapshot.events;
    const { playKick, scheduleMainTone } = createVideoSoundEngine(() => snapshot);
    let started = false;
    let startTime = 0;
    let nextEvent = 0;
    const scheduleThrough = (progress: number) => {
        if (!started)
            return;
        while (nextEvent < events.length && (events[nextEvent]?.time ?? Number.POSITIVE_INFINITY) <= progress) {
            const event = events[nextEvent];
            nextEvent += 1;
            if (!event)
                continue;
            const when = Math.max(audio.currentTime + .002, startTime + event.time);
            if (event.kind === 'kick')
                playKick(audio, event.kickKind, destination, when, outputVolume);
            else
                scheduleMainTone(audio, selectedSound, event.step, event.kind, destination, when, outputVolume);
        }
    };
    return {
        stream: destination.stream,
        tailDurationMs: 240,
        start: () => {
            if (started)
                return;
            started = true;
            startTime = audio.currentTime + .015;
            scheduleThrough(.25);
        },
        advance: progress => scheduleThrough(progress + .25),
        dispose: async () => {
            destination.stream.getTracks().forEach(track => track.stop());
            if (audio.state !== 'closed')
                await audio.close();
        },
    };
};
