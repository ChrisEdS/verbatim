import React, { useMemo, useState } from 'react';
import { ActionItem, CallRecord } from '../types';
import { ColumnsIcon, ExpandIcon, ListIcon, PlusIcon, SearchIcon, TrashIcon } from './Icons';
import { UiLanguage, translations } from '../data/translations';
import { DueDatePicker } from './DueDatePicker';
import { TodoCardModal } from './TodoCardModal';
import { TodoBoard } from './TodoBoard';
import { todoStatus } from '../services/todos';

type TodoWithCall = ActionItem & { callTitle?: string };

interface AllTodosViewProps {
  todos: ActionItem[];
  calls: CallRecord[];
  onToggleTodo: (todoId: string) => void;
  onUpdateTodo: (
    todoId: string,
    patch: Partial<ActionItem> | ((item: ActionItem) => Partial<ActionItem>)
  ) => void;
  onDeleteTodo: (todoId: string) => void;
  onAddTodo: (task?: string) => ActionItem;
  onSelectCall: (callId: string) => void;
  uiLanguage?: UiLanguage;
}

type TodoView = 'list' | 'board';

export const AllTodosView: React.FC<AllTodosViewProps> = ({
  todos,
  calls,
  onToggleTodo,
  onUpdateTodo,
  onDeleteTodo,
  onAddTodo,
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
  const [openTodoId, setOpenTodoId] = useState<string | null>(null);
  const [creatingId, setCreatingId] = useState<string | null>(null);

  const todosWithCall: TodoWithCall[] = useMemo(() => {
    const titles = new Map(calls.map(call => [call.id, call.title]));
    return todos.map(todo => ({
      ...todo,
      callTitle: todo.sourceCallId ? titles.get(todo.sourceCallId) : undefined
    }));
  }, [todos, calls]);

  const setTodoView = (next: TodoView) => {
    setView(next);
    localStorage.setItem('call_summarizer_todo_view', next);
  };

  const assignees = Array.from(new Set(todosWithCall.map(todo => todo.assignee).filter(Boolean)));

  const filteredTodos = todosWithCall.filter(todo => {
    const matchesSearch =
      todo.task.toLowerCase().includes(searchTerm.toLowerCase()) ||
      todo.assignee.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (todo.callTitle || '').toLowerCase().includes(searchTerm.toLowerCase());

    const matchesAssignee = filterAssignee === 'all' || todo.assignee === filterAssignee;
    const status = todoStatus(todo);
    const matchesStatus =
      filterStatus === 'all' ||
      (filterStatus === 'open' && status !== 'done') ||
      (filterStatus === 'completed' && status === 'done');

    return matchesSearch && matchesAssignee && matchesStatus;
  });

  const totalOpen = todosWithCall.filter(todo => todoStatus(todo) !== 'done').length;
  const activeTodo = openTodoId ? todosWithCall.find(todo => todo.id === openTodoId) : undefined;

  const openNewTodo = () => {
    const created = onAddTodo();
    setCreatingId(created.id);
    setOpenTodoId(created.id);
  };

  const closeTodoModal = () => {
    if (creatingId && activeTodo && !activeTodo.task.trim()) {
      onDeleteTodo(creatingId);
    }
    setCreatingId(null);
    setOpenTodoId(null);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-header-title-row">
            <h1>{t.title}</h1>
            <button
              type="button"
              className="page-add-btn"
              onClick={openNewTodo}
              title={t.addTodo}
              aria-label={t.addTodo}
            >
              <PlusIcon size={16} />
            </button>
          </div>
          <p>{t.subtitle(totalOpen)}</p>
        </div>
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
          onOpen={item => setOpenTodoId(item.id)}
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
                  <tr key={todo.id} className="todo-row">
                    <td className="col-check">
                      <input
                        type="checkbox"
                        checked={todo.completed}
                        onChange={() => onToggleTodo(todo.id)}
                      />
                    </td>
                    <td className="col-task">
                      <input
                        type="text"
                        className={`todo-inline-input todo-task ${todo.completed ? 'completed' : ''}`}
                        value={todo.task}
                        title={todo.task}
                        onChange={e => onUpdateTodo(todo.id, { task: e.target.value })}
                        onDoubleClick={() => setOpenTodoId(todo.id)}
                        aria-label={t.colTask}
                      />
                    </td>
                    <td className="col-call">
                      {todo.sourceCallId && todo.callTitle ? (
                        <button
                          type="button"
                          onClick={() => {
                            const callId = todo.sourceCallId;
                            if (callId) onSelectCall(callId);
                          }}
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
                      ) : null}
                    </td>
                    <td className="col-person">
                      <input
                        type="text"
                        className="todo-inline-input"
                        value={todo.assignee}
                        onChange={e => onUpdateTodo(todo.id, { assignee: e.target.value })}
                        aria-label={t.colAssignee}
                      />
                    </td>
                    <td className="col-due">
                      <DueDatePicker
                        className="todo-inline-input"
                        value={todo.dueDate}
                        language={uiLanguage}
                        onChange={dueDate => onUpdateTodo(todo.id, { dueDate })}
                        aria-label={t.colDueDate}
                      />
                    </td>
                    <td className="col-prio">
                      <select
                        className="todo-inline-input"
                        value={todo.priority}
                        onChange={e => onUpdateTodo(todo.id, { priority: e.target.value as ActionItem['priority'] })}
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
                        onClick={() => setOpenTodoId(todo.id)}
                      >
                        <ExpandIcon size={14} />
                      </button>
                      <button
                        className="btn-icon"
                        title={t.deleteTodo}
                        onClick={() => onDeleteTodo(todo.id)}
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
          autoFocusTitle={creatingId === activeTodo.id}
          onChange={patch => onUpdateTodo(activeTodo.id, patch)}
          onClose={closeTodoModal}
          onDelete={() => {
            setCreatingId(null);
            onDeleteTodo(activeTodo.id);
            setOpenTodoId(null);
          }}
          onOpenCall={
            activeTodo.sourceCallId
              ? () => {
                  const callId = activeTodo.sourceCallId;
                  if (callId) onSelectCall(callId);
                }
              : undefined
          }
        />
      )}
    </div>
  );
};
