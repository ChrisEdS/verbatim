import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { findTextMatches } from '../services/textSearch';

interface UseInNoteSearchOptions {
  enabled: boolean;
  sources: string[];
  snapshotOnOpen?: boolean;
}

export function useInNoteSearch({ enabled, sources, snapshotOnOpen = false }: UseInNoteSearchOptions) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [frozenSources, setFrozenSources] = useState<string[] | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const sourcesRef = useRef(sources);
  sourcesRef.current = sources;

  const searchSources = snapshotOnOpen && frozenSources ? frozenSources : sources;
  const matches = useMemo(() => findTextMatches(searchSources, query), [searchSources, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (activeIndex >= matches.length && matches.length > 0) {
      setActiveIndex(0);
    }
  }, [matches.length, activeIndex]);

  const openSearch = useCallback(() => {
    setOpen(true);
    if (snapshotOnOpen) setFrozenSources([...sourcesRef.current]);
    window.requestAnimationFrame(() => inputRef.current?.focus());
  }, [snapshotOnOpen]);

  const closeSearch = useCallback(() => {
    setOpen(false);
    setQuery('');
    setActiveIndex(0);
    setFrozenSources(null);
  }, []);

  const goNext = useCallback(() => {
    if (!matches.length) return;
    setActiveIndex(i => (i + 1) % matches.length);
  }, [matches.length]);

  const goPrev = useCallback(() => {
    if (!matches.length) return;
    setActiveIndex(i => (i - 1 + matches.length) % matches.length);
  }, [matches.length]);

  const handleQueryChange = useCallback((value: string) => {
    if (snapshotOnOpen && value.trim() === '') {
      setFrozenSources([...sourcesRef.current]);
    }
    setQuery(value);
  }, [snapshotOnOpen]);

  useEffect(() => {
    if (!enabled) return;

    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      const isField = tag === 'INPUT' || tag === 'TEXTAREA' || Boolean(target?.isContentEditable);
      const inSearch = target === inputRef.current;

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        openSearch();
        return;
      }

      if (!isField && event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey) {
        event.preventDefault();
        openSearch();
        return;
      }

      if (event.key === 'Escape' && open) {
        event.preventDefault();
        closeSearch();
        return;
      }

      if (!inSearch) return;

      if (event.key === 'Enter' || event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        if (event.key === 'ArrowUp' || (event.key === 'Enter' && event.shiftKey)) {
          goPrev();
        } else {
          goNext();
        }
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled, open, openSearch, closeSearch, goNext, goPrev]);

  useEffect(() => {
    if (!open || matches.length === 0) return;
    const el = document.querySelector(`[data-search-hit="${activeIndex}"]`);
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [activeIndex, open, matches.length, query]);

  useEffect(() => {
    if (!enabled && open) closeSearch();
  }, [enabled, open, closeSearch]);

  return {
    open,
    openSearch,
    closeSearch,
    query,
    setQuery: handleQueryChange,
    matches,
    activeIndex,
    goNext,
    goPrev,
    inputRef
  };
}

export type InNoteSearchState = ReturnType<typeof useInNoteSearch>;
