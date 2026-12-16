import { describe, expect, it } from 'vitest';
import { formatClock, parseTranscriptContent } from './transcript';

describe('parseTranscriptContent', () => {
  it('parses speaker-prefixed paragraphs', () => {
    const raw = 'Anna: Hallo Team\nMax: Wir starten jetzt';
    const { segments, fullText } = parseTranscriptContent(raw, 'Sprecher 1');
    expect(segments).toHaveLength(2);
    expect(segments[0].speaker).toBe('Anna');
    expect(segments[0].text).toBe('Hallo Team');
    expect(segments[1].speaker).toBe('Max');
    expect(fullText).toContain('Anna: Hallo Team');
  });

  it('parses WebVTT-like cues', () => {
    const raw = `WEBVTT

00:00:01.000 --> 00:00:04.000
<v Sarah>Willkommen

00:00:04.000 --> 00:00:08.000
Weiter geht es`;
    const { segments } = parseTranscriptContent(raw, 'Sprecher 1');
    expect(segments.length).toBeGreaterThanOrEqual(1);
    expect(segments[0].startTime).toBe(1);
    expect(segments[0].endTime).toBe(4);
    expect(segments[0].text).toMatch(/Willkommen/);
  });
});

describe('formatClock', () => {
  it('pads minutes and seconds', () => {
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(65)).toBe('01:05');
    expect(formatClock(184)).toBe('03:04');
  });
});
