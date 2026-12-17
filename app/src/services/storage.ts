export class StorageQuotaError extends Error {
  constructor(message = 'Der lokale Speicher ist voll.') {
    super(message);
    this.name = 'StorageQuotaError';
  }
}

export function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function saveJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    const quota =
      err instanceof DOMException &&
      (err.name === 'QuotaExceededError' || err.code === 22);
    throw quota ? new StorageQuotaError() : err;
  }
}

export function removeStored(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

export const DASHBOARD_VIEW_KEY = 'call_summarizer_dashboard_view';
export const STANDALONE_TODOS_KEY = 'call_summarizer_todos';

export const RECORDING_CONSENT_KEY = 'call_summarizer_recording_consent';

export function loadRecordingConsent(): boolean {
  return localStorage.getItem(RECORDING_CONSENT_KEY) === '1';
}

export function saveRecordingConsent(value: boolean): void {
  try {
    if (value) localStorage.setItem(RECORDING_CONSENT_KEY, '1');
    else localStorage.removeItem(RECORDING_CONSENT_KEY);
  } catch {
    /* ignore quota on a one-byte flag */
  }
}
