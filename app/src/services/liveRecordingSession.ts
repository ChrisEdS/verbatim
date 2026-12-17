import { deleteAudioBlob, loadRecord, saveRecord } from './dictationAudio';
import { fileToInlinePart, transcribeLiveChunk } from './gemini';
import {
  captureStreamWindow,
  createRecorder,
  mergeLiveTranscript,
  openMicStream,
  pauseRecorder,
  resumeRecorder,
  startSpeechRecognition,
  stopRecorderWithBlob,
  stopTracks,
  type SpeechHandle
} from './mediaCapture';

export const LIVE_DRAFT_KEY = 'call_summarizer_live_draft';

export type LiveStatus = 'idle' | 'recording' | 'paused' | 'ready';

export type LiveSnapshot = {
  status: LiveStatus;
  elapsedSec: number;
  transcript: string;
  title: string;
  privateNotes: string;
  mimeType: string;
  objectUrl: string | null;
  blob: Blob | null;
  restored: boolean;
  speechError: string | null;
};

type LiveDraftRecord = {
  blob: Blob;
  mimeType: string;
  elapsedSec: number;
  transcript: string;
  title: string;
  privateNotes: string;
  savedAt: number;
};

type Internal = {
  status: LiveStatus;
  stream: MediaStream | null;
  recorder: MediaRecorder | null;
  recognition: SpeechHandle | null;
  chunks: Blob[];
  mimeType: string;
  tickStartedAt: number;
  elapsedSec: number;
  transcript: string;
  title: string;
  privateNotes: string;
  objectUrl: string | null;
  blob: Blob | null;
  restored: boolean;
  speechError: string | null;
  persistTimer: ReturnType<typeof setTimeout> | null;
  clockTimer: ReturnType<typeof setInterval> | null;
};

const listeners = new Set<() => void>();

function idleState(): Internal {
  return {
    status: 'idle',
    stream: null,
    recorder: null,
    recognition: null,
    chunks: [],
    mimeType: 'audio/webm',
    tickStartedAt: 0,
    elapsedSec: 0,
    transcript: '',
    title: '',
    privateNotes: '',
    objectUrl: null,
    blob: null,
    restored: false,
    speechError: null,
    persistTimer: null,
    clockTimer: null
  };
}

const state: Internal = idleState();
let deviceLostHandler: (() => void) | null = null;
let recognitionGeneration = 0;
let transcribeGeneration = 0;
let lastSpeechAt = 0;
let transcriptSource: 'speech' | 'gemini' | null = null;
let transcribeOpts: { lang: 'de' | 'en'; apiKey: string; model?: string } | null = null;
let persistChain: Promise<void> = Promise.resolve();

const LIVE_WINDOW_MS = 4000;

function stopLiveTranscribe(): void {
  transcribeGeneration += 1;
}

function startLiveTranscribe(): void {
  if (!transcribeOpts || !state.stream) return;
  const session = ++transcribeGeneration;
  const pending: Blob[] = [];
  void captureLiveWindows(session, pending);
  void drainLiveWindows(session, pending);
}

async function captureLiveWindows(session: number, pending: Blob[]): Promise<void> {
  while (session === transcribeGeneration && state.status === 'recording' && state.stream) {
    try {
      const blob = await captureStreamWindow(state.stream, LIVE_WINDOW_MS);
      if (session !== transcribeGeneration) return;
      if (blob.size > 0) {
        if (pending.length >= 4) pending.shift();
        pending.push(blob);
      }
    } catch (err) {
      console.warn('Live transcript window failed:', err);
      await new Promise(resolve => setTimeout(resolve, 500));
    }
  }
}

async function drainLiveWindows(session: number, pending: Blob[]): Promise<void> {
  const opts = transcribeOpts;
  if (!opts) return;

  while (session === transcribeGeneration) {
    const blob = pending.shift();
    if (!blob) {
      if (state.status !== 'recording' && session === transcribeGeneration) return;
      await new Promise(resolve => setTimeout(resolve, 200));
      continue;
    }
    if (transcriptSource === 'speech' && Date.now() - lastSpeechAt < 8000) continue;

    try {
      const audio = await fileToInlinePart(blob, blob.type);
      if (session !== transcribeGeneration) return;
      const text = await transcribeLiveChunk({
        apiKey: opts.apiKey,
        model: opts.model,
        language: opts.lang,
        audio,
        previousText: state.transcript
      });
      if (session !== transcribeGeneration || !text) continue;
      if (transcriptSource === 'speech' && Date.now() - lastSpeechAt < 4000) continue;
      transcriptSource = 'gemini';
      const merged = mergeLiveTranscript(state.transcript, text);
      if (merged !== state.transcript) {
        state.transcript = merged;
        state.speechError = null;
        emit();
      }
    } catch (err) {
      if (session !== transcribeGeneration) return;
      if (!state.transcript) {
        state.speechError =
          opts.lang === 'de'
            ? 'Live-Transkript wartet auf Gemini. Die Aufnahme läuft weiter.'
            : 'Live transcript is waiting on Gemini. Recording continues.';
        emit();
      }
      console.warn('Live transcript Gemini error:', err);
      await new Promise(resolve => setTimeout(resolve, 8000));
    }
  }
}

function emit(): void {
  listeners.forEach(listener => listener());
}

export function subscribeLiveRecording(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getLiveSnapshot(): LiveSnapshot {
  return {
    status: state.status,
    elapsedSec: state.elapsedSec,
    transcript: state.transcript,
    title: state.title,
    privateNotes: state.privateNotes,
    mimeType: state.mimeType,
    objectUrl: state.objectUrl,
    blob: state.blob,
    restored: state.restored,
    speechError: state.speechError
  };
}

export function liveHasUnsavedDraft(snap: LiveSnapshot = getLiveSnapshot()): boolean {
  return snap.status === 'recording' || snap.status === 'paused' || snap.status === 'ready';
}

function speechErrorCode(err: unknown): string {
  if (typeof err === 'string') return err;
  if (err && typeof err === 'object') {
    const record = err as { error?: string; name?: string };
    return record.error || record.name || '';
  }
  return '';
}

function speechErrorMessage(err: unknown, lang: 'de' | 'en'): string | null {
  const code = speechErrorCode(err);
  if (code === 'not-allowed' || code === 'service-not-allowed' || code === 'NotAllowedError') {
    return lang === 'de'
      ? 'Chrome blockiert die Spracherkennung. Erlaube das Mikrofon für diese Seite und starte die Aufnahme erneut.'
      : 'Chrome blocked speech recognition. Allow the microphone for this site and start again.';
  }
  if (code === 'network') {
    return lang === 'de'
      ? 'Chrome erreicht den Spracherkennungsdienst nicht. Prüfe die Verbindung.'
      : 'Chrome cannot reach the speech service. Check the connection.';
  }
  if (code === 'audio-capture') {
    return lang === 'de'
      ? 'Chrome kann das Mikrofon für das Live-Transkript nicht öffnen.'
      : 'Chrome cannot open the microphone for live transcript.';
  }
  return null;
}

export function setLiveDeviceLostHandler(handler: (() => void) | null): void {
  deviceLostHandler = handler;
}

export function assembleRecordingBlob(chunks: Blob[], mimeType: string): Blob | null {
  if (!chunks.length) return null;
  return new Blob(chunks, { type: mimeType || 'audio/webm' });
}

function stopClock(): void {
  if (!state.clockTimer) return;
  clearInterval(state.clockTimer);
  state.clockTimer = null;
}

function startClock(): void {
  stopClock();
  state.tickStartedAt = Date.now() - state.elapsedSec * 1000;
  state.clockTimer = setInterval(() => {
    if (state.status !== 'recording') return;
    state.elapsedSec = Math.max(0, Math.round((Date.now() - state.tickStartedAt) / 1000));
    emit();
  }, 1000);
}

function flushRecorder(): void {
  try {
    if (state.recorder && state.recorder.state !== 'inactive') {
      state.recorder.requestData();
    }
  } catch {
    /* ignore */
  }
}

export function setLiveFormMeta(patch: Partial<{ title: string; privateNotes: string; transcript: string }>): void {
  if (patch.title !== undefined) state.title = patch.title;
  if (patch.privateNotes !== undefined) state.privateNotes = patch.privateNotes;
  if (patch.transcript !== undefined) state.transcript = patch.transcript;
  if (state.status !== 'idle') schedulePersist();
  emit();
}

function schedulePersist(): void {
  if (state.persistTimer) return;
  state.persistTimer = setTimeout(() => {
    state.persistTimer = null;
    void persistLiveDraftNow();
  }, 800);
}

export async function persistLiveDraftNow(): Promise<void> {
  persistChain = persistChain.then(async () => {
    const blob = state.blob ?? assembleRecordingBlob(state.chunks, state.mimeType);
    if (!blob || blob.size === 0) return;
    const record: LiveDraftRecord = {
      blob,
      mimeType: state.mimeType || blob.type || 'audio/webm',
      elapsedSec: state.elapsedSec,
      transcript: state.transcript,
      title: state.title,
      privateNotes: state.privateNotes,
      savedAt: Date.now()
    };
    await saveRecord(LIVE_DRAFT_KEY, record);
  }).catch(err => {
    console.warn('Live recording draft persist failed:', err);
  });
  await persistChain;
}

function discardReadyMedia(): void {
  if (state.objectUrl) {
    URL.revokeObjectURL(state.objectUrl);
  }
  state.objectUrl = null;
  state.blob = null;
}

export async function startLiveSession(opts: {
  lang: 'de' | 'en';
  apiKey?: string;
  model?: string;
}): Promise<void> {
  if (state.status === 'recording' || state.status === 'paused') return;

  const generation = ++recognitionGeneration;
  const previousTranscript = state.transcript;
  stopLiveTranscribe();
  state.recognition?.abort();
  state.transcript = '';
  state.speechError = null;
  lastSpeechAt = 0;
  transcriptSource = null;
  transcribeOpts = { lang: opts.lang, apiKey: opts.apiKey || '', model: opts.model };
  // Chrome only allows speech recognition to start in the click itself.
  // Awaiting the microphone first drops that gesture and the transcript stays empty.
  state.recognition = startSpeechRecognition({
    lang: opts.lang,
    onResult: text => {
      if (generation !== recognitionGeneration || !text.trim()) return;
      if (transcriptSource === 'gemini') return;
      transcriptSource = 'speech';
      lastSpeechAt = Date.now();
      state.transcript = text;
      state.speechError = null;
      emit();
    },
    onError: err => {
      if (generation !== recognitionGeneration) return;
      const message = speechErrorMessage(err, opts.lang);
      if (message && !state.transcript) state.speechError = message;
      console.warn('SpeechRecognition error:', err);
      emit();
    }
  });

  let stream: MediaStream;
  try {
    stream = await openMicStream(() => {
      if (state.status !== 'recording' && state.status !== 'paused') return;
      void stopLiveSession().then(() => deviceLostHandler?.());
    });
  } catch (err) {
    recognitionGeneration += 1;
    stopLiveTranscribe();
    state.recognition?.abort();
    state.recognition = null;
    state.transcript = previousTranscript;
    state.speechError = null;
    transcribeOpts = null;
    throw err;
  }

  discardReadyMedia();
  state.chunks = [];
  state.elapsedSec = 0;
  state.restored = false;
  state.stream = stream;

  const { recorder, mimeType } = createRecorder(stream, chunk => {
    state.chunks.push(chunk);
    schedulePersist();
  });
  state.recorder = recorder;
  state.mimeType = mimeType;
  state.status = 'recording';
  startLiveTranscribe();
  startClock();
  emit();
}

export async function stopLiveSession(): Promise<Blob | null> {
  if (state.status !== 'recording' && state.status !== 'paused') {
    return state.blob;
  }

  stopClock();
  stopLiveTranscribe();
  if (state.status === 'recording') {
    state.elapsedSec = Math.max(0, Math.round((Date.now() - state.tickStartedAt) / 1000));
  }
  state.recognition?.stop();
  state.recognition = null;
  flushRecorder();

  const blob = await stopRecorderWithBlob(state.recorder, state.chunks, state.mimeType);
  stopTracks(state.stream);
  state.stream = null;
  state.recorder = null;

  if (!blob || blob.size === 0) {
    state.status = state.objectUrl ? 'ready' : 'idle';
    emit();
    return state.blob;
  }

  state.chunks = [blob];
  state.blob = blob;
  if (state.objectUrl) URL.revokeObjectURL(state.objectUrl);
  state.objectUrl = URL.createObjectURL(blob);
  state.status = 'ready';
  await persistLiveDraftNow();
  emit();
  return blob;
}

export function toggleLivePause(): void {
  if (state.status === 'recording') {
    pauseRecorder(state.recorder);
    stopLiveTranscribe();
    stopClock();
    state.elapsedSec = Math.max(0, Math.round((Date.now() - state.tickStartedAt) / 1000));
    state.status = 'paused';
    void persistLiveDraftNow();
    emit();
    return;
  }
  if (state.status === 'paused') {
    resumeRecorder(state.recorder);
    state.status = 'recording';
    startLiveTranscribe();
    startClock();
    emit();
  }
}

let hydratePromise: Promise<LiveSnapshot> | null = null;

export async function hydrateLiveRecording(): Promise<LiveSnapshot> {
  if (state.status !== 'idle') return getLiveSnapshot();
  if (hydratePromise) return hydratePromise;

  hydratePromise = hydrateLiveRecordingInner().finally(() => {
    hydratePromise = null;
  });
  return hydratePromise;
}

async function hydrateLiveRecordingInner(): Promise<LiveSnapshot> {
  if (state.status !== 'idle') return getLiveSnapshot();

  try {
    const draft = await loadRecord<LiveDraftRecord>(LIVE_DRAFT_KEY);
    if (!draft || !(draft.blob instanceof Blob) || draft.blob.size === 0) {
      return getLiveSnapshot();
    }
    state.blob = draft.blob;
    state.chunks = [draft.blob];
    state.mimeType = draft.mimeType || draft.blob.type || 'audio/webm';
    state.elapsedSec = draft.elapsedSec || 0;
    state.transcript = draft.transcript || '';
    state.title = draft.title || '';
    state.privateNotes = draft.privateNotes || '';
    state.objectUrl = URL.createObjectURL(draft.blob);
    state.status = 'ready';
    state.restored = true;
    emit();
  } catch (err) {
    console.warn('Live recording draft restore failed:', err);
  }

  return getLiveSnapshot();
}

export async function clearLiveRecording(): Promise<void> {
  stopClock();
  stopLiveTranscribe();
  transcribeOpts = null;
  transcriptSource = null;
  if (state.persistTimer) {
    clearTimeout(state.persistTimer);
    state.persistTimer = null;
  }
  state.recognition?.stop();
  stopTracks(state.stream);
  if (state.recorder && state.recorder.state !== 'inactive') {
    try {
      state.recorder.stop();
    } catch {
      /* ignore */
    }
  }
  if (state.objectUrl) URL.revokeObjectURL(state.objectUrl);
  Object.assign(state, idleState());
  try {
    await deleteAudioBlob(LIVE_DRAFT_KEY);
  } catch (err) {
    console.warn('Live recording draft delete failed:', err);
  }
  emit();
}

function persistOnHide(): void {
  flushRecorder();
  void persistLiveDraftNow();
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', persistOnHide);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') persistOnHide();
  });
}
