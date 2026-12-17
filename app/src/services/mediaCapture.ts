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

type SpeechResult = ArrayLike<{ transcript: string }> & { isFinal?: boolean };

type SpeechResultEvent = {
  resultIndex?: number;
  results: ArrayLike<SpeechResult>;
};

type SpeechCtor = new () => {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: ((err: unknown) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

function joinSpeech(left: string, right: string): string {
  return `${left} ${right}`.replace(/\s+/g, ' ').trim();
}

export function appendRecognitionResults(
  committed: string,
  event: SpeechResultEvent
): { committed: string; interim: string } {
  const start = event.resultIndex ?? 0;
  let next = committed;
  let interim = '';
  for (let i = start; i < event.results.length; i++) {
    const result = event.results[i];
    const transcript = (result?.[0]?.transcript ?? '').trim();
    if (!transcript) continue;
    if (result.isFinal) next = joinSpeech(next, transcript);
    else interim = joinSpeech(interim, transcript);
  }
  return { committed: next, interim };
}

export function mergeLiveTranscript(committed: string, incoming: string): string {
  const prev = committed.replace(/\s+/g, ' ').trim();
  const next = incoming.replace(/\s+/g, ' ').trim();
  if (!next) return prev;
  if (!prev) return next;
  if (prev.endsWith(next) || prev.includes(next)) return prev;
  if (next.startsWith(prev)) return next;

  const prevWords = prev.split(' ');
  const nextWords = next.split(' ');
  const max = Math.min(12, prevWords.length, nextWords.length);
  for (let n = max; n >= 2; n--) {
    if (prevWords.slice(-n).join(' ').toLowerCase() === nextWords.slice(0, n).join(' ').toLowerCase()) {
      return joinSpeech(prev, nextWords.slice(n).join(' '));
    }
  }
  return joinSpeech(prev, next);
}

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
  let committed = '';
  let interim = '';
  let restartTimer = 0;
  let generation = 0;
  let failures = 0;
  let lastEvent = Date.now();
  let active: InstanceType<SpeechCtor> | null = null;

  const publish = () => opts.onResult(joinSpeech(committed, interim));

  const arm = (delay: number) => {
    if (stopped) return;
    window.clearTimeout(restartTimer);
    restartTimer = window.setTimeout(() => {
      restartTimer = 0;
      listen();
    }, delay);
  };

  const listen = () => {
    if (stopped) return;
    const session = ++generation;
    const recognition = new Ctor();
    active = recognition;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = opts.lang === 'de' ? 'de-DE' : 'en-US';

    recognition.onresult = event => {
      if (session !== generation) return;
      const next = appendRecognitionResults(committed, event);
      committed = next.committed;
      interim = next.interim;
      failures = 0;
      lastEvent = Date.now();
      publish();
    };
    recognition.onerror = err => {
      if (session !== generation) return;
      const code = (err as { error?: string })?.error;
      lastEvent = Date.now();
      if (code === 'no-speech' || code === 'aborted') return;
      opts.onError?.(err);
    };
    recognition.onend = () => {
      if (session !== generation || stopped) return;
      if (interim) {
        committed = joinSpeech(committed, interim);
        interim = '';
        publish();
      }
      active = null;
      failures += 1;
      lastEvent = Date.now();
      // Chrome drops the session once MediaRecorder holds the mic.
      // A new instance is required; restarting the same object stays silent.
      arm(failures > 4 ? 1200 : 200);
    };

    try {
      recognition.start();
      lastEvent = Date.now();
    } catch (err) {
      if (session !== generation) return;
      try {
        recognition.abort();
      } catch {
        /* not started */
      }
      if (active === recognition) active = null;
      opts.onError?.(err);
      failures += 1;
      arm(failures > 4 ? 1200 : 400);
    }
  };

  const watchdog = window.setInterval(() => {
    if (stopped) return;
    if (!active && !restartTimer) {
      arm(0);
      return;
    }
    if (Date.now() - lastEvent < 45000) return;
    lastEvent = Date.now();
    const current = active;
    generation += 1;
    active = null;
    try {
      current?.abort();
    } catch {
      /* already ended */
    }
    arm(50);
  }, 2000);

  listen();

  const halt = () => {
    stopped = true;
    generation += 1;
    window.clearTimeout(restartTimer);
    window.clearInterval(watchdog);
    try {
      active?.abort();
    } catch {
      try {
        active?.stop();
      } catch {
        /* ignore */
      }
    }
    active = null;
  };

  return { stop: halt, abort: halt };
}

export function micAccessErrorMessage(err: unknown, lang: 'de' | 'en'): string {
  const name =
    err && typeof err === 'object' && 'name' in err ? String((err as { name?: unknown }).name) : '';
  const message = err instanceof Error ? err.message : '';
  const denied =
    name === 'NotAllowedError' ||
    name === 'SecurityError' ||
    /notallowed|permission|denied|nicht erlaubt/i.test(`${name} ${message}`);
  if (denied) {
    return lang === 'en'
      ? 'Microphone access denied. Click the lock icon in the address bar and allow the microphone, then press Start again.'
      : 'Mikrofonzugriff verweigert. Klicke auf das Schloss in der Adresszeile, erlaube das Mikrofon und drücke danach erneut auf Start.';
  }
  if (name === 'NotFoundError' || /notfound|keine mikrofon/i.test(`${name} ${message}`)) {
    return lang === 'en' ? 'No microphone found.' : 'Kein Mikrofon gefunden.';
  }
  if (name === 'NotReadableError') {
    return lang === 'en'
      ? 'The microphone is already in use by another app.'
      : 'Das Mikrofon wird bereits von einer anderen App verwendet.';
  }
  return (
    message ||
    (lang === 'en' ? 'Microphone access failed.' : 'Mikrofon-Zugriff fehlgeschlagen.')
  );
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

export function captureStreamWindow(stream: MediaStream, durationMs: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const cloned = new MediaStream(stream.getAudioTracks().map(track => track.clone()));
    const mimeType = pickRecorderMime();
    let recorder: MediaRecorder;
    try {
      recorder = mimeType ? new MediaRecorder(cloned, { mimeType }) : new MediaRecorder(cloned);
    } catch (err) {
      cloned.getTracks().forEach(track => track.stop());
      reject(err);
      return;
    }

    const parts: Blob[] = [];
    let settled = false;
    let timer = 0;
    const release = () => cloned.getTracks().forEach(track => track.stop());
    const succeed = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      release();
      resolve(new Blob(parts, { type: recorder.mimeType || mimeType || 'audio/webm' }));
    };
    const fail = (err: unknown) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      release();
      reject(err);
    };
    timer = window.setTimeout(() => {
      if (recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          succeed();
        }
      }
    }, durationMs);

    recorder.ondataavailable = event => {
      if (event.data && event.data.size > 0) parts.push(event.data);
    };
    recorder.onerror = () => {
      fail(new Error('Live-Transkript konnte diesen Abschnitt nicht aufzeichnen.'));
    };
    recorder.onstop = () => succeed();

    try {
      recorder.start();
    } catch (err) {
      fail(err);
    }
  });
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
