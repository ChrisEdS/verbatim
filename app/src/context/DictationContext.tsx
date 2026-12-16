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
  DEFAULT_DICTATION_STYLE,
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

type RecordMode = 'history' | 'insert';

interface DictationContextValue {
  dictations: Dictation[];
  dictionary: DictionaryEntry[];
  snippets: Snippet[];
  style: DictationStyleSettings;
  scratchNotes: ScratchNote[];
  isRecording: boolean;
  isPolishing: boolean;
  liveText: string;
  totalWords: number;
  streak: number;
  addDictionaryEntry: (word: string, misspelling?: string) => void;
  removeDictionaryEntry: (id: string) => void;
  addSnippet: (trigger: string, expansion: string) => void;
  removeSnippet: (id: string) => void;
  updateStyle: (patch: Partial<DictationStyleSettings>) => void;
  upsertScratchNote: (note: ScratchNote) => void;
  addScratchNote: () => ScratchNote;
  removeScratchNote: (id: string) => void;
  removeDictation: (id: string) => void;
  undoDictation: (id: string) => void;
  startRecording: (mode?: RecordMode) => void;
  stopRecording: () => void;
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
}> = ({ children, settings, uiLanguage }) => {
  const [dictations, setDictations] = useState<Dictation[]>(() => loadDictations());
  const [dictionary, setDictionary] = useState<DictionaryEntry[]>(() => loadDictionary());
  const [snippets, setSnippets] = useState<Snippet[]>(() => loadSnippets());
  const [style, setStyle] = useState<DictationStyleSettings>(() => loadDictationStyle());
  const [scratchNotes, setScratchNotes] = useState<ScratchNote[]>(() => loadScratchNotes());
  const [isRecording, setIsRecording] = useState(false);
  const [isPolishing, setIsPolishing] = useState(false);
  const [liveText, setLiveText] = useState('');

  const isRecordingRef = useRef(false);
  const modeRef = useRef<RecordMode>('history');
  const liveTextRef = useRef('');
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<{ stop: () => void; abort?: () => void } | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const mimeRef = useRef('audio/webm');
  const insertTargetRef = useRef<EventTarget | null>(null);

  useEffect(() => saveDictations(dictations), [dictations]);
  useEffect(() => saveDictionary(dictionary), [dictionary]);
  useEffect(() => saveSnippets(snippets), [snippets]);
  useEffect(() => saveDictationStyle(style), [style]);
  useEffect(() => saveScratchNotes(scratchNotes), [scratchNotes]);

  const persistDictation = useCallback(async (rawText: string, blob: Blob | null) => {
    const cleaned = applyLocalCleanup(rawText, {
      dictionary,
      snippets,
      style,
      language: uiLanguage
    });
    let displayText = cleaned;
    if (style.cleanup !== 'none' && cleaned) {
      setIsPolishing(true);
      try {
        displayText = await polishDictationWithGemini({
          apiKey: settings.geminiApiKey || '',
          model: settings.geminiModel,
          language: uiLanguage,
          text: cleaned,
          tone: style.tone,
          cleanup: style.cleanup
        });
      } catch {
        displayText = cleaned;
      } finally {
        setIsPolishing(false);
      }
    }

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
  }, [dictionary, snippets, style, uiLanguage, settings.geminiApiKey, settings.geminiModel]);

  const stopRecording = useCallback(() => {
    if (!isRecordingRef.current) return;
    isRecordingRef.current = false;
    setIsRecording(false);

    const recorder = mediaRecorderRef.current;
    const finish = () => {
      const blob = chunksRef.current.length
        ? new Blob(chunksRef.current, { type: mimeRef.current })
        : null;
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
      try {
        recognitionRef.current.stop();
      } catch {
        recognitionRef.current.abort?.();
      }
      recognitionRef.current = null;
    }

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(t => t.stop());
      mediaStreamRef.current = null;
    }

    if (recorder && recorder.state !== 'inactive') {
      recorder.onstop = finish;
      recorder.stop();
    } else {
      finish();
    }
  }, [persistDictation]);

  const startRecording = useCallback(async (mode: RecordMode = 'history') => {
    if (isRecordingRef.current) return;
    modeRef.current = mode;
    insertTargetRef.current = document.activeElement;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';
      mimeRef.current = mimeType || 'audio/webm';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = event => {
        if (event.data && event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.start(250);
      mediaRecorderRef.current = recorder;

      const SpeechRecognition = (window as unknown as {
        SpeechRecognition?: new () => {
          continuous: boolean;
          interimResults: boolean;
          lang: string;
          onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
          onerror: ((err: unknown) => void) | null;
          start: () => void;
          stop: () => void;
          abort: () => void;
        };
        webkitSpeechRecognition?: new () => {
          continuous: boolean;
          interimResults: boolean;
          lang: string;
          onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
          onerror: ((err: unknown) => void) | null;
          start: () => void;
          stop: () => void;
          abort: () => void;
        };
      }).SpeechRecognition || (window as unknown as { webkitSpeechRecognition?: new () => any }).webkitSpeechRecognition;

      if (SpeechRecognition) {
        const recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = uiLanguage === 'de' ? 'de-DE' : 'en-US';
        recognition.onresult = event => {
          let fullText = '';
          for (let i = 0; i < event.results.length; i++) {
            fullText += event.results[i][0].transcript + ' ';
          }
          const cleanText = fullText.trim();
          liveTextRef.current = cleanText;
          setLiveText(cleanText);
        };
        recognition.onerror = err => console.warn('SpeechRecognition error:', err);
        recognition.start();
        recognitionRef.current = recognition;
      }

      isRecordingRef.current = true;
      setIsRecording(true);
      setLiveText('');
      liveTextRef.current = '';
    } catch (err) {
      console.error('Microphone error:', err);
    }
  }, [uiLanguage]);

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

  useEffect(() => () => stopRecording(), [stopRecording]);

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
    isPolishing,
    liveText,
    totalWords,
    streak,
    addDictionaryEntry,
    removeDictionaryEntry,
    addSnippet,
    removeSnippet,
    updateStyle,
    upsertScratchNote,
    addScratchNote,
    removeScratchNote,
    removeDictation,
    undoDictation,
    startRecording,
    stopRecording
  };

  return <DictationContext.Provider value={value}>{children}</DictationContext.Provider>;
};

export function useDictation() {
  const ctx = useContext(DictationContext);
  if (!ctx) throw new Error('useDictation must be used within DictationProvider');
  return ctx;
}
