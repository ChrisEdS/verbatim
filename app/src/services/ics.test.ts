import { describe, expect, it } from 'vitest';
import { buildIcs } from './ics';
import { CallRecord } from '../types';

const call: CallRecord = {
  id: 'call-test',
  title: 'Planning, Q1',
  date: '15. Dezember 2026',
  duration: 120,
  participants: [{ name: 'Ada' }],
  language: 'de',
  status: 'ready',
  summary: {
    executiveSummary: 'Kurzfassung\nZeile 2',
    keyTopics: [],
    decisions: [],
    openQuestions: [],
    nextSteps: []
  },
  actionItems: [
    { id: 'a1', task: 'PR öffnen', assignee: 'Ada', dueDate: '16. Dezember 2026', priority: 'Hoch', completed: false }
  ],
  transcript: []
};

describe('buildIcs', () => {
  it('emits a VEVENT with escaped summary', () => {
    const ics = buildIcs(call);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('BEGIN:VEVENT');
    expect(ics).toContain('SUMMARY:Planning\\, Q1');
    expect(ics).toContain('UID:call-test@callsummarizer.local');
    expect(ics).toContain('END:VCALENDAR');
  });
});
