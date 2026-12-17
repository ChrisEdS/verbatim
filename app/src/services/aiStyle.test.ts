import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildAiStylePrompt,
  buildAiStyleSummaryPrompt,
  DEFAULT_AI_STYLE_LAYOUT,
  isDefaultAiStyleLayout,
  parseAiStyleResult,
  parseAiStyleSummary
} from './aiStyle';
import { SummaryData } from '../types';

vi.mock('./dictation', () => ({
  dictionaryHint: () => 'Acme',
  loadDictionary: () => []
}));

import { shortGeminiError, stripAiStyle, stripAiStyleFromSummary } from './gemini';

function jsonResponse(body: unknown, ok = true, status = 200): Response {
  return {
    ok,
    status,
    json: async () => body
  } as Response;
}

const sampleSummary = (): SummaryData => ({
  executiveSummary: 'The team agreed on a Q3 launch.',
  technicalSummary: 'Keep this CRM note.',
  keyTopics: ['Launch date', 'Budget'],
  decisions: ['Ship in Q3'],
  openQuestions: ['Who owns QA?'],
  nextSteps: ['Send the brief', 'Book the review']
});

describe('buildAiStylePrompt', () => {
  it('includes the level, tone, audience, and a ban on inventing facts', () => {
    const prompt = buildAiStylePrompt({
      text: 'In today\'s fast-paced world, we leverage synergies.',
      level: 2,
      tone: 'formal',
      audience: 'Produktteam'
    });

    expect(prompt).toContain('Level 2');
    expect(prompt).toMatch(/formal|professional/i);
    expect(prompt).toContain('Produktteam');
    expect(prompt).toMatch(/Do not invent facts/i);
    expect(prompt).toContain('In today\'s fast-paced world, we leverage synergies.');
  });

  it('asks for JSON with changes and uncertainties', () => {
    const prompt = buildAiStylePrompt({ text: 'Hello', level: 1 });
    expect(prompt).toContain('"changes"');
    expect(prompt).toContain('"uncertainties"');
    expect(prompt).toContain('Reply in the language of the input text');
  });
});

describe('buildAiStyleSummaryPrompt', () => {
  it('locks list lengths to the original summary', () => {
    const prompt = buildAiStyleSummaryPrompt({
      text: 'The team agreed on a Q3 launch.',
      summary: sampleSummary(),
      level: 1
    });

    expect(prompt).toContain('keyTopics: 2 items');
    expect(prompt).toContain('nextSteps: 2 items');
    expect(prompt).toContain('Do not merge, drop, or add list items');
  });
});

describe('isDefaultAiStyleLayout', () => {
  it('matches the stored default panes and a collapsed report', () => {
    expect(isDefaultAiStyleLayout(DEFAULT_AI_STYLE_LAYOUT)).toBe(true);
    expect(isDefaultAiStyleLayout({ ...DEFAULT_AI_STYLE_LAYOUT, split: 40 })).toBe(false);
    expect(isDefaultAiStyleLayout({ ...DEFAULT_AI_STYLE_LAYOUT, height: 800 })).toBe(false);
    expect(isDefaultAiStyleLayout({ ...DEFAULT_AI_STYLE_LAYOUT, reportOpen: true })).toBe(false);
  });
});

describe('parseAiStyleResult', () => {
  it('caps the change list at five items and falls back to the source when text is empty', () => {
    const parsed = parseAiStyleResult(
      {
        text: '  ',
        changes: ['a', 'b', 'c', 'd', 'e', 'f'],
        uncertainties: ['check the date']
      },
      'Original text'
    );

    expect(parsed.text).toBe('Original text');
    expect(parsed.changes).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(parsed.uncertainties).toEqual(['check the date']);
  });
});

describe('parseAiStyleSummary', () => {
  it('keeps a list when the model returns a different length', () => {
    const original = sampleSummary();
    const parsed = parseAiStyleSummary(
      {
        executiveSummary: 'Q3 launch is agreed.',
        keyTopics: ['Only one'],
        decisions: ['Ship in Q3'],
        openQuestions: ['Who owns QA?'],
        nextSteps: ['Send the brief', 'Book the review', 'Extra step'],
        changes: ['Cut filler']
      },
      original
    );

    expect(parsed.summary.executiveSummary).toBe('Q3 launch is agreed.');
    expect(parsed.summary.keyTopics).toEqual(original.keyTopics);
    expect(parsed.summary.decisions).toEqual(['Ship in Q3']);
    expect(parsed.summary.nextSteps).toEqual(original.nextSteps);
    expect(parsed.summary.technicalSummary).toBe('Keep this CRM note.');
    expect(parsed.changes).toEqual(['Cut filler']);
  });
});

describe('shortGeminiError', () => {
  it('hides a full CLI command and keeps the useful last line', () => {
    const message = shortGeminiError(
      'Command failed: /opt/homebrew/bin/gemini -p You are an experienced editor.\nYOLO mode is disabled by your administrator.',
      'de'
    );
    expect(message).toMatch(/YOLO-Modus/);
    expect(message).not.toContain('experienced editor');
  });
});

describe('stripAiStyle Gemini calls', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns the rewritten text from Gemini JSON', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse({
          json: {
            text: 'The team will ship in Q3.',
            changes: ['Removed filler opener'],
            uncertainties: []
          }
        })
      )
    );

    const result = await stripAiStyle({
      apiKey: '',
      text: 'In today\'s fast-paced world, the team will ship in Q3.',
      level: 2,
      tone: 'formal'
    });

    expect(result.text).toBe('The team will ship in Q3.');
    expect(result.changes).toEqual(['Removed filler opener']);
  });

  it('rewrites a summary while keeping technicalSummary', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse({
          json: {
            executiveSummary: 'Q3 launch is agreed.',
            keyTopics: ['Launch window', 'Cost'],
            decisions: ['Ship in autumn'],
            openQuestions: ['Who runs QA?'],
            nextSteps: ['Send the brief', 'Schedule the review'],
            changes: ['Shortened the summary']
          }
        })
      )
    );

    const original = sampleSummary();
    const result = await stripAiStyleFromSummary({
      apiKey: '',
      summary: original,
      level: 1
    });

    expect(result.summary.executiveSummary).toBe('Q3 launch is agreed.');
    expect(result.summary.keyTopics).toEqual(['Launch window', 'Cost']);
    expect(result.summary.technicalSummary).toBe(original.technicalSummary);
    expect(result.changes).toEqual(['Shortened the summary']);
  });
});
