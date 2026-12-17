import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./mediaCapture', () => ({
  openMicStream: vi.fn(),
  createRecorder: vi.fn(),
  startSpeechRecognition: vi.fn(() => ({ stop: vi.fn(), abort: vi.fn() })),
  stopRecorderWithBlob: vi.fn(),
  stopTracks: vi.fn(),
  pauseRecorder: vi.fn(),
  resumeRecorder: vi.fn()
}));

vi.mock('./gemini', () => ({
  MAX_INLINE_BYTES: 100 * 1024 * 1024,
  fileToInlinePart: vi.fn(),
  transcribeRecordingAudio: vi.fn()
}));

vi.mock('./dictationAudio', () => ({
  saveRecord: vi.fn(async () => undefined),
  loadRecord: vi.fn(),
  deleteAudioBlob: vi.fn(async () => undefined)
}));

import { createRecorder, openMicStream, startSpeechRecognition } from './mediaCapture';
import { fileToInlinePart, transcribeRecordingAudio } from './gemini';
import { loadRecord, saveRecord } from './dictationAudio';
import {
  LIVE_DRAFT_KEY,
  clearLiveRecording,
  getLiveSnapshot,
  hydrateLiveRecording,
  liveHasUnsavedDraft,
  startLiveSession
} from './liveRecordingSession';

const mockedOpenMic = vi.mocked(openMicStream);
const mockedCreateRecorder = vi.mocked(createRecorder);
const mockedLoadRecord = vi.mocked(loadRecord);
const mockedSaveRecord = vi.mocked(saveRecord);
const mockedTranscribe = vi.mocked(transcribeRecordingAudio);
const mockedInline = vi.mocked(fileToInlinePart);
const mockedSpeech = vi.mocked(startSpeechRecognition);

describe('live recording session persistence', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await clearLiveRecording();
  });

  it('keeps a restored blob when the microphone is denied', async () => {
    const blob = new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/webm' });
    mockedLoadRecord.mockResolvedValue({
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
    expect(liveHasUnsavedDraft(restored)).toBe(true);
    expect(restored.blob).toBe(blob);
    const urlBefore = restored.objectUrl;
    expect(urlBefore).toBeTruthy();

    mockedOpenMic.mockRejectedValue(Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' }));

    await expect(startLiveSession({ lang: 'de' })).rejects.toThrow('Permission denied');

    const after = getLiveSnapshot();
    expect(after.status).toBe('ready');
    expect(after.blob).toBe(blob);
    expect(after.objectUrl).toBe(urlBefore);
    expect(after.transcript).toBe('keep me');
    expect(mockedCreateRecorder).not.toHaveBeenCalled();
    expect(mockedTranscribe).not.toHaveBeenCalled();
    expect(mockedInline).not.toHaveBeenCalled();
  });

  it('does not start chunked Gemini transcription while recording', async () => {
    mockedOpenMic.mockResolvedValue({ getAudioTracks: () => [{ onended: null }] } as unknown as MediaStream);
    mockedCreateRecorder.mockReturnValue({
      recorder: { start: vi.fn(), state: 'recording' } as unknown as MediaRecorder,
      mimeType: 'audio/webm;codecs=opus'
    });

    await startLiveSession({ lang: 'de' });

    expect(mockedSpeech).toHaveBeenCalledTimes(1);
    expect(mockedCreateRecorder).toHaveBeenCalledTimes(1);
    expect(mockedTranscribe).not.toHaveBeenCalled();
    expect(getLiveSnapshot().status).toBe('recording');
  });

  it('stores the audio blob as soon as the first chunk arrives', async () => {
    let onData: (chunk: Blob) => void = () => {};
    mockedOpenMic.mockResolvedValue({ getAudioTracks: () => [{ onended: null }] } as unknown as MediaStream);
    mockedCreateRecorder.mockImplementation((_stream, onChunk) => {
      onData = onChunk;
      return {
        recorder: { start: vi.fn(), state: 'recording', requestData: vi.fn() } as unknown as MediaRecorder,
        mimeType: 'audio/webm;codecs=opus'
      };
    });

    await startLiveSession({ lang: 'de' });
    onData(new Blob([Uint8Array.from([9, 9, 9])], { type: 'audio/webm' }));
    await new Promise(resolve => setTimeout(resolve, 30));

    expect(mockedSaveRecord).toHaveBeenCalled();
    const calls = mockedSaveRecord.mock.calls;
    const [key, record] = calls[calls.length - 1] as [string, { blob: Blob }];
    expect(key).toBe(LIVE_DRAFT_KEY);
    expect(record.blob.size).toBeGreaterThan(0);
    expect(getLiveSnapshot().status).toBe('recording');
  });
});
