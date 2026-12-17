import { describe, expect, it } from 'vitest';
import { appendRecognitionResults, mergeLiveTranscript, micAccessErrorMessage } from './mediaCapture';

function speechResult(isFinal: boolean, transcript: string) {
  return { isFinal, length: 1, 0: { transcript } };
}

describe('appendRecognitionResults', () => {
  it('keeps earlier finals when Chrome sends only the newest phrase', () => {
    const first = appendRecognitionResults('', {
      resultIndex: 0,
      results: [speechResult(true, 'Wir starten die Edition')]
    });
    const restarted = appendRecognitionResults(first.committed, {
      resultIndex: 0,
      results: [speechResult(true, 'und sprechen weiter')]
    });

    expect(restarted.committed).toBe('Wir starten die Edition und sprechen weiter');
    expect(restarted.interim).toBe('');
  });

  it('does not repeat finals already applied in this session', () => {
    const committed = 'Wir starten die Edition';
    const next = appendRecognitionResults(committed, {
      resultIndex: 1,
      results: [
        speechResult(true, 'Wir starten die Edition'),
        speechResult(false, 'heute')
      ]
    });

    expect(next).toEqual({ committed, interim: 'heute' });
  });
});

describe('micAccessErrorMessage', () => {
  it('maps a denied microphone to a German how-to', () => {
    const err = Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' });
    expect(micAccessErrorMessage(err, 'de')).toMatch(/Schloss/);
    expect(micAccessErrorMessage(err, 'en')).toMatch(/lock icon/i);
  });
});

describe('mergeLiveTranscript', () => {
  it('appends a new phrase when there is no overlap', () => {
    expect(mergeLiveTranscript('Wir starten die Edition', 'und sprechen weiter')).toBe(
      'Wir starten die Edition und sprechen weiter'
    );
  });

  it('drops overlapping words at the boundary', () => {
    expect(mergeLiveTranscript('Wir starten die Edition und', 'die Edition und sprechen weiter')).toBe(
      'Wir starten die Edition und sprechen weiter'
    );
  });
});
