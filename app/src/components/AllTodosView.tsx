import React, { useState } from 'react';
import { ActionItem, CallRecord } from '../types';
import { ColumnsIcon, ExpandIcon, ListIcon, SearchIcon, TrashIcon } from './Icons';
import { UiLanguage, translations } from '../data/translations';
import { DueDatePicker } from './DueDatePicker';
import { TodoCardModal } from './TodoCardModal';
import { BoardTodo, TodoBoard } from './TodoBoard';
import { todoStatus } from '../services/todos';

interface AllTodosViewProps {
  calls: CallRecord[];
  onToggleTodo: (callId: string, todoId: string) => void;
  onUpdateTodo: (
    callId: string,
    todoId: string,
    patch: Partial<ActionItem> | ((item: ActionItem) => Partial<ActionItem>)
  ) => void;
  onDeleteTodo: (callId: string, todoId: string) => void;
  onSelectCall: (callId: string) => void;
  uiLanguage?: UiLanguage;
}

type TodoView = 'list' | 'board';

export const AllTodosView: React.FC<AllTodosViewProps> = ({
  calls,
  onToggleTodo,
  onUpdateTodo,
  onDeleteTodo,
  onSelectCall,
  uiLanguage = 'de'
}) => {
  const t = translations[uiLanguage].todos;
  const [searchTerm, setSearchTerm] = useState('');
  const [filterAssignee, setFilterAssignee] = useState('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'open' | 'completed'>('open');
  const [view, setView] = useState<TodoView>(() =>
    (localStorage.getItem('call_summarizer_todo_view') as TodoView) || 'list'
  );
  const [openTodo, setOpenTodo] = useState<{ callId: string; todoId: string } | null>(null);

  const setTodoView = (next: TodoView) => {
    setView(next);
    localStorage.setItem('call_summarizer_todo_view', next);
  };

  const allTodos: BoardTodo[] = calls.flatMap(call =>
    call.actionItems.map(item => ({
      ...item,
      callId: call.id,
      callTitle: call.title
    }))
  );

  const assignees = Array.from(new Set(allTodos.map(todo => todo.assignee).filter(Boolean)));

  const filteredTodos = allTodos.filter(todo => {
    const matchesSearch =
      todo.task.toLowerCase().includes(searchTerm.toLowerCase()) ||
      todo.callTitle.toLowerCase().includes(searchTerm.toLowerCase()) ||
      todo.assignee.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesAssignee = filterAssignee === 'all' || todo.assignee === filterAssignee;
    const status = todoStatus(todo);
    const matchesStatus =
      filterStatus === 'all' ||
      (filterStatus === 'open' && status !== 'done') ||
      (filterStatus === 'completed' && status === 'done');

    return matchesSearch && matchesAssignee && matchesStatus;
  });

  const totalOpen = allTodos.filter(todo => todoStatus(todo) !== 'done').length;
  const activeTodo = openTodo
    ? allTodos.find(todo => todo.callId === openTodo.callId && todo.id === openTodo.todoId)
    : undefined;

  return (
    <div>
      <div style={{ marginBottom: '1.5rem' }}>
        <h1 style={{ fontSize: '1.6rem', fontWeight: 700, marginBottom: '0.5rem' }}>
          {t.title}
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
          {t.subtitle(totalOpen)}
        </p>
      </div>

      <div className="filter-bar">
        <div className="search-box">
          <SearchIcon size={16} />
          <input
            type="text"
            placeholder={t.searchPlaceholder}
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
          />
        </div>

        <div className="filter-group">
          <div className="todo-view-toggle" role="group" aria-label={t.viewList}>
            <button
              type="button"
              className={view === 'list' ? 'is-active' : ''}
              onClick={() => setTodoView('list')}
            >
              <ListIcon size={14} />
              {t.viewList}
            </button>
            <button
              type="button"
              className={view === 'board' ? 'is-active' : ''}
              onClick={() => setTodoView('board')}
            >
              <ColumnsIcon size={14} />
              {t.viewBoard}
            </button>
          </div>
          <select
            value={filterStatus}
            onChange={e => setFilterStatus(e.target.value as 'all' | 'open' | 'completed')}
          >
            <option value="open">{t.filterOnlyOpen}</option>
            <option value="completed">{t.filterOnlyCompleted}</option>
            <option value="all">{t.filterAll}</option>
          </select>

          <select
            value={filterAssignee}
            onChange={e => setFilterAssignee(e.target.value)}
          >
            <option value="all">{t.filterAllPeople}</option>
            {assignees.map(a => (
              <option key={a} value={a}>{a}</option>
            ))}
          </select>
        </div>
      </div>

      {view === 'board' ? (
        <TodoBoard
          items={filteredTodos}
          uiLanguage={uiLanguage}
          onOpen={item => setOpenTodo({ callId: item.callId, todoId: item.id })}
          onUpdate={onUpdateTodo}
        />
      ) : (
        <div className="section-card table-scroll" style={{ padding: 0 }}>
          <table className="todos-table">
            <thead>
              <tr>
                <th className="col-check"></th>
                <th className="col-task">{t.colTask}</th>
                <th className="col-call">{t.colCall}</th>
                <th className="col-person">{t.colAssignee}</th>
                <th className="col-due">{t.colDueDate}</th>
                <th className="col-prio">{t.colPriority}</th>
                <th className="col-actions"></th>
              </tr>
            </thead>
            <tbody>
              {filteredTodos.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '3rem 1rem', color: 'var(--text-muted)' }}>
                    {t.noTodos}
                  </td>
                </tr>
              ) : (
                filteredTodos.map(todo => (
                  <tr key={`${todo.callId}-${todo.id}`} className="todo-row">
                    <td className="col-check">
                      <input
                        type="checkbox"
                        checked={todo.completed}
                        onChange={() => onToggleTodo(todo.callId, todo.id)}
                      />
                    </td>
                    <td className="col-task">
                      <input
                        type="text"
                        className={`todo-inline-input todo-task ${todo.completed ? 'completed' : ''}`}
                        value={todo.task}
                        title={todo.task}
                        onChange={e => onUpdateTodo(todo.callId, todo.id, { task: e.target.value })}
                        onDoubleClick={() => setOpenTodo({ callId: todo.callId, todoId: todo.id })}
                        aria-label={t.colTask}
                      />
                    </td>
                    <td className="col-call">
                      <button
                        onClick={() => onSelectCall(todo.callId)}
                        style={{
                          color: 'var(--accent)',
                          fontWeight: 500,
                          textAlign: 'left',
                          cursor: 'pointer',
                          padding: 0
                        }}
                        title={todo.callTitle}
                      >
                        {todo.callTitle}
                      </button>
                    </td>
                    <td className="col-person">
                      <input
                        type="text"
                        className="todo-inline-input"
                        value={todo.assignee}
                        onChange={e => onUpdateTodo(todo.callId, todo.id, { assignee: e.target.value })}
                        aria-label={t.colAssignee}
                      />
                    </td>
                    <td className="col-due">
                      <DueDatePicker
                        className="todo-inline-input"
                        value={todo.dueDate}
                        language={uiLanguage}
                        onChange={dueDate => onUpdateTodo(todo.callId, todo.id, { dueDate })}
                        aria-label={t.colDueDate}
                      />
                    </td>
                    <td className="col-prio">
                      <select
                        className="todo-inline-input"
                        value={todo.priority}
                        onChange={e => onUpdateTodo(todo.callId, todo.id, { priority: e.target.value as ActionItem['priority'] })}
                        aria-label={t.colPriority}
                      >
                        <option value="Hoch">{t.high}</option>
                        <option value="Mittel">{t.medium}</option>
                        <option value="Niedrig">{t.low}</option>
                      </select>
                    </td>
                    <td className="col-actions">
                      <button
                        className="btn-icon"
                        title={t.openTodo}
                        onClick={() => setOpenTodo({ callId: todo.callId, todoId: todo.id })}
                      >
                        <ExpandIcon size={14} />
                      </button>
                      <button
                        className="btn-icon"
                        title={t.deleteTodo}
                        onClick={() => onDeleteTodo(todo.callId, todo.id)}
                      >
                        <TrashIcon size={14} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {activeTodo && (
        <TodoCardModal
          item={activeTodo}
          callTitle={activeTodo.callTitle}
          uiLanguage={uiLanguage}
          onChange={patch => onUpdateTodo(activeTodo.callId, activeTodo.id, patch)}
          onClose={() => setOpenTodo(null)}
          onDelete={() => {
            onDeleteTodo(activeTodo.callId, activeTodo.id);
            setOpenTodo(null);
          }}
          onOpenCall={() => {
            setOpenTodo(null);
            onSelectCall(activeTodo.callId);
          }}
        />
      )}
    </div>
  );
};
