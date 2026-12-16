import { beforeEach, describe, expect, it, vi } from 'vitest';

const openMicStream = vi.fn();
const createRecorder = vi.fn();
const startSpeechRecognition = vi.fn(() => ({ stop: vi.fn(), abort: vi.fn() }));
const stopRecorderWithBlob = vi.fn();
const stopTracks = vi.fn();
const pauseRecorder = vi.fn();
const resumeRecorder = vi.fn();
const saveRecord = vi.fn(async () => undefined);
const loadRecord = vi.fn();
const deleteAudioBlob = vi.fn(async () => undefined);

vi.mock('./mediaCapture', () => ({
  openMicStream: (...args: unknown[]) => openMicStream(...args),
  createRecorder: (...args: unknown[]) => createRecorder(...args),
  startSpeechRecognition: (...args: unknown[]) => startSpeechRecognition(...args),
  stopRecorderWithBlob: (...args: unknown[]) => stopRecorderWithBlob(...args),
  stopTracks: (...args: unknown[]) => stopTracks(...args),
  pauseRecorder: (...args: unknown[]) => pauseRecorder(...args),
  resumeRecorder: (...args: unknown[]) => resumeRecorder(...args)
}));

vi.mock('./dictationAudio', () => ({
  saveRecord: (...args: unknown[]) => saveRecord(...args),
  loadRecord: (...args: unknown[]) => loadRecord(...args),
  deleteAudioBlob: (...args: unknown[]) => deleteAudioBlob(...args)
}));

import {
  clearLiveRecording,
  getLiveSnapshot,
  hydrateLiveRecording,
  startLiveSession
} from './liveRecordingSession';

describe('live recording session persistence', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await clearLiveRecording();
  });

  it('keeps a restored blob when the microphone is denied', async () => {
    const blob = new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/webm' });
    loadRecord.mockResolvedValue({
      blob,
      mimeType: 'audio/webm',
      elapsedSec: 12,
      transcript: 'keep me',
      title: 'Draft',
      privateNotes: '',
      savedAt: Date.now()
    });

    const restored = await hydrateLiveRecording();
    expect(restored.status).toBe('ready');
    expect(restored.blob).toBe(blob);
    const urlBefore = restored.objectUrl;
    expect(urlBefore).toBeTruthy();

    openMicStream.mockRejectedValue(Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' }));

    await expect(startLiveSession({ lang: 'de' })).rejects.toThrow('Permission denied');

    const after = getLiveSnapshot();
    expect(after.status).toBe('ready');
    expect(after.blob).toBe(blob);
    expect(after.objectUrl).toBe(urlBefore);
    expect(after.transcript).toBe('keep me');
    expect(createRecorder).not.toHaveBeenCalled();
  });
});
