export interface TextMatch {
  sourceIndex: number;
  start: number;
  end: number;
}

export function findTextMatches(sources: string[], query: string): TextMatch[] {
  const needle = query.trim().toLowerCase();
  if (needle.length < 2) return [];

  const matches: TextMatch[] = [];
  sources.forEach((source, sourceIndex) => {
    const hay = source.toLowerCase();
    let from = 0;
    while (from < hay.length) {
      const idx = hay.indexOf(needle, from);
      if (idx === -1) break;
      matches.push({ sourceIndex, start: idx, end: idx + needle.length });
      from = idx + needle.length;
    }
  });
  return matches;
}

export function readingMinutes(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200) || 1);
}

export function transcriptAsText(segments: Array<{ speaker: string; text: string }>): string {
  return segments.map(seg => `${seg.speaker}: ${seg.text}`).join('\n').trim();
}
