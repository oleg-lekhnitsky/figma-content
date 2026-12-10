import type { VideoComposerSettings } from '../types/video-composer';
import type { VideoExportAudioFactory, VideoExportAudioSession } from './video-composer-engine';
export interface VideoRecordingSession {
    canvas: HTMLCanvasElement | undefined;
    settings: VideoComposerSettings;
    duration: number;
    title: string;
    signal: AbortSignal;
    cancel: () => void;
    prepareMedia: () => Promise<unknown>;
    drawAt: (time: number) => Promise<void>;
    onFeedback: (message: string) => void;
}
const supportedMimeType = (withAudio = false) => {
    const mp4 = withAudio
        ? ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4']
        : ['video/mp4;codecs=avc1.42E01E', 'video/mp4'];
    const webm = withAudio
        ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
        : ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    const isFirefox = navigator.userAgent.includes('Firefox/');
    return [...(isFirefox ? webm : mp4), ...(isFirefox ? mp4 : webm)].find(type => MediaRecorder.isTypeSupported(type)) || '';
};
export const recordVideoSession = async (session: VideoRecordingSession, createAudioSession?: VideoExportAudioFactory): Promise<void> => {
    const target = session.canvas;
    if (!target || !('captureStream' in target)) {
        session.onFeedback('Local video export is not supported by this browser.');
        return;
    }
    session.onFeedback('Rendering video locally…');
    let progress = 0;
    let exportAudio: VideoExportAudioSession | undefined;
    let exportStream: MediaStream | undefined;
    let recorder: MediaRecorder | undefined;
    let recordingFailed = false;
    const checkCancelled = () => { if (session.signal.aborted)
        throw new DOMException('Rendering cancelled', 'AbortError'); };
    const nextFrame = () => new Promise<void>((resolve, reject) => {
        checkCancelled();
        const aborted = () => { cancelAnimationFrame(id); reject(new DOMException('Rendering cancelled', 'AbortError')); };
        const id = requestAnimationFrame(() => { session.signal.removeEventListener('abort', aborted); resolve(); });
        session.signal.addEventListener('abort', aborted, { once: true });
    });
    try {
        exportAudio = await createAudioSession?.();
        checkCancelled();
        const hasAudio = Boolean(exportAudio?.stream.getAudioTracks().length);
        const mimeType = supportedMimeType(hasAudio);
        if (!mimeType)
            throw new Error('No supported recording format');
        const exportFormat = mimeType.includes('mp4') ? 'MP4' : 'WebM';
        session.onFeedback(`Rendering ${exportFormat}${hasAudio ? ' with audio' : ''} locally…`);
        await session.prepareMedia();
        await session.drawAt(0);
        checkCancelled();
        const useMotionBlur = session.settings.exportMotionBlur;
        const exportCanvas = useMotionBlur ? document.createElement('canvas') : target;
        if (useMotionBlur) {
            exportCanvas.width = target.width;
            exportCanvas.height = target.height;
        }
        const exportContext = useMotionBlur ? exportCanvas.getContext('2d') : null;
        if (useMotionBlur && !exportContext)
            throw new Error('Motion blur canvas unavailable');
        if (exportContext) {
            exportContext.clearRect(0, 0, exportCanvas.width, exportCanvas.height);
            exportContext.drawImage(target, 0, 0);
        }
        await nextFrame();
        let stream = exportCanvas.captureStream(useMotionBlur ? 0 : session.settings.fps);
        exportStream = stream;
        let captureTrack = stream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack | undefined;
        if (useMotionBlur && typeof captureTrack?.requestFrame !== 'function') {
            stream.getTracks().forEach(track => track.stop());
            stream = exportCanvas.captureStream(session.settings.fps);
            exportStream = stream;
            captureTrack = undefined;
        }
        exportAudio?.stream.getAudioTracks().forEach(track => stream.addTrack(track));
        const chunks: BlobPart[] = [];
        recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 8000000, ...(hasAudio ? { audioBitsPerSecond: 192000 } : {}) });
        recorder.ondataavailable = e => { if (e.data.size)
            chunks.push(e.data); };
        const done = new Promise<void>((resolve, reject) => { recorder!.onstop = () => resolve(); recorder!.onerror = () => { recordingFailed = true; reject(new Error('Recording failed')); session.cancel(); }; });
        void done.catch(() => { });
        recorder.start(250);
        exportAudio?.start();
        const started = performance.now(), sampleCount = useMotionBlur ? (window.matchMedia('(pointer: coarse)').matches ? 3 : 5) : 1;
        while (true) {
            await nextFrame();
            checkCancelled();
            progress = Math.min(session.duration, (performance.now() - started) / 1000);
            exportAudio?.advance(progress);
            if (exportContext) {
                exportContext.clearRect(0, 0, exportCanvas.width, exportCanvas.height);
                const shutter = 1 / Math.max(1, session.settings.fps);
                for (let sample = 0; sample < sampleCount; sample++) {
                    const offset = sampleCount === 1 ? 0 : (sample / (sampleCount - 1) - .5) * shutter;
                    const rawTime = progress + offset;
                    const sampleTime = session.settings.loop
                        ? ((rawTime % session.duration) + session.duration) % session.duration
                        : Math.max(0, Math.min(session.duration - .001, rawTime));
                    await session.drawAt(sampleTime);
                    exportContext.globalCompositeOperation = sample === 0 ? 'copy' : 'source-over';
                    exportContext.globalAlpha = sample === 0 ? 1 : 1 / (sample + 1);
                    exportContext.drawImage(target, 0, 0);
                }
                exportContext.globalAlpha = 1;
                exportContext.globalCompositeOperation = 'source-over';
                captureTrack?.requestFrame();
            }
            else
                await session.drawAt(Math.min(progress, session.duration - .001));
            if (progress >= session.duration)
                break;
        }
        exportAudio?.advance(session.duration);
        if (exportAudio?.tailDurationMs)
            await new Promise(resolve => setTimeout(resolve, exportAudio?.tailDurationMs));
        checkCancelled();
        recorder.stop();
        await done;
        checkCancelled();
        const blob = new Blob(chunks, { type: mimeType }), url = URL.createObjectURL(blob), link = document.createElement('a');
        link.href = url;
        link.download = `${session.title.trim().replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'board'}.${exportFormat.toLowerCase()}`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        session.onFeedback(`${exportFormat} exported.`);
    }
    catch (error) {
        session.onFeedback(!recordingFailed && error instanceof DOMException && error.name === 'AbortError' ? 'Video export cancelled.' : 'Video export failed. Try another browser or a smaller board.');
    }
    finally {
        if (recorder && recorder.state !== 'inactive')
            recorder.stop();
        exportStream?.getTracks().forEach(track => track.stop());
        await exportAudio?.dispose();
    }
};
