import { describe, expect, it } from 'vitest';
import { assembleRecordingBlob } from './liveRecordingSession';

describe('assembleRecordingBlob', () => {
  it('returns null when there are no chunks', () => {
    expect(assembleRecordingBlob([], 'audio/webm')).toBeNull();
  });

  it('joins chunks without dropping earlier data', async () => {
    const blob = assembleRecordingBlob([new Blob(['aaa']), new Blob(['bbb'])], 'audio/webm;codecs=opus');
    expect(blob).not.toBeNull();
    expect(blob!.type).toBe('audio/webm;codecs=opus');
    expect(blob!.size).toBeGreaterThan(0);
    expect(await blob!.text()).toBe('aaabbb');
  });
});
