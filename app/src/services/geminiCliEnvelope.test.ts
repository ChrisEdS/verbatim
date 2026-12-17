import { describe, expect, it } from 'vitest';
import { hasUsefulModelJson, parseCliEnvelope } from './geminiCliEnvelope';

describe('parseCliEnvelope', () => {
  it('throws when response is empty', () => {
    expect(() => parseCliEnvelope(JSON.stringify({ response: '', stats: {} }))).toThrow(
      /leere Antwort/
    );
  });

  it('throws envelope errors', () => {
    expect(() =>
      parseCliEnvelope(JSON.stringify({ error: { message: 'not trusted' } }))
    ).toThrow('not trusted');
  });

  it('uses a response object', () => {
    const json = { executiveSummary: 'Kurzfassung', transcript: [] };
    expect(parseCliEnvelope(JSON.stringify({ response: json })).json).toEqual(json);
  });

  it('parses a JSON string response', () => {
    const inner = { text: 'Hallo Welt' };
    const parsed = parseCliEnvelope(JSON.stringify({ response: JSON.stringify(inner) }));
    expect(parsed.json).toEqual(inner);
  });

  it('accepts model JSON without an envelope', () => {
    const json = { transcript: [{ text: 'Hi' }], executiveSummary: 'Sum' };
    expect(parseCliEnvelope(JSON.stringify(json)).json).toEqual(json);
  });
});

describe('hasUsefulModelJson', () => {
  it('rejects empty schema objects', () => {
    expect(hasUsefulModelJson({ transcript: [], executiveSummary: '' })).toBe(false);
    expect(hasUsefulModelJson({})).toBe(false);
  });

  it('accepts text, summary, or transcript', () => {
    expect(hasUsefulModelJson({ text: 'ok' })).toBe(true);
    expect(hasUsefulModelJson({ executiveSummary: 'ok' })).toBe(true);
    expect(hasUsefulModelJson({ transcript: [{ text: 'ok' }] })).toBe(true);
  });
});
