import React, { useState } from 'react';
import { ActionItem, TodoStatus, UiLanguage } from '../types';
import { translations } from '../data/translations';
import { checklistProgress, todoStatus } from '../services/todos';

export interface BoardTodo extends ActionItem {
  callId: string;
  callTitle: string;
}

interface TodoBoardProps {
  items: BoardTodo[];
  uiLanguage?: UiLanguage;
  onOpen: (item: BoardTodo) => void;
  onUpdate: (callId: string, todoId: string, patch: Partial<ActionItem>) => void;
}

const COLUMNS: TodoStatus[] = ['open', 'in_progress', 'done'];

export const TodoBoard: React.FC<TodoBoardProps> = ({
  items,
  uiLanguage = 'de',
  onOpen,
  onUpdate
}) => {
  const t = translations[uiLanguage].todos;
  const [overColumn, setOverColumn] = useState<TodoStatus | null>(null);

  const label = (status: TodoStatus) =>
    status === 'open' ? t.statusOpen : status === 'in_progress' ? t.statusProgress : t.statusDone;

  const onDrop = (status: TodoStatus, event: React.DragEvent) => {
    event.preventDefault();
    setOverColumn(null);
    const raw = event.dataTransfer.getData('text/plain');
    if (!raw) return;
    try {
      const payload = JSON.parse(raw) as { callId: string; id: string };
      if (!payload.callId || !payload.id) return;
      onUpdate(payload.callId, payload.id, { status, completed: status === 'done' });
    } catch {
      /* ignore malformed drag data */
    }
  };

  return (
    <div className="todo-board">
      {COLUMNS.map(status => {
        const columnItems = items.filter(item => todoStatus(item) === status);
        return (
          <section
            key={status}
            className={`todo-column ${overColumn === status ? 'is-over' : ''}`}
            onDragOver={event => {
              event.preventDefault();
              setOverColumn(status);
            }}
            onDragLeave={() => setOverColumn(current => (current === status ? null : current))}
            onDrop={event => onDrop(status, event)}
          >
            <header>
              <h3>{label(status)}</h3>
              <span>{columnItems.length}</span>
            </header>
            <div className="todo-column-body">
              {columnItems.map(item => {
                const progress = checklistProgress(item);
                return (
                  <article
                    key={`${item.callId}-${item.id}`}
                    className={`todo-tile prio-${item.priority.toLowerCase()}`}
                    draggable
                    onDragStart={event => {
                      event.dataTransfer.setData(
                        'text/plain',
                        JSON.stringify({ callId: item.callId, id: item.id })
                      );
                      event.dataTransfer.effectAllowed = 'move';
                    }}
                    onClick={() => onOpen(item)}
                  >
                    <strong>{item.task}</strong>
                    <span className="todo-tile-call">{item.callTitle}</span>
                    <div className="todo-tile-meta">
                      {item.assignee && <span>{item.assignee}</span>}
                      {item.dueDate && item.dueDate !== 'Nicht festgelegt' && item.dueDate !== 'Not specified' && (
                        <span>{item.dueDate}</span>
                      )}
                      {progress.total > 0 && (
                        <span className={progress.done === progress.total ? 'is-complete' : ''}>
                          {progress.done}/{progress.total}
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
};
