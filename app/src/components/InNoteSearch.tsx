import React from 'react';
import { SearchIcon } from './Icons';
import { TextMatch } from '../services/textSearch';
import { InNoteSearchState } from '../hooks/useInNoteSearch';

interface InNoteSearchBarProps {
  search: InNoteSearchState;
  placeholder: string;
}

export const InNoteSearchBar: React.FC<InNoteSearchBarProps> = ({ search, placeholder }) => {
  if (!search.open) {
    return (
      <button
        type="button"
        className="btn-icon in-note-search-toggle"
        onClick={search.openSearch}
        title={placeholder}
        aria-label={placeholder}
      >
        <SearchIcon size={16} />
      </button>
    );
  }

  const ready = search.query.trim().length >= 2;
  const count = ready
    ? `${search.matches.length ? search.activeIndex + 1 : 0}/${search.matches.length}`
    : '';

  return (
    <div className="in-note-search" role="search">
      <SearchIcon size={14} />
      <input
        ref={search.inputRef}
        type="text"
        size={1}
        autoComplete="off"
        value={search.query}
        onChange={e => search.setQuery(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
      />
      <span className="in-note-search-count" aria-live="polite">{count}</span>
      <button
        type="button"
        className="btn-icon"
        onClick={search.goPrev}
        disabled={!search.matches.length}
        aria-label="Previous match"
      >
        ▲
      </button>
      <button
        type="button"
        className="btn-icon"
        onClick={search.goNext}
        disabled={!search.matches.length}
        aria-label="Next match"
      >
        ▼
      </button>
      <button type="button" className="btn-icon" onClick={search.closeSearch} aria-label="Close search">
        ✕
      </button>
    </div>
  );
};

interface HighlightedTextProps {
  text: string;
  sourceIndex: number;
  matches: TextMatch[];
  activeIndex: number;
}

export const HighlightedText: React.FC<HighlightedTextProps> = ({
  text,
  sourceIndex,
  matches,
  activeIndex
}) => {
  const local = matches
    .map((match, globalIndex) => ({ ...match, globalIndex }))
    .filter(match => match.sourceIndex === sourceIndex);

  if (local.length === 0) return <>{text}</>;

  const parts: React.ReactNode[] = [];
  let cursor = 0;
  local.forEach(match => {
    if (match.start < cursor) return;
    if (match.start > cursor) parts.push(text.slice(cursor, match.start));
    const isActive = match.globalIndex === activeIndex;
    parts.push(
      <mark
        key={match.globalIndex}
        className={isActive ? 'search-hit search-hit-active' : 'search-hit'}
        data-search-hit={match.globalIndex}
      >
        {text.slice(match.start, match.end)}
      </mark>
    );
    cursor = match.end;
  });
  if (cursor < text.length) parts.push(text.slice(cursor));
  return <>{parts}</>;
};
