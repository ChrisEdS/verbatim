import { CallRecord } from '../types';
import { deleteAudioBlob } from './dictationAudio';

export function sanitizeCallForStorage(call: CallRecord): CallRecord {
  const next = { ...call };
  if (next.audioUrl?.startsWith('blob:')) {
    delete next.audioUrl;
  }
  delete next.isSample;
  return next;
}

export function formatCallDuration(call: CallRecord): string {
  if (call.audioDurationFormatted) return call.audioDurationFormatted;
  const sec = Math.max(0, Math.floor(call.duration || 0));
  const m = Math.floor(sec / 60).toString().padStart(2, '0');
  const s = Math.floor(sec % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

export async function purgeCallAudio(call: CallRecord): Promise<void> {
  if (call.audioKey) {
    try {
      await deleteAudioBlob(call.audioKey);
    } catch {
      /* ignore */
    }
  }
}