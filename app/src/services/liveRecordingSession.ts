import { deleteAudioBlob, loadRecord, saveRecord } from './dictationAudio';
import { loadJson, removeStored, saveJson } from './storage';
import { AppSettings } from '../types';
import { fileToInlinePart, MAX_INLINE_BYTES, transcribeRecordingAudio } from './gemini';
import {
  createRecorder,
  openMicStream,
  pauseRecorder,
  resumeRecorder,
  startSpeechRecognition,
  stopRecorderWithBlob,
  stopTracks,
  type SpeechHandle
} from './mediaCapture';

export const LIVE_DRAFT_KEY = 'call_summarizer_live_draft';
export const LIVE_DRAFT_META_KEY = 'call_summarizer_live_draft_meta';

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

type LiveDraftMeta = {
  mimeType?: string;
  elapsedSec?: number;
  transcript?: string;
  title?: string;
  privateNotes?: string;
  bytes?: number;
  savedAt?: number;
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
let fillGeneration = 0;
let transcribeOpts: { lang: 'de' | 'en'; settings?: AppSettings; apiKey: string; model?: string } | null = null;
let persistChain: Promise<void> = Promise.resolve();
let persistGeneration = 0;

function cancelPendingFill(): void {
  fillGeneration += 1;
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
      ? 'Chrome kann das Mikrofon für das Live-Transkript nicht öffnen. Die Aufnahme läuft weiter.'
      : 'Chrome cannot open the microphone for live transcript. Recording continues.';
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

function loadDraftMeta(): LiveDraftMeta | null {
  if (typeof localStorage === 'undefined') return null;
  const meta = loadJson<LiveDraftMeta | null>(LIVE_DRAFT_META_KEY, null);
  if (!meta || typeof meta !== 'object') return null;
  return meta;
}

function writeDraftMeta(): void {
  if (typeof localStorage === 'undefined') return;
  if (state.status === 'idle' && !state.blob && state.chunks.length === 0) return;
  const blob = state.blob ?? assembleRecordingBlob(state.chunks, state.mimeType);
  try {
    saveJson(LIVE_DRAFT_META_KEY, {
      mimeType: state.mimeType,
      elapsedSec: state.elapsedSec,
      transcript: state.transcript,
      title: state.title,
      privateNotes: state.privateNotes,
      bytes: blob?.size || 0,
      savedAt: Date.now()
    } satisfies LiveDraftMeta);
  } catch {
    /* quota: the audio blob is stored in IndexedDB */
  }
}

function schedulePersist(): void {
  writeDraftMeta();
  if (state.persistTimer) return;
  state.persistTimer = setTimeout(() => {
    state.persistTimer = null;
    void persistLiveDraftNow();
  }, 0);
}

export async function persistLiveDraftNow(): Promise<void> {
  const generation = persistGeneration;
  writeDraftMeta();
  persistChain = persistChain.then(async () => {
    if (generation !== persistGeneration) return;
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

async function fillTranscriptIfEmpty(blob: Blob): Promise<void> {
  const opts = transcribeOpts;
  if (!opts || state.transcript.trim()) return;
  if (!blob.size || blob.size > MAX_INLINE_BYTES) return;
  const session = ++fillGeneration;
  state.speechError =
    opts.lang === 'de'
      ? 'Aufnahme ist fertig. Das Transkript wird ergänzt…'
      : 'Recording stopped. Filling the transcript…';
  emit();
  try {
    const audio = await fileToInlinePart(blob, state.mimeType || blob.type);
    if (session !== fillGeneration || state.transcript.trim()) return;
    const text = await transcribeRecordingAudio({
      settings: opts.settings,
      apiKey: opts.apiKey,
      model: opts.model,
      language: opts.lang,
      audio
    });
    if (session !== fillGeneration || !text.trim()) return;
    state.transcript = text.trim();
    state.speechError = null;
    emit();
    await persistLiveDraftNow();
  } catch (err) {
    if (session !== fillGeneration || state.transcript.trim()) return;
    state.speechError =
      err instanceof Error
        ? err.message
        : opts.lang === 'de'
          ? 'Nachträgliche Transkription fehlgeschlagen.'
          : 'Could not fill the transcript after recording.';
    emit();
  }
}

export async function startLiveSession(opts: {
  lang: 'de' | 'en';
  settings?: AppSettings;
  apiKey?: string;
  model?: string;
}): Promise<void> {
  if (state.status === 'recording' || state.status === 'paused') return;

  const generation = ++recognitionGeneration;
  const previousTranscript = state.transcript;
  cancelPendingFill();
  state.recognition?.abort();
  state.transcript = '';
  state.speechError = null;
  transcribeOpts = { lang: opts.lang, settings: opts.settings, apiKey: opts.apiKey || '', model: opts.model };
  // Chrome only allows speech recognition to start in the click itself.
  // Awaiting the microphone first drops that gesture and the transcript stays empty.
  state.recognition = startSpeechRecognition({
    lang: opts.lang,
    onResult: text => {
      if (generation !== recognitionGeneration || !text.trim()) return;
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
  startClock();
  emit();
}

export async function stopLiveSession(): Promise<Blob | null> {
  if (state.status !== 'recording' && state.status !== 'paused') {
    return state.blob;
  }

  stopClock();
  cancelPendingFill();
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
  await fillTranscriptIfEmpty(blob);
  return blob;
}

export function toggleLivePause(): void {
  if (state.status === 'recording') {
    pauseRecorder(state.recorder);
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
    const meta = loadDraftMeta();
    const blob = draft?.blob instanceof Blob && draft.blob.size > 0 ? draft.blob : null;
    const transcript = draft?.transcript || meta?.transcript || '';
    const title = draft?.title || meta?.title || '';
    const privateNotes = draft?.privateNotes || meta?.privateNotes || '';
    const hasText = Boolean(transcript.trim() || title.trim() || privateNotes.trim());
    if (!blob && !hasText) return getLiveSnapshot();

    state.blob = blob;
    state.chunks = blob ? [blob] : [];
    state.mimeType = draft?.mimeType || meta?.mimeType || blob?.type || 'audio/webm';
    state.elapsedSec = draft?.elapsedSec || meta?.elapsedSec || 0;
    state.transcript = transcript;
    state.title = title;
    state.privateNotes = privateNotes;
    state.objectUrl = blob ? URL.createObjectURL(blob) : null;
    state.status = 'ready';
    state.restored = true;
    emit();
  } catch (err) {
    console.warn('Live recording draft restore failed:', err);
  }

  return getLiveSnapshot();
}

export async function clearLiveRecording(): Promise<void> {
  persistGeneration += 1;
  stopClock();
  cancelPendingFill();
  transcribeOpts = null;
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
  removeStored(LIVE_DRAFT_META_KEY);
  const generation = persistGeneration;
  persistChain = persistChain.then(async () => {
    if (generation !== persistGeneration) return;
    await deleteAudioBlob(LIVE_DRAFT_KEY);
  }).catch(err => {
    console.warn('Live recording draft delete failed:', err);
  });
  emit();
  await persistChain;
}

function persistOnHide(): void {
  flushRecorder();
  if (state.persistTimer) {
    clearTimeout(state.persistTimer);
    state.persistTimer = null;
  }
  void persistLiveDraftNow();
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', persistOnHide);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') persistOnHide();
  });
}
