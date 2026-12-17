import { unspecifiedDueDate } from './dates';
import { loadJson, STANDALONE_TODOS_KEY } from './storage';
import { ActionItem, CallRecord, ChecklistItem, Priority, TodoStatus } from '../types';

export const TODO_INBOX_ID = 'todos-inbox';

export const TODO_STATUSES: TodoStatus[] = ['open', 'in_progress', 'done'];

export function todoStatus(item: ActionItem): TodoStatus {
  if (item.status === 'open' || item.status === 'in_progress' || item.status === 'done') {
    return item.status;
  }
  return item.completed ? 'done' : 'open';
}

export function normalizeActionItem(item: ActionItem): ActionItem {
  const status = todoStatus(item);
  return {
    ...item,
    status,
    completed: status === 'done',
    description: item.description || '',
    checklist: Array.isArray(item.checklist)
      ? item.checklist
          .map((entry, index) => ({
            id: entry.id || `chk-${index + 1}`,
            text: String(entry.text || '').trim(),
            completed: Boolean(entry.completed)
          }))
          .filter(entry => entry.text)
      : []
  };
}

export function normalizeCallTodos(call: CallRecord): CallRecord {
  return {
    ...call,
    actionItems: (call.actionItems || []).map(normalizeActionItem)
  };
}

export function applyTodoPatch(item: ActionItem, patch: Partial<ActionItem>): ActionItem {
  const merged: ActionItem = { ...item, ...patch };
  if (patch.status) {
    merged.completed = patch.status === 'done';
  } else if (typeof patch.completed === 'boolean') {
    merged.status = patch.completed ? 'done' : 'open';
  }
  return normalizeActionItem(merged);
}

export function checklistProgress(item: ActionItem): { done: number; total: number } {
  const list = item.checklist || [];
  return {
    done: list.filter(entry => entry.completed).length,
    total: list.length
  };
}

export function newChecklistItem(text: string): ChecklistItem {
  return {
    id: 'chk-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
    text: text.trim(),
    completed: false
  };
}

export function newActionItem(
  task: string,
  language: 'de' | 'en',
  extras?: Partial<Pick<ActionItem, 'assignee' | 'dueDate' | 'priority'>>
): ActionItem {
  const unspecified = language === 'de' ? 'Nicht festgelegt' : 'Not specified';
  return normalizeActionItem({
    id: 'todo-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
    task: task.trim(),
    assignee: extras?.assignee?.trim() || unspecified,
    dueDate: extras?.dueDate?.trim() || unspecifiedDueDate(language),
    priority: extras?.priority || ('Mittel' as Priority),
    completed: false,
    status: 'open',
    description: '',
    checklist: []
  });
}

export function loadStandaloneTodos(inboxItems?: ActionItem[]): ActionItem[] {
  const saved = loadJson<ActionItem[] | null>(STANDALONE_TODOS_KEY, null);
  if (saved) return saved.map(normalizeActionItem);
  return (inboxItems || []).map(normalizeActionItem);
}

export function toCallActionItem(item: ActionItem): ActionItem {
  const { sourceCallId: _sourceCallId, ...rest } = item;
  return rest;
}

export function applyCallActionItems(todos: ActionItem[], call: CallRecord): ActionItem[] {
  const incoming = (call.actionItems || []).map(item =>
    normalizeActionItem({ ...item, sourceCallId: call.id })
  );
  const incomingById = new Map(incoming.map(item => [item.id, item]));
  const seen = new Set<string>();
  const next: ActionItem[] = [];

  for (const todo of todos) {
    const fromCall = incomingById.get(todo.id);
    if (fromCall) {
      next.push(fromCall);
      seen.add(fromCall.id);
      continue;
    }
    if (todo.sourceCallId === call.id) continue;
    next.push(todo);
  }

  for (const item of incoming) {
    if (!seen.has(item.id)) next.push(item);
  }
  return next;
}

export function mergeCallsIntoTodos(todos: ActionItem[], calls: CallRecord[]): ActionItem[] {
  return calls.reduce((acc, call) => applyCallActionItems(acc, call), todos);
}

export function detachCallFromTodos(todos: ActionItem[], callId: string): ActionItem[] {
  return todos.map(item => {
    if (item.sourceCallId !== callId) return item;
    const { sourceCallId: _sourceCallId, ...rest } = item;
    return rest;
  });
}

export function mergeRegenActionItems(existing: ActionItem[], incoming: ActionItem[]): ActionItem[] {
  const unused = existing.map(normalizeActionItem);
  return incoming.map(next => {
    const idx = unused.findIndex(
      prev => prev.task.trim().toLowerCase() === next.task.trim().toLowerCase()
    );
    if (idx < 0) return normalizeActionItem(next);
    const prev = unused.splice(idx, 1)[0];
    return normalizeActionItem({
      ...next,
      id: prev.id,
      status: prev.status,
      completed: prev.completed,
      description: prev.description,
      checklist: prev.checklist
    });
  });
}
