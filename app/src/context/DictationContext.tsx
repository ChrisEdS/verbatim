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
  computeStreak,
  countWords,
  loadDictationStyle,
  loadDictations,
  loadDictionary,
  loadScratchNotes,
  loadSnippets,
  newId,
  saveDictationStyle,
  saveDictations,
  saveDictionary,
  saveScratchNotes,
  saveSnippets
} from '../services/dictation';
import { deleteDictationAudio, saveDictationAudio } from '../services/dictationAudio';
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
        apiKey: settings.geminiApiKey || '',
        model: settings.geminiModel,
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
  }, [dictionary, snippets, style, uiLanguage, settings.geminiApiKey, settings.geminiModel]);

  const persistDictation = useCallback(async (rawText: string, blob: Blob | null) => {
    const displayText = await polishText(rawText);

    const id = newId('dict');
    const audioKey = blob && blob.size > 0 ? `audio-${id}` : undefined;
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
      displayText: displayText || rawText,
      audioKey
    };
    setDictations(prev => [entry, ...prev]);

    if (modeRef.current === 'insert' && (displayText || rawText)) {
      insertAtFocusedField(displayText || rawText, insertTargetRef.current);
    }
    insertTargetRef.current = null;
  }, [polishText]);

  const stopRecording = useCallback(() => {
    if (!isRecordingRef.current) return;
    isRecordingRef.current = false;
    setIsRecording(false);

    const recorder = mediaRecorderRef.current;

    const finish = (blob: Blob | null) => {
      const text = liveTextRef.current.trim();
      mediaRecorderRef.current = null;
      chunksRef.current = [];
      if (text) {
        void persistDictation(text, blob);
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
      const { recorder, mimeType } = createRecorder(stream, chunk => {
        if (chunk.size > 0) chunksRef.current.push(chunk);
      });
      mimeRef.current = mimeType;
      mediaRecorderRef.current = recorder;
      recognitionRef.current = startSpeechRecognition({
        lang: uiLanguage,
        onResult: cleanText => {
          liveTextRef.current = cleanText;
          setLiveText(cleanText);
        },
        onError: err => console.warn('SpeechRecognition error:', err)
      });

      isRecordingRef.current = true;
      setIsRecording(true);
      if (!recordingConsentRef.current) {
        recordingConsentRef.current = true;
        onRecordingConsentChange?.(true);
      }
    } catch (err) {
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
  }, [uiLanguage, onRecordingConsentChange, stopRecording]);

  useEffect(() => {
    if (!isRecording) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = translations[uiLanguage].common.recordingLeaveWarning;
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isRecording, uiLanguage]);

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
