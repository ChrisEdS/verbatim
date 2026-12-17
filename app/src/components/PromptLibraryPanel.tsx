import React, { useEffect, useRef, useState } from 'react';
import {
  AppSettings,
  LibraryPrompt,
  PromptTechnique,
  PromptVersion,
  PromptWriterDraft,
  UiLanguage
} from '../types';
import { translations } from '../data/translations';
import {
  CopyIcon,
  DownloadIcon,
  DuplicateIcon,
  FilterIcon,
  PlusIcon,
  SearchIcon,
  StarIcon,
  TrashIcon,
  UploadIcon,
  XIcon
} from './Icons';
import { ModelField } from './ModelField';
import { modelForProvider } from '../data/aiProviders';
import { useModalA11y } from '../hooks/useModalA11y';
import {
  createPromptFromWriter,
  createPromptRecord,
  diffLines,
  duplicatePromptRecord,
  EMPTY_LIBRARY_FILTER,
  filterPrompts,
  loadPromptLibrary,
  loadPromptTests,
  loadPromptVersions,
  PromptLibraryFilter,
  rollbackPromptRecord,
  savePromptLibrary,
  savePromptTests,
  savePromptVersions,
  setPromptLabel,
  uniqueValues,
  updatePromptRecord,
  versionsForPrompt
} from '../services/promptLibrary';
import {
  loadPromptStudioSettings,
  savePromptStudioSettings,
  isPromptTechnique,
  PROMPT_TECHNIQUES
} from '../services/promptStudio';
import {
  applyImport,
  DuplicateMode,
  exportPromptsCsv,
  exportPromptsJson,
  exportPromptsMarkdown,
  parseImportFile,
  starterToInput
} from '../services/promptImportExport';
import { downloadTextFile } from '../services/aiStyleFiles';
import { STARTER_PACKS } from '../data/starterPacks';
import { createTestCase } from '../services/promptPlayground';
import { PromptPlayground } from './PromptPlayground';
import { PromptTechniqueHelp, techniqueHintText } from './PromptTechniqueHelp';
import { PromptVersionDiff } from './PromptVersionDiff';

interface PromptLibraryPanelProps {
  uiLanguage: UiLanguage;
  settings: AppSettings;
  incomingWriterDraft?: PromptWriterDraft | null;
  onIncomingConsumed?: () => void;
  onOpenTests?: () => void;
}

function addUnique(list: string[], value: string): string[] {
  const next = value.trim();
  if (!next || list.includes(next)) return list;
  return [...list, next];
}

const LibraryValuePicker: React.FC<{
  label: string;
  options: string[];
  onChoose: (value: string) => void;
  onRemove: (value: string) => void;
  removeLabel: string;
  addPlaceholder: string;
}> = ({ label, options, onChoose, onRemove, removeLabel, addPlaceholder }) => {
  const [draft, setDraft] = useState('');

  const submitNew = () => {
    const next = draft.trim();
    if (!next) return;
    onChoose(next);
    setDraft('');
  };

  return (
    <details className="prompt-studio-picker">
      <summary>{label}</summary>
      <ul>
        {options.map(value => (
          <li key={value}>
            <button type="button" onClick={() => onChoose(value)}>
              {value}
            </button>
            <button
              type="button"
              className="btn-icon"
              aria-label={`${removeLabel}: ${value}`}
              title={removeLabel}
              onClick={() => onRemove(value)}
            >
              <TrashIcon size={14} />
            </button>
          </li>
        ))}
        <li className="prompt-studio-picker-add">
          <input
            value={draft}
            onChange={e => setDraft(e.target.value)}
            placeholder={addPlaceholder}
            aria-label={addPlaceholder}
            onKeyDown={event => {
              if (event.key !== 'Enter') return;
              event.preventDefault();
              submitNew();
            }}
          />
          <button type="button" className="btn-icon" onClick={submitNew} aria-label={addPlaceholder}>
            <PlusIcon size={14} />
          </button>
        </li>
      </ul>
    </details>
  );
};

export const PromptLibraryPanel: React.FC<PromptLibraryPanelProps> = ({
  uiLanguage,
  settings,
  incomingWriterDraft,
  onIncomingConsumed,
  onOpenTests
}) => {
  const t = translations[uiLanguage].promptStudio;
  const [prompts, setPrompts] = useState<LibraryPrompt[]>(() => loadPromptLibrary());
  const [versions, setVersions] = useState<PromptVersion[]>(() => loadPromptVersions());
  const [filter, setFilter] = useState<PromptLibraryFilter>(EMPTY_LIBRARY_FILTER);
  const [showFilters, setShowFilters] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(prompts[0]?.id || null);
  const [changeNote, setChangeNote] = useState('');
  const [diffFrom, setDiffFrom] = useState('');
  const [diffTo, setDiffTo] = useState('');
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [studio, setStudio] = useState(() => loadPromptStudioSettings());
  const [duplicateMode, setDuplicateMode] = useState<DuplicateMode>('skip');
  const [selectedStarter, setSelectedStarter] = useState<Record<string, boolean>>({});
  const [licenseOk, setLicenseOk] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const importDialogRef = useRef<HTMLDivElement>(null);

  useModalA11y(importOpen, () => setImportOpen(false), importDialogRef);

  const persist = (nextPrompts: LibraryPrompt[], nextVersions: PromptVersion[]) => {
    setPrompts(nextPrompts);
    setVersions(nextVersions);
    try {
      savePromptLibrary(nextPrompts);
      savePromptVersions(nextVersions);
      setError(null);
    } catch {
      setError(translations[uiLanguage].common.storageFull);
    }
  };

  useEffect(() => {
    if (!incomingWriterDraft?.result) return;
    const created = createPromptFromWriter(incomingWriterDraft);
    const nextPrompts = [created.prompt, ...loadPromptLibrary().filter(item => item.id !== created.prompt.id)];
    const nextVersions = [created.version, ...loadPromptVersions()];
    setPrompts(nextPrompts);
    setVersions(nextVersions);
    setSelectedId(created.prompt.id);
    try {
      savePromptLibrary(nextPrompts);
      savePromptVersions(nextVersions);
    } catch {
      /* quota */
    }
    onIncomingConsumed?.();
  }, [incomingWriterDraft, onIncomingConsumed]);

  const selected = prompts.find(item => item.id === selectedId) || null;
  const selectedVersions = selected ? versionsForPrompt(versions, selected.id) : [];
  const visible = filterPrompts(prompts, filter);

  const techniqueLabel = (id: PromptTechnique): string => {
    if (id === 'zero-shot') return t.techniqueZeroShot;
    if (id === 'few-shot') return t.techniqueFewShot;
    if (id === 'chain-of-thought') return t.techniqueCot;
    if (id === 'self-consistency') return t.techniqueSelfConsistency;
    if (id === 'prompt-chaining') return t.techniqueChaining;
    return t.techniqueAuto;
  };

  const patchSelected = (patch: Partial<LibraryPrompt>) => {
    if (!selected) return;
    const next = prompts.map(item =>
      item.id === selected.id
        ? { ...item, ...patch, updatedAt: new Date().toISOString() }
        : item
    );
    setPrompts(next);
    try {
      savePromptLibrary(next);
      setError(null);
    } catch {
      setError(translations[uiLanguage].common.storageFull);
    }
  };

  const saveSelected = () => {
    if (!selected) return;
    const stored = prompts.find(item => item.id === selected.id);
    if (!stored) return;
    const updated = updatePromptRecord(stored, versions, {
      title: stored.title,
      description: stored.description,
      content: stored.content,
      variables: stored.variables,
      tags: stored.tags,
      category: stored.category,
      language: stored.language,
      targetModel: stored.targetModel,
      technique: stored.technique,
      licenseNote: stored.licenseNote,
      favorite: stored.favorite
    }, changeNote);
    persist(
      prompts.map(item => (item.id === updated.prompt.id ? updated.prompt : item)),
      [updated.version, ...versions]
    );
    setChangeNote('');
  };

  const createNew = () => {
    const created = createPromptRecord({
      title: '',
      content: '',
      language: uiLanguage,
      targetModel: modelForProvider(settings),
      changeNote: t.newPrompt
    });
    persist([created.prompt, ...prompts], [created.version, ...versions]);
    setSelectedId(created.prompt.id);
  };

  const duplicateSelected = () => {
    if (!selected) return;
    const copy = duplicatePromptRecord(selected);
    persist([copy.prompt, ...prompts], [copy.version, ...versions]);
    setSelectedId(copy.prompt.id);
  };

  const deleteSelected = () => {
    if (!selected) return;
    if (!window.confirm(t.deleteConfirm)) return;
    persist(
      prompts.filter(item => item.id !== selected.id),
      versions.filter(item => item.promptId !== selected.id)
    );
    setSelectedId(prompts.find(item => item.id !== selected.id)?.id || null);
  };

  const toggleFavorite = (prompt: LibraryPrompt) => {
    persist(
      prompts.map(item => (item.id === prompt.id ? { ...item, favorite: !item.favorite } : item)),
      versions
    );
  };

  const rollbackTo = (versionId: string) => {
    if (!selected) return;
    if (!window.confirm(t.rollbackConfirm)) return;
    const rolled = rollbackPromptRecord(selected, versions, versionId);
    persist(
      prompts.map(item => (item.id === rolled.prompt.id ? rolled.prompt : item)),
      [rolled.version, ...versions]
    );
  };

  const markLabel = (label: 'draft' | 'production') => {
    if (!selected) return;
    persist(
      prompts.map(item =>
        item.id === selected.id ? setPromptLabel(item, label, item.currentVersionId) : item
      ),
      versions
    );
  };

  const copyContent = async () => {
    if (!selected?.content) return;
    try {
      await navigator.clipboard.writeText(selected.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setError(uiLanguage === 'en' ? 'Copy failed.' : 'Kopieren fehlgeschlagen.');
    }
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const mod = event.metaKey || event.ctrlKey;
      if (!mod) return;
      if (event.key.toLowerCase() === 's') {
        event.preventDefault();
        saveSelected();
      } else if (event.key.toLowerCase() === 'c' && event.shiftKey) {
        event.preventDefault();
        void copyContent();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const fromVersion = selectedVersions.find(item => item.id === diffFrom);
  const toVersion = selectedVersions.find(item => item.id === diffTo);
  const diff = fromVersion && toVersion ? diffLines(fromVersion.content, toVersion.content) : [];

  const selectOptions = (key: 'category' | 'tag' | 'technique' | 'targetModel' | 'language') => uniqueValues(prompts, key);
  const filtersActive = Boolean(
    filter.category || filter.tag || filter.technique || filter.language || filter.favoritesOnly
  );

  const importStarters = () => {
    const chosen = STARTER_PACKS.flatMap(pack => pack.prompts).filter(item => selectedStarter[item.id]);
    if (!chosen.length) return;
    const result = applyImport(prompts, versions, chosen.map(starterToInput), duplicateMode);
    persist(result.prompts, result.versions);
    setSelectedStarter({});
    setLicenseOk(false);
  };

  return (
    <div className="prompt-studio-library prompt-studio-grid">
      <div className="section-card">
        <div className="prompt-studio-list-toolbar">
          <div className="search-box">
            <SearchIcon size={14} />
            <input
              value={filter.query}
              onChange={e => setFilter({ ...filter, query: e.target.value })}
              placeholder={t.searchPlaceholder}
              aria-label={t.search}
            />
          </div>
          <button
            type="button"
            className={`btn-icon ${showFilters || filtersActive ? 'is-open' : ''}`}
            onClick={() => setShowFilters(value => !value)}
            aria-expanded={showFilters}
            title={t.showFilters}
            aria-label={t.showFilters}
          >
            <FilterIcon size={14} />
          </button>
        </div>
        <button type="button" className="btn-primary prompt-studio-list-new" onClick={createNew}>
          <PlusIcon size={14} />
          {t.newPrompt}
        </button>
        {showFilters && (
          <div className="prompt-studio-filters">
            <select value={filter.category} onChange={e => setFilter({ ...filter, category: e.target.value })} aria-label={t.filterCategory}>
              <option value="">{t.filterAll}</option>
              {selectOptions('category').map(value => (
                <option key={value} value={value}>{value}</option>
              ))}
            </select>
            <select value={filter.tag} onChange={e => setFilter({ ...filter, tag: e.target.value })} aria-label={t.filterTag}>
              <option value="">{t.filterAll}</option>
              {selectOptions('tag').map(value => (
                <option key={value} value={value}>{value}</option>
              ))}
            </select>
            <select value={filter.technique} onChange={e => setFilter({ ...filter, technique: e.target.value })} aria-label={t.filterTechnique}>
              <option value="">{t.filterAll}</option>
              {PROMPT_TECHNIQUES.map(value => (
                <option key={value} value={value}>{techniqueLabel(value)}</option>
              ))}
            </select>
            <select value={filter.language} onChange={e => setFilter({ ...filter, language: e.target.value })} aria-label={t.filterLanguage}>
              <option value="">{t.filterAll}</option>
              <option value="de">DE</option>
              <option value="en">EN</option>
            </select>
            <label className="prompt-studio-check">
              <input
                type="checkbox"
                checked={filter.favoritesOnly}
                onChange={e => setFilter({ ...filter, favoritesOnly: e.target.checked })}
              />
              {t.filterFavorites}
            </label>
          </div>
        )}
        <button type="button" className="prompt-studio-link" onClick={() => setImportOpen(true)}>
          {t.templatesImport}
        </button>
        {visible.length === 0 ? (
          <p className="dictation-empty" style={{ padding: 0 }}>{t.emptyLibrary}</p>
        ) : (
          <div className="prompt-studio-list">
            {visible.map(prompt => (
              <button
                key={prompt.id}
                type="button"
                className={`prompt-studio-list-item ${prompt.id === selectedId ? 'active' : ''}`}
                onClick={() => setSelectedId(prompt.id)}
              >
                <strong>{prompt.title || t.untitled}</strong>
                <span>{prompt.description || prompt.category || prompt.tags.join(', ')}</span>
                <div className="prompt-studio-meta">
                  {prompt.favorite ? <span className="prompt-studio-chip">{t.favorite}</span> : null}
                  {prompt.category ? <span className="prompt-studio-chip">{prompt.category}</span> : null}
                  <span className="prompt-studio-chip">{techniqueLabel(prompt.technique)}</span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {selected ? (
        <div className="prompt-studio-editor">
          {error && <p className="prompt-studio-error" role="alert">{error}</p>}
          <div className="section-card stack-form">
            <div className="prompt-studio-editor-head">
              <label className="prompt-studio-title-field">
                {t.fieldTitle}
                <input
                  value={selected.title}
                  onChange={e => patchSelected({ title: e.target.value })}
                  placeholder={t.newPrompt}
                />
              </label>
              <div className="prompt-studio-iconbar">
                <button type="button" className="btn-icon" onClick={duplicateSelected} title={t.duplicate} aria-label={t.duplicate}>
                  <DuplicateIcon size={16} />
                </button>
                <button
                  type="button"
                  className="btn-icon"
                  onClick={() => toggleFavorite(selected)}
                  title={selected.favorite ? t.unfavorite : t.favorite}
                  aria-label={selected.favorite ? t.unfavorite : t.favorite}
                >
                  <StarIcon size={16} filled={selected.favorite} />
                </button>
                <button type="button" className="btn-icon" onClick={deleteSelected} title={t.delete} aria-label={t.delete}>
                  <TrashIcon size={16} />
                </button>
              </div>
            </div>
            <label>
              {t.fieldContent}
              <textarea rows={12} value={selected.content} onChange={e => patchSelected({ content: e.target.value })} />
            </label>
            <div className="page-header-actions" style={{ justifyContent: 'flex-start' }}>
              <button type="button" className="btn-primary" onClick={saveSelected}>{t.save}</button>
              <button type="button" className="btn-secondary" onClick={() => void copyContent()}>
                <CopyIcon size={14} />
                {copied ? t.copied : t.copyPrompt}
              </button>
            </div>

            <details className="prompt-studio-details">
              <summary>{t.properties}</summary>
              <label>
                {t.fieldDescription}
                <input value={selected.description} onChange={e => patchSelected({ description: e.target.value })} />
              </label>
              <div className="prompt-studio-filters">
                <div>
                  {t.fieldTags}
                  <div className="prompt-studio-pickers">
                    {selected.tags.length > 0 && (
                      <div className="prompt-studio-meta" style={{ marginTop: 0 }}>
                        {selected.tags.map(tag => (
                          <button
                            key={tag}
                            type="button"
                            className="prompt-studio-chip prompt-studio-chip-btn"
                            onClick={() => patchSelected({ tags: selected.tags.filter(item => item !== tag) })}
                            aria-label={`${t.delete}: ${tag}`}
                          >
                            {tag}
                            <XIcon size={10} />
                          </button>
                        ))}
                      </div>
                    )}
                    <LibraryValuePicker
                      label={t.addTag}
                      options={selectOptions('tag')}
                      removeLabel={t.delete}
                      addPlaceholder={t.newTag}
                      onChoose={value => patchSelected({ tags: addUnique(selected.tags, value) })}
                      onRemove={tag => {
                        if (!window.confirm(t.removeOption(tag))) return;
                        persist(
                          prompts.map(item => ({
                            ...item,
                            tags: item.tags.filter(value => value !== tag)
                          })),
                          versions
                        );
                      }}
                    />
                  </div>
                </div>
                <div>
                  {t.fieldCategory}
                  <div className="prompt-studio-pickers">
                    <LibraryValuePicker
                      label={selected.category || t.chooseCategory}
                      options={selectOptions('category')}
                      removeLabel={t.delete}
                      addPlaceholder={t.newCategory}
                      onChoose={value => patchSelected({ category: value })}
                      onRemove={category => {
                        if (!window.confirm(t.removeOption(category))) return;
                        persist(
                          prompts.map(item =>
                            item.category === category ? { ...item, category: '' } : item
                          ),
                          versions
                        );
                      }}
                    />
                  </div>
                </div>
                <label>
                  {t.fieldLanguage}
                  <select
                    value={selected.language}
                    onChange={e => patchSelected({ language: e.target.value === 'en' ? 'en' : 'de' })}
                  >
                    <option value="de">DE</option>
                    <option value="en">EN</option>
                  </select>
                </label>
                <div className="prompt-studio-field">
                  <label>
                    <PromptTechniqueHelp uiLanguage={uiLanguage} includeAuto={false}>
                      <select
                        value={selected.technique}
                        aria-label={t.technique}
                        onChange={e =>
                          patchSelected({ technique: isPromptTechnique(e.target.value) ? e.target.value : 'zero-shot' })
                        }
                      >
                        {PROMPT_TECHNIQUES.map(id => (
                          <option key={id} value={id} title={techniqueHintText(t, id)}>{techniqueLabel(id)}</option>
                        ))}
                      </select>
                    </PromptTechniqueHelp>
                  </label>
                </div>
              </div>
              <label>
                {t.targetModel}
                <ModelField
                  settings={settings}
                  value={selected.targetModel || modelForProvider(settings)}
                  onChange={model => patchSelected({ targetModel: model })}
                  uiLanguage={uiLanguage}
                />
              </label>
              <label>
                {t.fieldLicense}
                <input value={selected.licenseNote} onChange={e => patchSelected({ licenseNote: e.target.value })} />
              </label>
              <p className="entry-meta">
                {t.fieldSource}: {selected.source === 'import' ? t.sourceImport : t.sourceOwn}
              </p>
              <label>
                {t.changeNote}
                <input
                  value={changeNote}
                  onChange={e => setChangeNote(e.target.value)}
                  placeholder={t.changeNotePlaceholder}
                />
              </label>
              <div className="page-header-actions" style={{ justifyContent: 'flex-start' }}>
                <button type="button" className="btn-secondary" onClick={() => markLabel('draft')}>{t.setDraft}</button>
                <button type="button" className="btn-secondary" onClick={() => markLabel('production')}>{t.setProduction}</button>
              </div>
              <p className="entry-meta">
                {t.labelDraft}: {selected.labels.draft || '—'} · {t.labelProduction}: {selected.labels.production || '—'}
              </p>
            </details>

            <details className="prompt-studio-details">
              <summary>{t.history}</summary>
              <h3 className="section-title">{t.versions}</h3>
              {selectedVersions.length === 0 ? (
                <p className="entry-meta">—</p>
              ) : (
                <ul className="prompt-studio-version-list">
                  {selectedVersions.map(version => (
                    <li key={version.id}>
                      <span>
                        v{version.version} · {version.changeNote || '—'} · {version.createdAt.slice(0, 16).replace('T', ' ')}
                        {selected.labels.production === version.id ? ` · ${t.labelProduction}` : ''}
                        {selected.labels.draft === version.id ? ` · ${t.labelDraft}` : ''}
                      </span>
                      <button type="button" className="btn-secondary" onClick={() => rollbackTo(version.id)}>
                        {t.rollback}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <h3 className="section-title">{t.diff}</h3>
              <div className="prompt-studio-filters">
                <label>
                  {t.diffFrom}
                  <select value={diffFrom} onChange={e => setDiffFrom(e.target.value)}>
                    <option value="">—</option>
                    {selectedVersions.map(version => (
                      <option key={version.id} value={version.id}>v{version.version}</option>
                    ))}
                  </select>
                </label>
                <label>
                  {t.diffTo}
                  <select value={diffTo} onChange={e => setDiffTo(e.target.value)}>
                    <option value="">—</option>
                    {selectedVersions.map(version => (
                      <option key={version.id} value={version.id}>v{version.version}</option>
                    ))}
                  </select>
                </label>
              </div>
              <PromptVersionDiff lines={diff} />
            </details>
          </div>

          <PromptPlayground
            uiLanguage={uiLanguage}
            settings={settings}
            prompt={selected}
            onSaveAsTest={(inputs, output) => {
              const created = createTestCase({
                promptId: selected.id,
                name: selected.title || t.newTestCase,
                inputs,
                expected: output
              });
              try {
                savePromptTests([created, ...loadPromptTests()]);
              } catch {
                setError(translations[uiLanguage].common.storageFull);
              }
              onOpenTests?.();
            }}
          />
        </div>
      ) : (
        <div className="section-card prompt-studio-empty">
          <p className="dictation-empty" style={{ padding: 0 }}>{t.noSelection}</p>
        </div>
      )}

      {importOpen && (
        <div className="modal-overlay" onClick={() => setImportOpen(false)}>
          <div
            className="modal-content modal-content-wide"
            ref={importDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="prompt-import-title"
            onClick={e => e.stopPropagation()}
          >
            <div className="modal-header">
              <h2 className="modal-title" id="prompt-import-title">{t.templatesImport}</h2>
              <button type="button" className="btn-icon" onClick={() => setImportOpen(false)} aria-label={t.close}>
                <XIcon size={16} />
              </button>
            </div>
            <div className="stack-form">
              <div className="page-header-actions" style={{ justifyContent: 'flex-start' }}>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => downloadTextFile('prompts.json', exportPromptsJson(prompts), 'application/json')}
                >
                  <DownloadIcon size={14} />
                  {t.exportJson}
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => downloadTextFile('prompts.csv', exportPromptsCsv(prompts), 'text/csv')}
                >
                  {t.exportCsv}
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => downloadTextFile('prompts.md', exportPromptsMarkdown(prompts), 'text/markdown')}
                >
                  {t.exportMd}
                </button>
                <button type="button" className="btn-secondary" onClick={() => fileRef.current?.click()}>
                  <UploadIcon size={14} />
                  {t.importFile}
                </button>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept=".json,.csv,.md,.markdown,text/csv,application/json,text/markdown"
                hidden
                onChange={async e => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  try {
                    const text = await file.text();
                    const incoming = parseImportFile(file.name, text);
                    const result = applyImport(prompts, versions, incoming, duplicateMode);
                    persist(result.prompts, result.versions);
                    if (result.skipped) setError(t.importDuplicates(result.skipped));
                  } catch (err) {
                    setError(err instanceof Error ? err.message : String(err));
                  }
                }}
              />
              <select
                aria-label={t.skipDuplicates}
                value={duplicateMode}
                onChange={e => setDuplicateMode(e.target.value === 'overwrite' ? 'overwrite' : 'skip')}
              >
                <option value="skip">{t.skipDuplicates}</option>
                <option value="overwrite">{t.overwriteDuplicates}</option>
              </select>
              <label className="prompt-studio-check">
                <input
                  type="checkbox"
                  checked={studio.starterPacksEnabled}
                  onChange={e => {
                    const next = { ...studio, starterPacksEnabled: e.target.checked };
                    setStudio(next);
                    try {
                      savePromptStudioSettings(next);
                    } catch {
                      /* quota */
                    }
                  }}
                />
                {t.starterPacksToggle}
              </label>
              {studio.starterPacksEnabled ? (
                <div className="prompt-studio-starters">
                  <h3 className="section-title">{t.starterPacks}</h3>
                  {STARTER_PACKS.map(pack => (
                    <details key={pack.id} className="prompt-studio-details">
                      <summary>{pack.title}</summary>
                      <div className="prompt-studio-license">
                        <p>{pack.license === 'cc0' ? t.licenseCc0 : t.licenseGpl}</p>
                        {pack.prompts.map(item => (
                          <label key={item.id} className="prompt-studio-check">
                            <input
                              type="checkbox"
                              checked={Boolean(selectedStarter[item.id])}
                              onChange={e => setSelectedStarter({ ...selectedStarter, [item.id]: e.target.checked })}
                            />
                            {item.title}
                          </label>
                        ))}
                      </div>
                    </details>
                  ))}
                  <label className="prompt-studio-check">
                    <input type="checkbox" checked={licenseOk} onChange={e => setLicenseOk(e.target.checked)} />
                    {t.licenseAccept}
                  </label>
                  <button type="button" className="btn-secondary" disabled={!licenseOk} onClick={importStarters}>
                    {t.importSelected}
                  </button>
                </div>
              ) : (
                <p className="entry-meta">{t.starterPacksDisabled}</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
