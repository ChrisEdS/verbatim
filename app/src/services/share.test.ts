import { describe, expect, it } from 'vitest';
import { buildSharedNote } from './share';
import { CallRecord } from '../types';

const call: CallRecord = {
  id: 'c1',
  title: 'Sync',
  date: '1. Januar 2026',
  duration: 60,
  participants: [{ name: 'Ada', role: 'Lead' }],
  language: 'de',
  status: 'ready',
  summary: {
    executiveSummary: 'Wir shippen Freitag.',
    keyTopics: ['Release'],
    decisions: ['Go-Live Freitag'],
    openQuestions: [],
    nextSteps: ['PR mergen']
  },
  actionItems: [
    {
      id: 't1',
      task: 'PR mergen',
      assignee: 'Ada',
      dueDate: '2. Januar 2026',
      priority: 'Hoch',
      completed: false
    }
  ],
  transcript: []
};

describe('buildSharedNote', () => {
  it('includes title, summary and open tasks in German', () => {
    const note = buildSharedNote(call, 'de');
    expect(note.subject).toContain('Sync');
    expect(note.body).toContain('Kurzfassung');
    expect(note.body).toContain('Wir shippen Freitag.');
    expect(note.body).toContain('Offene Aufgaben');
    expect(note.body).toContain('PR mergen');
    expect(note.markdown).toContain('# Sync');
  });
});
