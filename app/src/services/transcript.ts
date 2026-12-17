import { TranscriptSegment } from '../types';

export function parseTranscriptContent(
  raw: string,
  defaultSpeaker: string
): { segments: TranscriptSegment[]; fullText: string } {
  const lines = raw.split('\n');
  const segments: TranscriptSegment[] = [];
  let currentSpeaker = defaultSpeaker;
  let currentStart = 0;
  let currentEnd = 30;
  let currentText = '';

  const isVttOrSrt = raw.includes('-->');

  if (isVttOrSrt) {
    const timeRegex =
      /(\d{2}:)?(\d{2}):(\d{2})[.,](\d{3})\s*-->\s*(\d{2}:)?(\d{2}):(\d{2})[.,](\d{3})/;
    let idCounter = 1;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line || line === 'WEBVTT' || /^\d+$/.test(line)) continue;

      const timeMatch = line.match(timeRegex);
      if (timeMatch) {
        if (currentText.trim()) {
          segments.push({
            id: 't-' + idCounter++,
            speaker: currentSpeaker,
            startTime: currentStart,
            endTime: currentEnd,
            text: currentText.trim()
          });
          currentText = '';
        }

        const parseSec = (h: string, m: string, s: string) =>
          parseInt(h || '0', 10) * 3600 + parseInt(m || '0', 10) * 60 + parseInt(s || '0', 10);
        currentStart = parseSec(timeMatch[1], timeMatch[2], timeMatch[3]);
        currentEnd = parseSec(timeMatch[5], timeMatch[6], timeMatch[7]);
      } else {
        const speakerMatch = line.match(/<v\s+([^>]+)>|([^:]+):/);
        if (speakerMatch) {
          currentSpeaker = (speakerMatch[1] || speakerMatch[2]).trim();
          const cleanLine = line.replace(/<v\s+[^>]+>/, '').replace(/^[^:]+:\s*/, '').trim();
          if (cleanLine) currentText += (currentText ? ' ' : '') + cleanLine;
        } else {
          currentText += (currentText ? ' ' : '') + line;
        }
      }
    }

    if (currentText.trim()) {
      segments.push({
        id: 't-' + idCounter++,
        speaker: currentSpeaker,
        startTime: currentStart,
        endTime: currentEnd,
        text: currentText.trim()
      });
    }
  } else {
    const paragraphs = raw.split(/\n+/).filter(p => p.trim());
    let idCounter = 1;
    let timeOffset = 0;

    for (const para of paragraphs) {
      let speaker = defaultSpeaker;
      let text = para.trim();

      const colonIdx = para.indexOf(':');
      if (colonIdx > 0 && colonIdx < 30) {
        speaker = para.substring(0, colonIdx).trim();
        text = para.substring(colonIdx + 1).trim();
      }

      const dur = Math.max(15, Math.round(text.length * 0.15));
      segments.push({
        id: 't-' + idCounter++,
        speaker,
        startTime: timeOffset,
        endTime: timeOffset + dur,
        text
      });
      timeOffset += dur;
    }
  }

  const fullText = segments.map(s => `${s.speaker}: ${s.text}`).join('\n') || raw.trim();
  return { segments, fullText };
}

export function segmentsFromSpokenText(
  raw: string,
  defaultSpeaker: string
): { segments: TranscriptSegment[]; fullText: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { segments: [], fullText: '' };
  if (trimmed.includes('\n') || trimmed.includes('-->')) {
    return parseTranscriptContent(trimmed, defaultSpeaker);
  }

  const sentences = trimmed.split(/(?<=[.!?…])\s+/).map(part => part.trim()).filter(Boolean);
  const chunks = sentences.length > 1 ? sentences : splitEveryNWords(trimmed, 40);
  let idCounter = 1;
  let timeOffset = 0;
  const segments: TranscriptSegment[] = chunks.map(text => {
    const dur = Math.max(8, Math.round(text.length * 0.05));
    const segment: TranscriptSegment = {
      id: `t-${idCounter++}`,
      speaker: defaultSpeaker,
      startTime: timeOffset,
      endTime: timeOffset + dur,
      text
    };
    timeOffset += dur;
    return segment;
  });
  return { segments, fullText: trimmed };
}

function splitEveryNWords(text: string, size: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length <= size) return [text];
  const chunks: string[] = [];
  for (let i = 0; i < words.length; i += size) {
    chunks.push(words.slice(i, i + size).join(' '));
  }
  return chunks;
}

export function formatClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec) || 0);
  const m = Math.floor(safe / 60).toString().padStart(2, '0');
  const s = Math.floor(safe % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}
