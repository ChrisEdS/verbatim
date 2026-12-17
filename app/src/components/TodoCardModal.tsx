import React, { useRef, useState } from 'react';
import { useModalA11y } from '../hooks/useModalA11y';
import { ActionItem, TodoStatus, UiLanguage } from '../types';
import { translations } from '../data/translations';
import { DueDatePicker } from './DueDatePicker';
import { TrashIcon } from './Icons';
import { checklistProgress, newChecklistItem, todoStatus } from '../services/todos';

interface TodoCardModalProps {
  item: ActionItem;
  callTitle?: string;
  uiLanguage?: UiLanguage;
  autoFocusTitle?: boolean;
  onChange: (patch: Partial<ActionItem>) => void;
  onClose: () => void;
  onDelete: () => void;
  onOpenCall?: () => void;
}

export const TodoCardModal: React.FC<TodoCardModalProps> = ({
  item,
  callTitle,
  uiLanguage = 'de',
  autoFocusTitle = false,
  onChange,
  onClose,
  onDelete,
  onOpenCall
}) => {
  const t = translations[uiLanguage].todos;
  const status = todoStatus(item);
  const progress = checklistProgress(item);
  const [draftItem, setDraftItem] = useState('');
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalA11y(true, onClose, dialogRef);

  const addChecklistItem = () => {
    const text = draftItem.trim();
    if (!text) return;
    onChange({ checklist: [...(item.checklist || []), newChecklistItem(text)] });
    setDraftItem('');
  };

  const updateChecklist = (id: string, patch: { text?: string; completed?: boolean }) => {
    onChange({
      checklist: (item.checklist || []).map(entry =>
        entry.id === id ? { ...entry, ...patch } : entry
      )
    });
  };

  const removeChecklist = (id: string) => {
    onChange({ checklist: (item.checklist || []).filter(entry => entry.id !== id) });
  };

  const setStatus = (next: TodoStatus) => {
    onChange({ status: next, completed: next === 'done' });
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content todo-card-modal"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        onClick={e => e.stopPropagation()}
      >
        <div className="modal-header">
          <input
            className="todo-card-title"
            value={item.task}
            placeholder={t.taskPlaceholder}
            autoFocus={autoFocusTitle}
            onChange={e => onChange({ task: e.target.value })}
            aria-label={t.colTask}
          />
          <button className="btn-icon" onClick={onClose}>✕</button>
        </div>

        <div className="todo-status-row">
          {(['open', 'in_progress', 'done'] as TodoStatus[]).map(value => (
            <button
              key={value}
              type="button"
              className={`todo-status-chip ${status === value ? 'is-active' : ''}`}
              onClick={() => setStatus(value)}
            >
              {value === 'open' ? t.statusOpen : value === 'in_progress' ? t.statusProgress : t.statusDone}
            </button>
          ))}
        </div>

        {callTitle && (
          <button type="button" className="todo-card-call" onClick={onOpenCall} disabled={!onOpenCall}>
            {t.jumpToCall}: {callTitle}
          </button>
        )}

        <label className="todo-card-label">{t.description}</label>
        <textarea
          rows={4}
          placeholder={t.descriptionPlaceholder}
          value={item.description || ''}
          onChange={e => onChange({ description: e.target.value })}
        />

        <div className="todo-card-checkhead">
          <label className="todo-card-label">{t.checklist}</label>
          {progress.total > 0 && (
            <span className="todo-check-count">{progress.done}/{progress.total}</span>
          )}
        </div>
        {progress.total > 0 && (
          <div className="todo-check-bar" aria-hidden="true">
            <span style={{ width: `${(progress.done / progress.total) * 100}%` }} />
          </div>
        )}
        <ul className="todo-check-list">
          {(item.checklist || []).map(entry => (
            <li key={entry.id}>
              <input
                type="checkbox"
                checked={entry.completed}
                onChange={() => updateChecklist(entry.id, { completed: !entry.completed })}
              />
              <input
                type="text"
                value={entry.text}
                onChange={e => updateChecklist(entry.id, { text: e.target.value })}
              />
              <button type="button" className="btn-icon" onClick={() => removeChecklist(entry.id)} title={t.deleteTodo}>
                <TrashIcon size={13} />
              </button>
            </li>
          ))}
        </ul>
        <div className="todo-check-add">
          <input
            type="text"
            placeholder={t.checklistPlaceholder}
            value={draftItem}
            onChange={e => setDraftItem(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addChecklistItem();
              }
            }}
          />
          <button type="button" className="btn-secondary" onClick={addChecklistItem}>
            {t.checklistAdd}
          </button>
        </div>

        <div className="todo-card-meta">
          <div>
            <label className="todo-card-label">{t.colAssignee}</label>
            <input
              type="text"
              value={item.assignee}
              onChange={e => onChange({ assignee: e.target.value })}
            />
          </div>
          <div>
            <label className="todo-card-label">{t.colDueDate}</label>
            <DueDatePicker
              value={item.dueDate}
              language={uiLanguage}
              onChange={dueDate => onChange({ dueDate })}
            />
          </div>
          <div>
            <label className="todo-card-label">{t.colPriority}</label>
            <select
              value={item.priority}
              onChange={e => onChange({ priority: e.target.value as ActionItem['priority'] })}
            >
              <option value="Hoch">{t.high}</option>
              <option value="Mittel">{t.medium}</option>
              <option value="Niedrig">{t.low}</option>
            </select>
          </div>
        </div>

        <div className="todo-card-footer">
          <button type="button" className="btn-secondary" onClick={onDelete}>
            <TrashIcon size={14} />
            {t.deleteTodo}
          </button>
          <button type="button" className="btn-primary" onClick={onClose}>
            {uiLanguage === 'en' ? 'Done' : 'Fertig'}
          </button>
        </div>
      </div>
    </div>
  );
};
