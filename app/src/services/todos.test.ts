import { describe, expect, it } from 'vitest';
import { ActionItem, CallRecord } from '../types';
import {
  applyCallActionItems,
  detachCallFromTodos,
  mergeCallsIntoTodos,
  toCallActionItem
} from './todos';

function item(partial: Partial<ActionItem> & Pick<ActionItem, 'id' | 'task'>): ActionItem {
  return {
    assignee: 'Ada',
    dueDate: 'Nicht festgelegt',
    priority: 'Mittel',
    completed: false,
    status: 'open',
    description: '',
    checklist: [],
    ...partial
  };
}

function call(partial: Partial<CallRecord> & Pick<CallRecord, 'id' | 'title' | 'actionItems'>): CallRecord {
  return {
    date: '1. Januar 2026',
    duration: 60,
    participants: [],
    language: 'de',
    status: 'ready',
    summary: {
      executiveSummary: '',
      keyTopics: [],
      decisions: [],
      openQuestions: [],
      nextSteps: []
    },
    transcript: [],
    ...partial
  };
}

describe('applyCallActionItems', () => {
  it('copies new call action items into the standalone list', () => {
    const standalone = item({ id: 'solo', task: 'Buy milk' });
    const meeting = call({
      id: 'call-1',
      title: 'Sync',
      actionItems: [item({ id: 'from-call', task: 'Send recap' })]
    });

    const next = applyCallActionItems([standalone], meeting);

    expect(next.map(t => t.id)).toEqual(['solo', 'from-call']);
    expect(next[1].sourceCallId).toBe('call-1');
    expect(next[0].sourceCallId).toBeUndefined();
  });

  it('updates existing call-sourced todos and drops ones removed from the call', () => {
    const existing = [
      item({ id: 'keep', task: 'Old title', sourceCallId: 'call-1' }),
      item({ id: 'gone', task: 'Dropped', sourceCallId: 'call-1' }),
      item({ id: 'solo', task: 'Stay' })
    ];
    const meeting = call({
      id: 'call-1',
      title: 'Sync',
      actionItems: [item({ id: 'keep', task: 'New title', completed: true, status: 'done' })]
    });

    const next = applyCallActionItems(existing, meeting);

    expect(next.map(t => t.id)).toEqual(['keep', 'solo']);
    expect(next[0].task).toBe('New title');
    expect(next[0].completed).toBe(true);
    expect(next[0].sourceCallId).toBe('call-1');
  });

  it('does not touch todos from other calls', () => {
    const existing = [item({ id: 'other', task: 'From B', sourceCallId: 'call-b' })];
    const meeting = call({
      id: 'call-a',
      title: 'A',
      actionItems: [item({ id: 'a1', task: 'From A' })]
    });

    const next = applyCallActionItems(existing, meeting);
    expect(next.map(t => t.id)).toEqual(['other', 'a1']);
  });
});

describe('mergeCallsIntoTodos', () => {
  it('imports action items from every call on load', () => {
    const next = mergeCallsIntoTodos(
      [item({ id: 'solo', task: 'Manual' })],
      [
        call({ id: 'c1', title: 'One', actionItems: [item({ id: 'a', task: 'A' })] }),
        call({ id: 'c2', title: 'Two', actionItems: [item({ id: 'b', task: 'B' })] })
      ]
    );
    expect(next.map(t => t.id)).toEqual(['solo', 'a', 'b']);
    expect(next[1].sourceCallId).toBe('c1');
    expect(next[2].sourceCallId).toBe('c2');
  });
});

describe('detachCallFromTodos', () => {
  it('keeps tasks after the call is deleted', () => {
    const next = detachCallFromTodos(
      [
        item({ id: 'from-call', task: 'Send recap', sourceCallId: 'call-1' }),
        item({ id: 'solo', task: 'Buy milk' })
      ],
      'call-1'
    );
    expect(next).toHaveLength(2);
    expect(next[0].sourceCallId).toBeUndefined();
    expect(next[1].sourceCallId).toBeUndefined();
  });
});

describe('toCallActionItem', () => {
  it('strips the standalone source before writing back onto a call', () => {
    const stripped = toCallActionItem(item({ id: 't1', task: 'X', sourceCallId: 'call-1' }));
    expect(stripped.sourceCallId).toBeUndefined();
    expect(stripped.id).toBe('t1');
  });
});
