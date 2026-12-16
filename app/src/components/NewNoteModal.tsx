import React, { useRef, useState } from 'react';
import { ActionItem, CallParticipant, CallRecord, Priority } from '../types';
import { FileTextIcon, PlusIcon, TrashIcon } from './Icons';
import { UiLanguage, translations } from '../data/translations';
import { DueDatePicker } from './DueDatePicker';
import { ParticipantEditor } from './ParticipantEditor';
import { compactParticipants } from '../services/participants';
import { useModalA11y } from '../hooks/useModalA11y';

interface NewNoteModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNoteCreated: (note: CallRecord) => void;
  uiLanguage?: UiLanguage;
}

interface DraftTodo {
  id: string;
  task: string;
  assignee: string;
  dueDate: string;
  priority: Priority;
}

export const NewNoteModal: React.FC<NewNoteModalProps> = ({
  isOpen,
  onClose,
  onNoteCreated,
  uiLanguage = 'de'
}) => {
  const [title, setTitle] = useState('');
  const [participants, setParticipants] = useState<CallParticipant[]>([{ name: '', role: '' }]);
  const [notes, setNotes] = useState('');
  const [todos, setTodos] = useState<DraftTodo[]>([]);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalA11y(isOpen, onClose, dialogRef);

  if (!isOpen) return null;

  const de = uiLanguage === 'de';

  const addTodo = () => {
    setTodos(prev => [
      ...prev,
      {
        id: 'draft-' + Date.now(),
        task: '',
        assignee: '',
        dueDate: '',
        priority: 'Mittel'
      }
    ]);
  };

  const updateTodo = (id: string, patch: Partial<DraftTodo>) => {
    setTodos(prev => prev.map(t => (t.id === id ? { ...t, ...patch } : t)));
  };

  const handleCreate = () => {
    if (!title.trim()) {
      setError(de ? 'Bitte gib einen Titel ein.' : 'Please enter a title.');
      return;
    }

    const unspecified = de ? 'Nicht festgelegt' : 'Not specified';
    const participantsList = compactParticipants(participants);
    const actionItems: ActionItem[] = todos
      .filter(t => t.task.trim())
      .map((t, index) => ({
        id: 'todo-' + Date.now() + '-' + index,
        task: t.task.trim(),
        assignee: t.assignee.trim() || unspecified,
        dueDate: t.dueDate.trim() || unspecified,
        priority: t.priority,
        completed: false,
        status: 'open',
        description: '',
        checklist: []
      }));

    const today = new Date().toLocaleDateString(de ? 'de-DE' : 'en-US', {
      day: '2-digit',
      month: 'long',
      year: 'numeric'
    });

    const note: CallRecord = {
      id: 'note-' + Date.now(),
      title: title.trim(),
      date: today,
      duration: 0,
      audioDurationFormatted: '00:00',
      participants: participantsList,
      language: uiLanguage,
      status: 'ready',
      notes: notes.trim(),
      summary: {
        executiveSummary: notes.trim().slice(0, 400),
        keyTopics: [],
        decisions: [],
        openQuestions: [],
        nextSteps: []
      },
      actionItems,
      transcript: []
    };

    onNoteCreated(note);
    setTitle('');
    setParticipants([{ name: '', role: '' }]);
    setNotes('');
    setTodos([]);
    setError(null);
    onClose();
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-note-title"
        onClick={e => e.stopPropagation()}
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <FileTextIcon size={18} />
            <h2 className="modal-title" id="new-note-title">{de ? 'Neue Notiz' : 'New note'}</h2>
          </div>
          <button className="btn-icon" onClick={onClose}>✕</button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.35rem' }}>
              {de ? 'Titel *' : 'Title *'}
            </label>
            <input
              type="text"
              style={{ width: '100%' }}
              placeholder={de ? 'z.B. Stand-up, Kundenfeedback, Einkaufsliste' : 'e.g. Stand-up, customer feedback'}
              value={title}
              onChange={e => setTitle(e.target.value)}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.35rem' }}>
              {translations[uiLanguage].newCall.fieldParticipants}
            </label>
            <ParticipantEditor
              value={participants}
              onChange={setParticipants}
              uiLanguage={uiLanguage}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.35rem' }}>
              {de ? 'Notizen' : 'Notes'}
            </label>
            <textarea
              rows={5}
              style={{ width: '100%' }}
              placeholder={de ? 'Was ist passiert, was musst du merken?' : 'What happened, what should you remember?'}
              value={notes}
              onChange={e => setNotes(e.target.value)}
            />
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
              <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                {de ? 'Aufgaben' : 'Tasks'}
              </label>
              <button type="button" className="btn-secondary" style={{ fontSize: '0.75rem', padding: '0.25rem 0.5rem' }} onClick={addTodo}>
                <PlusIcon size={12} />
                {de ? 'Aufgabe' : 'Task'}
              </button>
            </div>

            {todos.map(todo => (
              <div key={todo.id} style={{ display: 'flex', gap: '0.4rem', marginBottom: '0.4rem', flexWrap: 'wrap' }}>
                <input
                  type="text"
                  placeholder={de ? 'Aufgabe' : 'Task'}
                  style={{ flex: 2, minWidth: 140 }}
                  value={todo.task}
                  onChange={e => updateTodo(todo.id, { task: e.target.value })}
                />
                <input
                  type="text"
                  placeholder={de ? 'Wer' : 'Owner'}
                  style={{ flex: 1, minWidth: 90 }}
                  value={todo.assignee}
                  onChange={e => updateTodo(todo.id, { assignee: e.target.value })}
                />
                <DueDatePicker
                  className="todo-inline-input"
                  style={{ flex: 1, minWidth: 150 }}
                  value={todo.dueDate}
                  language={uiLanguage}
                  onChange={dueDate => updateTodo(todo.id, { dueDate })}
                  aria-label={de ? 'Fällig' : 'Due'}
                />
                <select
                  value={todo.priority}
                  onChange={e => updateTodo(todo.id, { priority: e.target.value as Priority })}
                >
                  <option value="Hoch">{de ? 'Hoch' : 'High'}</option>
                  <option value="Mittel">{de ? 'Mittel' : 'Medium'}</option>
                  <option value="Niedrig">{de ? 'Niedrig' : 'Low'}</option>
                </select>
                <button
                  type="button"
                  className="btn-icon"
                  onClick={() => setTodos(prev => prev.filter(t => t.id !== todo.id))}
                  title={de ? 'Löschen' : 'Delete'}
                >
                  <TrashIcon size={14} />
                </button>
              </div>
            ))}
          </div>

          {error && (
            <div style={{ color: 'var(--danger)', fontSize: '0.85rem' }}>{error}</div>
          )}

          <div className="modal-footer">
            <div className="modal-footer-actions" style={{ marginLeft: 'auto' }}>
              <button className="btn-secondary" onClick={onClose}>{de ? 'Abbrechen' : 'Cancel'}</button>
              <button className="btn-primary" onClick={handleCreate}>
                <PlusIcon size={16} />
                {de ? 'Notiz anlegen' : 'Create note'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
