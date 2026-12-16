export const AUDIO_CONSTRAINTS: MediaTrackConstraints = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true
};

export function pickRecorderMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) return 'audio/webm;codecs=opus';
  if (MediaRecorder.isTypeSupported('audio/mp4')) return 'audio/mp4';
  return '';
}

export function stopRecorder(recorder: MediaRecorder | null): Promise<void> {
  if (!recorder || recorder.state === 'inactive') return Promise.resolve();
  return new Promise(resolve => {
    recorder.addEventListener('stop', () => resolve(), { once: true });
    try {
      recorder.stop();
    } catch {
      resolve();
    }
  });
}

export function stopTracks(stream: MediaStream | null): void {
  stream?.getTracks().forEach(track => track.stop());
}

type SpeechCtor = new () => {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((err: unknown) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

function getSpeechCtor(): SpeechCtor | undefined {
  const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
  return w.SpeechRecognition || w.webkitSpeechRecognition;
}

export interface SpeechHandle {
  stop: () => void;
  abort: () => void;
}

export function startSpeechRecognition(opts: {
  lang: 'de' | 'en';
  onResult: (text: string) => void;
  onError?: (err: unknown) => void;
}): SpeechHandle | null {
  const Ctor = getSpeechCtor();
  if (!Ctor) return null;

  let stopped = false;
  const recognition = new Ctor();
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.lang = opts.lang === 'de' ? 'de-DE' : 'en-US';
  recognition.onresult = event => {
    let fullText = '';
    for (let i = 0; i < event.results.length; i++) {
      fullText += event.results[i][0].transcript + ' ';
    }
    opts.onResult(fullText.trim());
  };
  recognition.onerror = err => opts.onError?.(err);
  recognition.onend = () => {
    if (stopped) return;
    try {
      recognition.start();
    } catch {
      /* already started */
    }
  };
  try {
    recognition.start();
  } catch (err) {
    opts.onError?.(err);
    return null;
  }

  const halt = () => {
    stopped = true;
    try {
      recognition.stop();
    } catch {
      try {
        recognition.abort();
      } catch {
        /* ignore */
      }
    }
  };

  return { stop: halt, abort: halt };
}

export async function openMicStream(onEnded?: () => void): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Dein Browser unterstützt keine Audioaufnahme (getUserMedia fehlt).');
  }
  const stream = await navigator.mediaDevices.getUserMedia({ audio: AUDIO_CONSTRAINTS });
  stream.getAudioTracks().forEach(track => {
    track.onended = () => onEnded?.();
  });
  return stream;
}

export function createRecorder(
  stream: MediaStream,
  onData: (chunk: Blob) => void
): { recorder: MediaRecorder; mimeType: string } {
  const mimeType = pickRecorderMime();
  const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
  recorder.ondataavailable = event => {
    if (event.data && event.data.size > 0) onData(event.data);
  };
  recorder.start(1000);
  return { recorder, mimeType: mimeType || 'audio/webm' };
}

export function pauseRecorder(recorder: MediaRecorder | null): void {
  if (recorder?.state === 'recording') recorder.pause();
}

export function resumeRecorder(recorder: MediaRecorder | null): void {
  if (recorder?.state === 'paused') recorder.resume();
}

export function stopRecorderWithBlob(
  recorder: MediaRecorder | null,
  chunks: Blob[],
  mimeType: string
): Promise<Blob | null> {
  const fromChunks = () => (chunks.length ? new Blob(chunks, { type: mimeType }) : null);
  if (!recorder || recorder.state === 'inactive') return Promise.resolve(fromChunks());
  return new Promise(resolve => {
    recorder.addEventListener(
      'stop',
      () => {
        resolve(fromChunks());
      },
      { once: true }
    );
    try {
      recorder.stop();
    } catch {
      resolve(fromChunks());
    }
  });
}
