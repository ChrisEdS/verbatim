import {
  Dictation,
  DictationStyleSettings,
  DictationTone,
  DictionaryEntry,
  ScratchNote,
  Snippet
} from '../types';
import { loadJson, removeStored, saveJson } from './storage';

const KEYS = {
  dictations: 'call_summarizer_dictations',
  dictionary: 'call_summarizer_dictionary',
  snippets: 'call_summarizer_snippets',
  style: 'call_summarizer_dictation_style',
  scratch: 'call_summarizer_scratch'
};

export const DICTATION_DRAFT_META_KEY = 'call_summarizer_dictation_draft_meta';
export const DICTATION_DRAFT_AUDIO_KEY = 'call_summarizer_dictation_draft_audio';

export interface DictationDraftMeta {
  id: string;
  rawText: string;
  mimeType: string;
  bytes: number;
  savedAt: number;
}

export function loadDictationDraftMeta(): DictationDraftMeta | null {
  const meta = loadJson<DictationDraftMeta | null>(DICTATION_DRAFT_META_KEY, null);
  if (!meta || typeof meta.id !== 'string' || !meta.id) return null;
  return {
    id: meta.id,
    rawText: typeof meta.rawText === 'string' ? meta.rawText : '',
    mimeType: typeof meta.mimeType === 'string' ? meta.mimeType : 'audio/webm',
    bytes: Number(meta.bytes) || 0,
    savedAt: Number(meta.savedAt) || 0
  };
}

export function saveDictationDraftMeta(meta: DictationDraftMeta): void {
  saveJson(DICTATION_DRAFT_META_KEY, meta);
}

export function clearDictationDraftMeta(): void {
  removeStored(DICTATION_DRAFT_META_KEY);
}

export const DEFAULT_DICTATION_STYLE: DictationStyleSettings = {
  tone: 'formal',
  cleanup: 'light'
};

export const VOICE_PROFILE_GOAL = 2000;

const FILLERS_DE = [
  'äh',
  'ähm',
  'eh',
  'ehm',
  'hm',
  'hmm',
  'naja',
  'sozusagen',
  'irgendwie',
  'halt'
];

const FILLERS_EN = [
  'uh',
  'um',
  'erm',
  'hmm',
  'like',
  'you know',
  'i mean',
  'sort of',
  'kind of'
];

export function loadDictations(): Dictation[] {
  return loadJson<Dictation[]>(KEYS.dictations, []);
}

export function saveDictations(items: Dictation[]) {
  saveJson(KEYS.dictations, items);
}

export function loadDictionary(): DictionaryEntry[] {
  return loadJson<DictionaryEntry[]>(KEYS.dictionary, []);
}

export function saveDictionary(items: DictionaryEntry[]) {
  saveJson(KEYS.dictionary, items);
}

export function loadSnippets(): Snippet[] {
  return loadJson<Snippet[]>(KEYS.snippets, []);
}

export function saveSnippets(items: Snippet[]) {
  saveJson(KEYS.snippets, items);
}

export function loadDictationStyle(): DictationStyleSettings {
  const saved = loadJson<Partial<DictationStyleSettings> | null>(KEYS.style, null);
  return {
    tone: saved?.tone || DEFAULT_DICTATION_STYLE.tone,
    cleanup: saved?.cleanup || DEFAULT_DICTATION_STYLE.cleanup
  };
}

export function saveDictationStyle(style: DictationStyleSettings) {
  saveJson(KEYS.style, style);
}

export function loadScratchNotes(): ScratchNote[] {
  return loadJson<ScratchNote[]>(KEYS.scratch, []);
}

export function saveScratchNotes(items: ScratchNote[]) {
  saveJson(KEYS.scratch, items);
}

export function newId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function countWords(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

export function isSameLocalDay(iso: string, now = new Date()): boolean {
  const d = new Date(iso);
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

export function formatDictationTime(iso: string, locale: 'de' | 'en'): string {
  return new Date(iso).toLocaleTimeString(locale === 'de' ? 'de-DE' : 'en-US', {
    hour: 'numeric',
    minute: '2-digit'
  });
}

export function computeStreak(dictations: Dictation[], now = new Date()): number {
  const days = new Set(
    dictations.map(d => {
      const dt = new Date(d.createdAt);
      return `${dt.getFullYear()}-${dt.getMonth()}-${dt.getDate()}`;
    })
  );
  let streak = 0;
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  // Allow yesterday as start if nothing today yet
  const todayKey = `${cursor.getFullYear()}-${cursor.getMonth()}-${cursor.getDate()}`;
  if (!days.has(todayKey)) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (days.has(`${cursor.getFullYear()}-${cursor.getMonth()}-${cursor.getDate()}`)) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function sortByLengthDesc<T extends { length: number }>(items: T[]): T[] {
  return [...items].sort((a, b) => b.length - a.length);
}

export function applyDictionary(text: string, entries: DictionaryEntry[]): string {
  if (!text || entries.length === 0) return text;

  const replacements = entries
    .flatMap(entry => {
      const word = entry.word.trim();
      if (!word) return [];
      const from = (entry.misspelling || word).trim();
      if (!from) return [];
      return [{ from, to: word }];
    })
    .sort((a, b) => b.from.length - a.from.length);

  let result = text;
  for (const { from, to } of replacements) {
    const pattern = new RegExp(`(^|[^\\p{L}\\p{N}])(${escapeRegExp(from)})(?=[^\\p{L}\\p{N}]|$)`, 'giu');
    result = result.replace(pattern, (_match, prefix: string) => `${prefix}${to}`);
  }
  return result;
}

export function applySnippets(text: string, snippets: Snippet[]): string {
  if (!text || snippets.length === 0) return text;
  const ordered = [...snippets]
    .filter(s => s.trigger.trim() && s.expansion)
    .sort((a, b) => b.trigger.trim().length - a.trigger.trim().length);

  let result = text;
  for (const snippet of ordered) {
    const trigger = snippet.trigger.trim();
    const pattern = new RegExp(`(^|[^\\p{L}\\p{N}])(${escapeRegExp(trigger)})(?=[^\\p{L}\\p{N}]|$)`, 'giu');
    result = result.replace(pattern, (_match, prefix: string) => {
      const expansion = snippet.expansion;
      const needsSpace = prefix && !/\s$/.test(prefix) && !/^\s/.test(expansion);
      return `${prefix}${needsSpace ? ' ' : ''}${expansion}`;
    });
  }
  return result;
}

export function stripFillers(text: string, language: 'de' | 'en'): string {
  const fillers = language === 'de' ? FILLERS_DE : FILLERS_EN;
  const ordered = sortByLengthDesc(fillers);
  let result = text;
  for (const filler of ordered) {
    const pattern = new RegExp(`(^|\\s)${escapeRegExp(filler)}(?=[,\\s]|$)`, 'giu');
    result = result.replace(pattern, '$1');
  }
  return result.replace(/\s{2,}/g, ' ').replace(/\s+([,.!?])/g, '$1').trim();
}

export function applyTone(text: string, tone: DictationTone): string {
  const trimmed = text.trim();
  if (!trimmed) return trimmed;

  if (tone === 'very_casual') {
    return trimmed
      .replace(/[.]+/g, '')
      .replace(/\s{2,}/g, ' ')
      .toLocaleLowerCase();
  }

  const capitalized = (trimmed.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [trimmed]).map(sentence => {
    const s = sentence.trim();
    if (!s) return s;
    return s.charAt(0).toLocaleUpperCase() + s.slice(1);
  });

  let result = capitalized.join(' ').replace(/\s+([.!?])/g, '$1');

  if (tone === 'casual') {
    result = result.replace(/([^.!?])$/g, '$1').replace(/\.\s*$/, '');
  }

  if (tone === 'excited' && !/[!]$/.test(result)) {
    result = result.replace(/[.]+$/, '') + '!';
  }

  if (tone === 'formal' && !/[.!?]$/.test(result)) {
    result += '.';
  }

  return result.replace(/\s{2,}/g, ' ').trim();
}

export function applyLocalCleanup(
  rawText: string,
  opts: {
    dictionary: DictionaryEntry[];
    snippets: Snippet[];
    style: DictationStyleSettings;
    language: 'de' | 'en';
  }
): string {
  let text = rawText.trim();
  if (!text) return '';
  text = applyDictionary(text, opts.dictionary);
  text = applySnippets(text, opts.snippets);
  if (opts.style.cleanup === 'none') {
    return text;
  }
  text = stripFillers(text, opts.language);
  text = applyTone(text, opts.style.tone);
  return text;
}

export function dictionaryHint(entries: DictionaryEntry[]): string {
  const terms = entries
    .map(e => e.word.trim())
    .filter(Boolean)
    .slice(0, 200);
  if (terms.length === 0) return '';
  return terms.join(', ');
}

export const STYLE_PREVIEW_SAMPLES: Record<'de' | 'en', string> = {
  de: 'hey, hast du morgen Zeit zum Mittagessen? um zwölf, wenn das für dich passt',
  en: 'hey, are you free for lunch tomorrow? let\'s do twelve if that works for you'
};

export const CLEANUP_PREVIEW_SAMPLES: Record<'de' | 'en', string> = {
  de: 'äh hey, hast du morgen Zeit zum Mittagessen? ähm um zwölf, wenn das für dich passt',
  en: 'um hey, are you free for lunch tomorrow? uh let\'s do twelve if that works for you'
};

export const MEDIUM_PREVIEW_SAMPLES: Record<'de' | 'en', string> = {
  de: 'hey, passt dir morgen Mittagessen um zwölf',
  en: 'hey, lunch tomorrow at twelve'
};
