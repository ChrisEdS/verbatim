import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./dictation', () => ({
  dictionaryHint: () => '',
  loadDictionary: () => []
}));

import { analyzeCallWithGemini } from './gemini';

function jsonResponse(body: unknown, ok = true, status = 200): Response {
  return {
    ok,
    status,
    json: async () => body
  } as Response;
}

describe('analyzeCallWithGemini fallbacks', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('keeps live text as transcript when the model returns an empty transcript', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse({
          json: {
            transcript: [],
            executiveSummary: 'Kurzfassung zum SUSE-Termin.'
          }
        })
      )
    );

    const result = await analyzeCallWithGemini({
      apiKey: '',
      language: 'de',
      title: 'SUSE',
      participants: ['Alex'],
      callDate: '16. Dezember 2026',
      audio: { mimeType: 'audio/webm;codecs=opus', base64: 'aaa' },
      transcriptText: 'Wir bewerten das Angebot von SUSE. Die Laufzeit soll ein Jahr sein.'
    });

    expect(result.summary.executiveSummary).toContain('Kurzfassung');
    expect(result.transcript.length).toBeGreaterThan(0);
    expect(result.transcript.map(seg => seg.text).join(' ')).toMatch(/SUSE/);
  });

  it('retries without audio when the summary is empty but live text exists', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ json: { transcript: [], executiveSummary: '' } }))
      .mockResolvedValueOnce(
        jsonResponse({
          json: {
            transcript: [],
            executiveSummary: 'Zusammenfassung nur aus dem Live-Text.'
          }
        })
      );
    vi.stubGlobal('fetch', fetchMock);

    const result = await analyzeCallWithGemini({
      apiKey: '',
      language: 'de',
      title: 'SUSE',
      participants: ['Alex'],
      callDate: '16. Dezember 2026',
      audio: { mimeType: 'audio/webm;codecs=opus', base64: 'aaa' },
      transcriptText: 'Erstes Angebot. Zweites Angebot. Drittes Thema.'
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.summary.executiveSummary).toMatch(/Live-Text/);
    expect(result.transcript.length).toBeGreaterThan(0);
  });

  it('refuses audio-only analysis for Anthropic without a transcript', async () => {
    await expect(
      analyzeCallWithGemini({
        provider: 'anthropic',
        anthropicApiKey: 'sk-ant-test',
        language: 'de',
        title: 'SUSE',
        participants: ['Alex'],
        callDate: '16. Dezember 2026',
        audio: { mimeType: 'audio/webm', base64: 'aaa' }
      })
    ).rejects.toThrow(/Transkript/);
  });

  it('transcribes with OpenAI then summarizes the text', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ text: 'Wir sprechen über SUSE.' }))
      .mockResolvedValueOnce(
        jsonResponse({
          text: JSON.stringify({
            transcript: [{ speaker: 'Alex', startTime: 0, endTime: 1, text: 'Wir sprechen über SUSE.' }],
            executiveSummary: 'Kurzfassung nach Whisper.'
          })
        })
      );
    vi.stubGlobal('fetch', fetchMock);

    const result = await analyzeCallWithGemini({
      provider: 'openai',
      openaiApiKey: 'sk-test',
      language: 'de',
      title: 'SUSE',
      participants: ['Alex'],
      callDate: '16. Dezember 2026',
      audio: { mimeType: 'audio/webm', base64: 'aaa' }
    });

    expect(fetchMock.mock.calls[0][0]).toBe('/api/llm/openai/transcribe');
    expect(fetchMock.mock.calls[1][0]).toBe('/api/llm/openai');
    expect(result.summary.executiveSummary).toMatch(/Whisper/);
  });
});
