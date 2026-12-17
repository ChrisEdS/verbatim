import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppSettings,
  Dictation,
  DictationStyleSettings,
  DictionaryEntry,
  ScratchNote,
  Snippet,
  UiLanguage
} from '../types';
import {
  applyLocalCleanup,
  clearDictationDraftMeta,
  computeStreak,
  countWords,
  DICTATION_DRAFT_AUDIO_KEY,
  loadDictationDraftMeta,
  loadDictationStyle,
  loadDictations,
  loadDictionary,
  loadScratchNotes,
  loadSnippets,
  newId,
  saveDictationDraftMeta,
  saveDictationStyle,
  saveDictations,
  saveDictionary,
  saveScratchNotes,
  saveSnippets
} from '../services/dictation';
import { deleteDictationAudio, loadDictationAudio, saveDictationAudio } from '../services/dictationAudio';
import { polishDictationWithGemini } from '../services/gemini';
import {
  createRecorder,
  micAccessErrorMessage,
  openMicStream,
  startSpeechRecognition,
  stopRecorderWithBlob,
  stopTracks,
  type SpeechHandle
} from '../services/mediaCapture';
import { translations } from '../data/translations';

type RecordMode = 'history' | 'insert';

interface DictationContextValue {
  dictations: Dictation[];
  dictionary: DictionaryEntry[];
  snippets: Snippet[];
  style: DictationStyleSettings;
  scratchNotes: ScratchNote[];
  isRecording: boolean;
  isStarting: boolean;
  isPolishing: boolean;
  liveText: string;
  totalWords: number;
  streak: number;
  addDictionaryEntry: (word: string, misspelling?: string) => void;
  removeDictionaryEntry: (id: string) => void;
  addSnippet: (trigger: string, expansion: string) => void;
  updateSnippet: (id: string, trigger: string, expansion: string) => void;
  removeSnippet: (id: string) => void;
  updateStyle: (patch: Partial<DictationStyleSettings>) => void;
  polishText: (rawText: string) => Promise<string>;
  upsertScratchNote: (note: ScratchNote) => void;
  addScratchNote: () => ScratchNote;
  removeScratchNote: (id: string) => void;
  removeDictation: (id: string) => void;
  undoDictation: (id: string) => void;
  startRecording: (mode?: RecordMode) => void;
  stopRecording: () => void;
  micError: string | null;
}

const DictationContext = createContext<DictationContextValue | null>(null);

function insertAtFocusedField(text: string, target?: EventTarget | null): boolean {
  const el = target instanceof HTMLElement ? target : document.activeElement;
  if (!el || !(el instanceof HTMLElement)) return false;

  if (
    (el instanceof HTMLTextAreaElement) ||
    (el instanceof HTMLInputElement && /text|search|url|email|password/.test(el.type || 'text'))
  ) {
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? el.value.length;
    const next = el.value.slice(0, start) + text + el.value.slice(end);
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const desc = Object.getOwnPropertyDescriptor(proto, 'value');
    desc?.set?.call(el, next);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    const pos = start + text.length;
    el.setSelectionRange(pos, pos);
    return true;
  }

  if (el.isContentEditable) {
    document.execCommand('insertText', false, text);
    return true;
  }
  return false;
}

export const DictationProvider: React.FC<{
  children: React.ReactNode;
  settings: AppSettings;
  uiLanguage: UiLanguage;
  recordingConsent: boolean;
  onRecordingConsentChange?: (value: boolean) => void;
}> = ({ children, settings, uiLanguage, recordingConsent, onRecordingConsentChange }) => {
  const [dictations, setDictations] = useState<Dictation[]>(() => loadDictations());
  const [dictionary, setDictionary] = useState<DictionaryEntry[]>(() => loadDictionary());
  const [snippets, setSnippets] = useState<Snippet[]>(() => loadSnippets());
  const [style, setStyle] = useState<DictationStyleSettings>(() => loadDictationStyle());
  const [scratchNotes, setScratchNotes] = useState<ScratchNote[]>(() => loadScratchNotes());
  const [isRecording, setIsRecording] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [isPolishing, setIsPolishing] = useState(false);
  const [liveText, setLiveText] = useState('');
  const [micError, setMicError] = useState<string | null>(null);

  const recordingConsentRef = useRef(recordingConsent);
  recordingConsentRef.current = recordingConsent;
  const isRecordingRef = useRef(false);
  const isStartingRef = useRef(false);
  const modeRef = useRef<RecordMode>('history');
  const liveTextRef = useRef('');
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<SpeechHandle | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const mimeRef = useRef('audio/webm');
  const insertTargetRef = useRef<EventTarget | null>(null);
  const draftIdRef = useRef('');
  const dictationsRef = useRef(dictations);
  dictationsRef.current = dictations;

  const upsertDictation = useCallback((entry: Dictation) => {
    const prev = dictationsRef.current;
    const next = prev.some(item => item.id === entry.id)
      ? prev.map(item => (item.id === entry.id ? { ...item, ...entry, createdAt: item.createdAt } : item))
      : [entry, ...prev];
    dictationsRef.current = next;
    setDictations(next);
    try {
      saveDictations(next);
    } catch (err) {
      console.error(err);
    }
  }, []);

  const checkpointDictation = useCallback(() => {
    const id = draftIdRef.current;
    if (!id || !isRecordingRef.current) return;
    const blob = chunksRef.current.length
      ? new Blob(chunksRef.current, { type: mimeRef.current || 'audio/webm' })
      : null;
    try {
      saveDictationDraftMeta({
        id,
        rawText: liveTextRef.current,
        mimeType: mimeRef.current || blob?.type || 'audio/webm',
        bytes: blob?.size || 0,
        savedAt: Date.now()
      });
    } catch (err) {
      console.warn('Dictation draft meta failed', err);
    }
    if (blob && blob.size > 0) {
      void saveDictationAudio(DICTATION_DRAFT_AUDIO_KEY, blob).catch(err => {
        console.warn('Dictation draft audio failed', err);
      });
    }
  }, []);

  useEffect(() => {
    try { saveDictations(dictations); } catch (err) { console.error(err); }
  }, [dictations]);
  useEffect(() => {
    try { saveDictionary(dictionary); } catch (err) { console.error(err); }
  }, [dictionary]);
  useEffect(() => {
    try { saveSnippets(snippets); } catch (err) { console.error(err); }
  }, [snippets]);
  useEffect(() => {
    try { saveDictationStyle(style); } catch (err) { console.error(err); }
  }, [style]);
  useEffect(() => {
    try { saveScratchNotes(scratchNotes); } catch (err) { console.error(err); }
  }, [scratchNotes]);

  const polishText = useCallback(async (rawText: string) => {
    const cleaned = applyLocalCleanup(rawText, {
      dictionary,
      snippets,
      style,
      language: uiLanguage
    });
    if (!cleaned || style.cleanup === 'none') return cleaned;
    setIsPolishing(true);
    try {
      return await polishDictationWithGemini({
        settings,
        language: uiLanguage,
        text: cleaned,
        tone: style.tone,
        cleanup: style.cleanup
      });
    } catch {
      return cleaned;
    } finally {
      setIsPolishing(false);
    }
  }, [dictionary, snippets, style, uiLanguage, settings]);

  const persistDictation = useCallback(async (rawText: string, blob: Blob | null, id: string) => {
    const audioKey = blob && blob.size > 0 ? `audio-${id}` : undefined;
    if (!rawText.trim() && !audioKey) {
      clearDictationDraftMeta();
      return;
    }
    if (audioKey && blob) {
      try {
        await saveDictationAudio(audioKey, blob);
      } catch (err) {
        console.warn('Could not store dictation audio', err);
      }
    }

    const entry: Dictation = {
      id,
      createdAt: new Date().toISOString(),
      rawText,
      displayText: rawText,
      audioKey
    };
    upsertDictation(entry);
    clearDictationDraftMeta();
    try {
      await deleteDictationAudio(DICTATION_DRAFT_AUDIO_KEY);
    } catch {
      /* the copied audio is already on the dictation */
    }

    if (!rawText.trim()) return;
    const displayText = await polishText(rawText);
    const shown = displayText || rawText;
    if (shown !== rawText) upsertDictation({ ...entry, displayText: shown });
    if (modeRef.current === 'insert' && shown.trim()) {
      insertAtFocusedField(shown, insertTargetRef.current);
    }
    insertTargetRef.current = null;
  }, [polishText, upsertDictation]);

  const stopRecording = useCallback(() => {
    if (!isRecordingRef.current) return;
    isRecordingRef.current = false;
    setIsRecording(false);

    const recorder = mediaRecorderRef.current;

    const finish = (blob: Blob | null) => {
      const text = liveTextRef.current.trim();
      const id = draftIdRef.current || newId('dict');
      mediaRecorderRef.current = null;
      chunksRef.current = [];
      draftIdRef.current = '';
      if (text || (blob && blob.size > 0)) {
        void persistDictation(text, blob, id);
      } else {
        clearDictationDraftMeta();
      }
      setLiveText('');
      liveTextRef.current = '';
    };

    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }

    stopTracks(mediaStreamRef.current);
    mediaStreamRef.current = null;

    if (recorder && recorder.state !== 'inactive') {
      void stopRecorderWithBlob(recorder, chunksRef.current, mimeRef.current).then(finish);
    } else {
      finish(chunksRef.current.length ? new Blob(chunksRef.current, { type: mimeRef.current }) : null);
    }
  }, [persistDictation]);

  const startRecording = useCallback(async (mode: RecordMode = 'history') => {
    if (isRecordingRef.current || isStartingRef.current) return;
    isStartingRef.current = true;
    setIsStarting(true);
    const tc = translations[uiLanguage].common;
    modeRef.current = mode;
    insertTargetRef.current = document.activeElement;
    setMicError(null);
    setLiveText('');
    liveTextRef.current = '';
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    try {
      const stream = await openMicStream(() => {
        setMicError(tc.micDeviceLost);
        stopRecording();
      });
      mediaStreamRef.current = stream;
      chunksRef.current = [];
      draftIdRef.current = newId('dict');
      isRecordingRef.current = true;
      const { recorder, mimeType } = createRecorder(stream, chunk => {
        if (chunk.size > 0) {
          chunksRef.current.push(chunk);
          checkpointDictation();
        }
      });
      mimeRef.current = mimeType;
      mediaRecorderRef.current = recorder;
      checkpointDictation();
      recognitionRef.current = startSpeechRecognition({
        lang: uiLanguage,
        onResult: cleanText => {
          liveTextRef.current = cleanText;
          setLiveText(cleanText);
          checkpointDictation();
        },
        onError: err => console.warn('SpeechRecognition error:', err)
      });

      setIsRecording(true);
      if (!recordingConsentRef.current) {
        recordingConsentRef.current = true;
        onRecordingConsentChange?.(true);
      }
    } catch (err) {
      isRecordingRef.current = false;
      draftIdRef.current = '';
      recognitionRef.current?.stop();
      recognitionRef.current = null;
      stopTracks(mediaStreamRef.current);
      mediaStreamRef.current = null;
      console.error('Microphone error:', err);
      setMicError(micAccessErrorMessage(err, uiLanguage));
    } finally {
      isStartingRef.current = false;
      setIsStarting(false);
    }
  }, [uiLanguage, onRecordingConsentChange, stopRecording, checkpointDictation]);

  useEffect(() => {
    if (!isRecording) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      checkpointDictation();
      event.preventDefault();
      event.returnValue = translations[uiLanguage].common.recordingLeaveWarning;
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isRecording, uiLanguage, checkpointDictation]);

  useEffect(() => {
    let cancelled = false;
    const meta = loadDictationDraftMeta();
    if (!meta || (!meta.rawText.trim() && meta.bytes <= 0)) return;
    void (async () => {
      const blob = meta.bytes > 0 ? await loadDictationAudio(DICTATION_DRAFT_AUDIO_KEY) : null;
      if (cancelled || isRecordingRef.current) return;
      await persistDictation(meta.rawText, blob, meta.id);
    })();
    return () => {
      cancelled = true;
    };
  }, [persistDictation]);

  useEffect(() => {
    const isPtt = (event: KeyboardEvent) => {
      if (event.key === 'Fn' || event.code === 'Fn' || event.code === 'FnLock') return true;
      return event.ctrlKey && event.shiftKey && (event.code === 'Space' || event.key === ' ');
    };

    const onDown = (event: KeyboardEvent) => {
      if (!isPtt(event) || event.repeat) return;
      event.preventDefault();
      const active = document.activeElement;
      const editable =
        active instanceof HTMLTextAreaElement ||
        active instanceof HTMLInputElement ||
        (active instanceof HTMLElement && active.isContentEditable);
      void startRecording(editable ? 'insert' : 'history');
    };

    const onUp = (event: KeyboardEvent) => {
      if (!isPtt(event)) return;
      event.preventDefault();
      stopRecording();
    };

    window.addEventListener('keydown', onDown, true);
    window.addEventListener('keyup', onUp, true);
    return () => {
      window.removeEventListener('keydown', onDown, true);
      window.removeEventListener('keyup', onUp, true);
    };
  }, [startRecording, stopRecording]);

  const stopRecordingRef = useRef(stopRecording);
  stopRecordingRef.current = stopRecording;
  useEffect(() => () => stopRecordingRef.current(), []);

  const addDictionaryEntry = (word: string, misspelling?: string) => {
    const trimmed = word.trim();
    if (!trimmed) return;
    const now = new Date().toISOString();
    setDictionary(prev => [
      {
        id: newId('word'),
        word: trimmed,
        misspelling: misspelling?.trim() || undefined,
        createdAt: now,
        updatedAt: now
      },
      ...prev
    ]);
  };

  const removeDictionaryEntry = (id: string) => {
    setDictionary(prev => prev.filter(item => item.id !== id));
  };

  const addSnippet = (trigger: string, expansion: string) => {
    const t = trigger.trim();
    const e = expansion.trim();
    if (!t || !e) return;
    const now = new Date().toISOString();
    setSnippets(prev => [
      { id: newId('snip'), trigger: t, expansion, createdAt: now, updatedAt: now },
      ...prev
    ]);
  };

  const updateSnippet = (id: string, trigger: string, expansion: string) => {
    const nextTrigger = trigger.trim();
    const nextExpansion = expansion.trim();
    if (!nextTrigger || !nextExpansion) return;
    const now = new Date().toISOString();
    setSnippets(prev => prev.map(item => (
      item.id === id
        ? { ...item, trigger: nextTrigger, expansion: nextExpansion, updatedAt: now }
        : item
    )));
  };

  const removeSnippet = (id: string) => {
    setSnippets(prev => prev.filter(item => item.id !== id));
  };

  const updateStyle = (patch: Partial<DictationStyleSettings>) => {
    setStyle(prev => ({ ...prev, ...patch }));
  };

  const upsertScratchNote = (note: ScratchNote) => {
    setScratchNotes(prev => {
      const exists = prev.some(n => n.id === note.id);
      return exists ? prev.map(n => (n.id === note.id ? note : n)) : [note, ...prev];
    });
  };

  const addScratchNote = () => {
    const note: ScratchNote = {
      id: newId('note'),
      title: '',
      body: '',
      updatedAt: new Date().toISOString()
    };
    setScratchNotes(prev => [note, ...prev]);
    return note;
  };

  const removeScratchNote = (id: string) => {
    setScratchNotes(prev => prev.filter(n => n.id !== id));
  };

  const removeDictation = (id: string) => {
    setDictations(prev => {
      const found = prev.find(d => d.id === id);
      if (found?.audioKey) void deleteDictationAudio(found.audioKey);
      return prev.filter(d => d.id !== id);
    });
  };

  const undoDictation = (id: string) => {
    setDictations(prev =>
      prev.map(d => (d.id === id ? { ...d, displayText: d.rawText, undone: true } : d))
    );
  };

  const totalWords = useMemo(
    () => dictations.reduce((sum, d) => sum + countWords(d.displayText || d.rawText), 0),
    [dictations]
  );
  const streak = useMemo(() => computeStreak(dictations), [dictations]);

  const value: DictationContextValue = {
    dictations,
    dictionary,
    snippets,
    style,
    scratchNotes,
    isRecording,
    isStarting,
    isPolishing,
    liveText,
    totalWords,
    streak,
    addDictionaryEntry,
    removeDictionaryEntry,
    addSnippet,
    updateSnippet,
    removeSnippet,
    updateStyle,
    polishText,
    upsertScratchNote,
    addScratchNote,
    removeScratchNote,
    removeDictation,
    undoDictation,
    startRecording,
    stopRecording,
    micError
  };

  return <DictationContext.Provider value={value}>{children}</DictationContext.Provider>;
};

export function useDictation() {
  const ctx = useContext(DictationContext);
  if (!ctx) throw new Error('useDictation must be used within DictationProvider');
  return ctx;
}
