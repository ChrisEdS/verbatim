import React, { useMemo, useState } from 'react';
import { UiLanguage } from '../types';
import { translations } from '../data/translations';
import { useDictation } from '../context/DictationContext';
import { formatDictationTime, isSameLocalDay, VOICE_PROFILE_GOAL } from '../services/dictation';
import { loadDictationAudio } from '../services/dictationAudio';
import {
  CopyIcon,
  MicIcon,
  PlayIcon,
  SearchIcon,
  TrashIcon,
  UndoIcon
} from './Icons';

interface DictationHomeProps {
  uiLanguage: UiLanguage;
  userName?: string;
  recordingConsent?: boolean;
  onRecordingConsentChange?: (value: boolean) => void;
}

export const DictationHome: React.FC<DictationHomeProps> = ({
  uiLanguage,
  userName,
  recordingConsent = false,
  onRecordingConsentChange
}) => {
  const t = translations[uiLanguage].dictation;
  const tc = translations[uiLanguage].common;
  const {
    dictations,
    scratchNotes,
    isRecording,
    isPolishing,
    liveText,
    totalWords,
    streak,
    startRecording,
    stopRecording,
    removeDictation,
    undoDictation,
    micError
  } = useDictation();
  const [tab, setTab] = useState<'today' | 'past'>('today');
  const [query, setQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);

  const greeting = userName ? t.greetingNamed(userName.split(' ')[0]) : t.greeting;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return dictations.filter(d => {
      const inTab = tab === 'today' ? isSameLocalDay(d.createdAt) : !isSameLocalDay(d.createdAt);
      if (!inTab) return false;
      if (!q) return true;
      return (d.displayText || d.rawText).toLowerCase().includes(q);
    });
  }, [dictations, tab, query]);

  const copyText = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(current => (current === id ? null : current)), 1400);
  };

  const playAudio = async (id: string, audioKey?: string) => {
    if (!audioKey) return;
    if (playingId === id) {
      audioRef.current?.pause();
      setPlayingId(null);
      return;
    }
    const blob = await loadDictationAudio(audioKey);
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    if (audioRef.current) {
      audioRef.current.pause();
      URL.revokeObjectURL(audioRef.current.src);
    }
    const audio = new Audio(url);
    audioRef.current = audio;
    audio.onended = () => setPlayingId(null);
    await audio.play();
    setPlayingId(id);
  };

  const progress = Math.min(100, Math.round((totalWords / VOICE_PROFILE_GOAL) * 100));

  return (
    <div className="hub-page">
      <div className="hub-main">
        <h1 className="hub-greeting">{greeting}</h1>

        {micError && (
          <p className="hub-mic-error" role="alert">
            {micError}
          </p>
        )}

        <label className="consent-row">
          <input
            type="checkbox"
            checked={recordingConsent}
            onChange={e => onRecordingConsentChange?.(e.target.checked)}
          />
          <span>
            {tc.recordingConsentHint} {tc.googleTransferNotice}
          </span>
        </label>

        <div className="hub-card hub-toolbar">
          <div className="segmented">
            <button className={tab === 'today' ? 'active' : ''} onClick={() => setTab('today')}>
              {t.today}
            </button>
            <button className={tab === 'past' ? 'active' : ''} onClick={() => setTab('past')}>
              {t.past}
            </button>
          </div>
          <button
            className={`hub-start ${isRecording ? 'recording' : ''}`}
            onClick={() => (isRecording ? stopRecording() : startRecording('history'))}
            title={t.holdFn}
            disabled={!isRecording && !recordingConsent}
          >
            <MicIcon size={14} />
            {isRecording ? t.stop : t.start}
          </button>
        </div>

        {(isRecording || isPolishing) && (
          <p style={{ color: 'var(--text-secondary)', marginBottom: '0.75rem', fontSize: '0.85rem' }}>
            {isRecording ? `${t.recording} ${liveText}` : t.polishing}
          </p>
        )}

        <div className="hub-card hub-list">
          <div className="hub-list-header">
            <span>{tab === 'today' ? t.todaysDictations : t.pastDictations}</span>
            <div className="hub-search">
              <SearchIcon size={14} />
              <input
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder={t.searchDictations}
                aria-label={t.searchDictations}
              />
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="dictation-empty">
              {query.trim() ? t.emptySearch : tab === 'today' ? t.emptyToday : t.emptyPast}
            </div>
          ) : (
            filtered.map(item => (
              <div key={item.id} className="dictation-row">
                <div className="dictation-time">{formatDictationTime(item.createdAt, uiLanguage)}</div>
                <div className="dictation-text">{item.displayText || item.rawText}</div>
                <div className="dictation-actions">
                  <button className="btn-icon" title={t.play} onClick={() => playAudio(item.id, item.audioKey)} disabled={!item.audioKey}>
                    <PlayIcon size={13} />
                  </button>
                  <button
                    className="btn-icon"
                    title={copiedId === item.id ? t.copied : t.copy}
                    onClick={() => copyText(item.id, item.displayText || item.rawText)}
                  >
                    <CopyIcon size={13} />
                  </button>
                  {item.displayText !== item.rawText && !item.undone && (
                    <button className="btn-icon" title={t.undoAi} onClick={() => undoDictation(item.id)}>
                      <UndoIcon size={13} />
                    </button>
                  )}
                  <button className="btn-icon" title={t.delete} onClick={() => removeDictation(item.id)}>
                    <TrashIcon size={13} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <aside className="hub-side">
        <div className="stat-card">
          <div className="stat-row">
            <strong>{totalWords}</strong>
            <span>{t.totalWords}</span>
          </div>
          <div className="stat-row">
            <strong>{scratchNotes.filter(n => n.body.trim() || n.title.trim()).length}</strong>
            <span>{t.notesRecorded}</span>
          </div>
          <div className="stat-row" style={{ marginBottom: 0 }}>
            <strong>{streak}</strong>
            <span>{t.dayStreak}</span>
          </div>
        </div>

        <div className="profile-card">
          <h3>{t.voiceProfile}</h3>
          <p>{t.voiceProfileHint}</p>
          <div className="profile-track">
            <div className="profile-fill" style={{ width: `${progress}%` }} />
          </div>
          <div className="profile-unlock">{t.unlocksAt(VOICE_PROFILE_GOAL)}</div>
        </div>
      </aside>
    </div>
  );
};
