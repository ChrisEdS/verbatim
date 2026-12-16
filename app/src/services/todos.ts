import { ActionItem, CallRecord, ChecklistItem, TodoStatus } from '../types';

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
