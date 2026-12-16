import { deleteAudioBlob, loadRecord, saveRecord } from './dictationAudio';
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
    persistTimer: null,
    clockTimer: null
  };
}

const state: Internal = idleState();
let deviceLostHandler: (() => void) | null = null;
let persistChain: Promise<void> = Promise.resolve();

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
    restored: state.restored
  };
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

export async function startLiveSession(opts: { lang: 'de' | 'en' }): Promise<void> {
  if (state.status === 'recording') return;

  const stream = await openMicStream(() => {
    if (state.status !== 'recording' && state.status !== 'paused') return;
    void stopLiveSession().then(() => deviceLostHandler?.());
  });

  discardReadyMedia();
  state.chunks = [];
  state.elapsedSec = 0;
  state.transcript = '';
  state.restored = false;
  state.stream = stream;

  const { recorder, mimeType } = createRecorder(stream, chunk => {
    state.chunks.push(chunk);
    schedulePersist();
  });
  state.recorder = recorder;
  state.mimeType = mimeType;
  state.recognition = startSpeechRecognition({
    lang: opts.lang,
    onResult: text => {
      state.transcript = text;
      emit();
    },
    onError: err => console.warn('SpeechRecognition error:', err)
  });
  state.status = 'recording';
  startClock();
  emit();
}

export async function stopLiveSession(): Promise<Blob | null> {
  if (state.status !== 'recording' && state.status !== 'paused') {
    return state.blob;
  }

  stopClock();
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
