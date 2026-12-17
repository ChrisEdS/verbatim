import React, { useState, useEffect, useMemo, useRef } from 'react';
import { CallRecord, AppSettings, CallParticipant, MeetingTemplate, SummaryFocus } from '../types';
import { ParticipantEditor } from './ParticipantEditor';
import { compactParticipants, firstParticipantName, participantLabels } from '../services/participants';
import { ModelField } from './ModelField';
import { modelForProvider, modelPatchForProvider, normalizeAiProvider, providerIsReady } from '../data/aiProviders';
import { CollapseIcon, ExpandIcon, UploadIcon, MicIcon, FileTextIcon, SparklesIcon } from './Icons';
import { HighlightedText, InNoteSearchBar } from './InNoteSearch';
import { useInNoteSearch } from '../hooks/useInNoteSearch';
import { useModalA11y } from '../hooks/useModalA11y';
import { UiLanguage, translations } from '../data/translations';
import {
  analyzeCallWithGemini,
  fileToInlinePart,
  GeminiCliStatus,
  GeminiError,
  getGeminiCliStatus,
  MAX_INLINE_BYTES,
  MAX_INLINE_MB
} from '../services/gemini';
import { micAccessErrorMessage } from '../services/mediaCapture';
import { parseTranscriptContent, formatClock } from '../services/transcript';
import { saveAudioBlob } from '../services/dictationAudio';
import { purgeCallAudio } from '../services/calls';
import {
  clearLiveRecording,
  getLiveSnapshot,
  persistLiveDraftNow,
  setLiveDeviceLostHandler,
  setLiveFormMeta,
  startLiveSession,
  stopLiveSession,
  subscribeLiveRecording,
  toggleLivePause
} from '../services/liveRecordingSession';

interface NewCallModalProps {
  isOpen: boolean;
  openIntent?: 'new' | 'resume';
  openNonce?: number;
  onClose: () => void;
  onRequestOpen?: () => void;
  onCallCreated: (newCall: CallRecord) => void;
  onUpdateCall?: (call: CallRecord) => void;
  onUpdateSettings?: (patch: Partial<AppSettings>) => void;
  settings?: AppSettings;
  uiLanguage?: UiLanguage;
  recordingConsent?: boolean;
  onRecordingConsentChange?: (value: boolean) => void;
}

function templateToFocus(template: MeetingTemplate): SummaryFocus {
  switch (template) {
    case 'sales':
      return 'sales';
    case 'workshop':
      return 'tech';
    case 'one_on_one':
      return 'todos';
    default:
      return 'balanced';
  }
}

export const NewCallModal: React.FC<NewCallModalProps> = ({
  isOpen,
  openIntent = 'new',
  openNonce = 0,
  onClose,
  onRequestOpen,
  onCallCreated,
  onUpdateCall,
  onUpdateSettings,
  settings,
  uiLanguage = 'de',
  recordingConsent,
  onRecordingConsentChange
}) => {
  const t = translations[uiLanguage].newCall;
  const tc = translations[uiLanguage].common;
  const uploadLimitLabel = String(MAX_INLINE_MB);
  const uploadMaxError = tc.uploadMaxSize.replace('{n}', uploadLimitLabel);
  const dropFormatsLabel = t.dropFormats.replace('{n}', uploadLimitLabel);
  const dialogRef = useRef<HTMLDivElement>(null);
  const [activeTab, setActiveTab] = useState<'upload' | 'record' | 'transcript'>('upload');
  const [title, setTitleState] = useState('');
  const [participants, setParticipants] = useState<CallParticipant[]>([{ name: '', role: '' }]);
  const [language, setLanguage] = useState<'de' | 'en'>(settings?.defaultLanguage || 'de');
  const [localConsent, setLocalConsent] = useState(false);
  const [template, setTemplate] = useState<MeetingTemplate>(settings?.meetingTemplate || 'standard');
  const [autoDeleteAudio, setAutoDeleteAudio] = useState(Boolean(settings?.autoDeleteAudio));
  const [dragOver, setDragOver] = useState(false);

  const consentChecked = recordingConsent ?? localConsent;
  const setConsentChecked = (value: boolean) => {
    setLocalConsent(value);
    onRecordingConsentChange?.(value);
  };

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [fileAudioUrl, setFileAudioUrl] = useState<string | null>(null);
  const [fileDurationSec, setFileDurationSec] = useState<number>(0);

  const [live, setLive] = useState(getLiveSnapshot);
  const isRecording = live.status === 'recording' || live.status === 'paused';
  const isPaused = live.status === 'paused';
  const recordSeconds = live.elapsedSec;
  const recordedAudioUrl = live.objectUrl;
  const recordedAudioBlob = live.blob;
  const liveTranscript = live.transcript;
  const recordedTranscriptInput = live.transcript;
  const [privateNotes, setPrivateNotesState] = useState('');
  const [micError, setMicError] = useState<string | null>(null);
  const [liveFocus, setLiveFocus] = useState<'both' | 'transcript' | 'thoughts'>('both');
  const transcriptRef = useRef<HTMLParagraphElement>(null);

  const setTitle = (value: string) => {
    setTitleState(value);
    setLiveFormMeta({ title: value });
  };

  const setPrivateNotes = (value: string) => {
    setPrivateNotesState(value);
    setLiveFormMeta({ privateNotes: value });
  };

  const transcriptInputRef = useRef<HTMLInputElement | null>(null);
  const [pastedTranscript, setPastedTranscript] = useState('');
  const [transcriptSegmentsCount, setTranscriptSegmentsCount] = useState(0);

  const [isProcessing, setIsProcessing] = useState(false);
  const [progressStage, setProgressStage] = useState('');
  const [processingError, setProcessingError] = useState<string | null>(null);
  const [cliStatus, setCliStatus] = useState<GeminiCliStatus | null>(null);

  const closeOrMinimize = () => {
    if (isRecording) {
      setActiveTab('record');
      onClose();
      return;
    }
    onClose();
  };

  useModalA11y(isOpen && !isRecording, closeOrMinimize, dialogRef);

  useEffect(() => {
    if (!isOpen) return;
    void getGeminiCliStatus().then(setCliStatus);
  }, [isOpen]);

  const providerReady = providerIsReady(settings, Boolean(cliStatus?.authenticated));
  const provider = normalizeAiProvider(settings?.aiProvider);
  const ts = translations[uiLanguage].settings;
  const consentCopy = `${t.gdprText} ${
    provider === 'openai'
      ? ts.audioNoticeOpenAi
      : provider === 'anthropic' || provider === 'local'
        ? ts.audioNoticeTextOnly
        : ts.audioNoticeGemini
  }`;
  const liveSources = useMemo(() => [liveTranscript], [liveTranscript]);
  const liveSearch = useInNoteSearch({
    enabled: isOpen && activeTab === 'record' && (isRecording || Boolean(liveTranscript)),
    sources: liveSources,
    snapshotOnOpen: true
  });

  useEffect(() => {
    if (liveSearch.open) return;
    const el = transcriptRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [liveTranscript, liveFocus, liveSearch.open]);

  useEffect(() => {
    const unsub = subscribeLiveRecording(() => setLive(getLiveSnapshot()));
    return unsub;
  }, []);

  useEffect(() => {
    setLiveDeviceLostHandler(() => setMicError(tc.micDeviceLost));
    return () => setLiveDeviceLostHandler(null);
  }, [tc.micDeviceLost]);

  const fileAudioUrlRef = useRef<string | null>(null);
  fileAudioUrlRef.current = fileAudioUrl;
  const committedCallIdRef = useRef<string | null>(null);
  const callCommittedRef = useRef(false);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  useEffect(() => {
    if (!isOpen) return;
    if (openIntent === 'resume') {
      const snap = getLiveSnapshot();
      if (snap.title) setTitleState(snap.title);
      if (snap.privateNotes) setPrivateNotesState(snap.privateNotes);
      if (snap.status !== 'idle') setActiveTab('record');
      return;
    }
    const currentSettings = settingsRef.current;
    if (fileAudioUrlRef.current) {
      URL.revokeObjectURL(fileAudioUrlRef.current);
      fileAudioUrlRef.current = null;
    }
    setTitleState('');
    setPrivateNotesState('');
    setParticipants([{ name: '', role: '' }]);
    setLanguage(currentSettings?.defaultLanguage || 'de');
    setTemplate(currentSettings?.meetingTemplate || 'standard');
    setAutoDeleteAudio(Boolean(currentSettings?.autoDeleteAudio));
    setUploadedFile(null);
    setFileAudioUrl(null);
    setFileDurationSec(0);
    setPastedTranscript('');
    setTranscriptSegmentsCount(0);
    setProcessingError(null);
    setMicError(null);
    setProgressStage('');
    setIsProcessing(false);
    setActiveTab('upload');
    setLiveFocus('both');
    committedCallIdRef.current = null;
    callCommittedRef.current = false;
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (transcriptInputRef.current) transcriptInputRef.current.value = '';
  }, [isOpen, openIntent, openNonce]);

  useEffect(() => {
    if (!isRecording) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      void persistLiveDraftNow();
      event.preventDefault();
      event.returnValue = tc.recordingLeaveWarning;
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isRecording, tc.recordingLeaveWarning]);

  useEffect(() => {
    return () => {
      void persistLiveDraftNow();
    };
  }, []);

  const applyFile = (file: File) => {
    if (file.size > MAX_INLINE_BYTES) {
      setProcessingError(uploadMaxError);
      return;
    }
    setProcessingError(null);
    if (fileAudioUrl) URL.revokeObjectURL(fileAudioUrl);
    setUploadedFile(file);
    const url = URL.createObjectURL(file);
    setFileAudioUrl(url);
    const tempAudio = new Audio(url);
    tempAudio.onloadedmetadata = () => {
      const dur = Math.round(tempAudio.duration);
      setFileDurationSec(!isNaN(dur) && dur > 0 ? dur : 120);
    };
    if (!title.trim()) {
      const suggested = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ');
      setTitle(suggested.charAt(0).toUpperCase() + suggested.slice(1));
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) applyFile(file);
  };

  const startLiveRecording = async () => {
    if (!consentChecked) {
      setMicError(t.consentBeforeMic);
      return;
    }
    setMicError(null);
    try {
      await startLiveSession({
        lang: language,
        settings,
        apiKey: settings?.geminiApiKey,
        model: modelForProvider(settings)
      });
      setActiveTab('record');
    } catch (err) {
      setMicError(micAccessErrorMessage(err, uiLanguage));
    }
  };

  const stopLiveRecording = async (): Promise<Blob | null> => {
    const blob = await stopLiveSession();
    if (!title.trim()) {
      setTitle(
        (uiLanguage === 'en' ? 'Meeting recording: ' : 'Meeting-Aufnahme: ') +
          new Date().toLocaleDateString(language === 'de' ? 'de-DE' : 'en-US', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
          })
      );
    }
    return blob;
  };

  const togglePause = () => {
    toggleLivePause();
  };

  const handleTranscriptFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = event => {
      const content = (event.target?.result as string) || '';
      setPastedTranscript(content);
      const parsed = parseTranscriptContent(content, firstParticipantName(participants, 'Sprecher 1'));
      setTranscriptSegmentsCount(parsed.segments.length);
      if (!title.trim()) {
        const cleanName = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ');
        setTitle(cleanName.charAt(0).toUpperCase() + cleanName.slice(1));
      }
    };
    reader.readAsText(file);
  };

  const handleStartProcessing = async () => {
    if (!title.trim()) {
      setProcessingError(uiLanguage === 'en' ? 'Please enter a title for the call.' : 'Bitte gib einen Titel für den Call ein.');
      return;
    }
    if (!consentChecked) {
      setProcessingError(t.consentBeforeMic);
      return;
    }

    let stoppedBlob: Blob | null = null;
    if (activeTab === 'record' && isRecording) {
      stoppedBlob = await stopLiveRecording();
    }

    const participantsList = compactParticipants(participants);
    const callDate = new Date().toLocaleDateString(language === 'de' ? 'de-DE' : 'en-US', {
      day: '2-digit',
      month: 'long',
      year: 'numeric'
    });

    let audioSource: Blob | File | null = null;
    let audioMime = '';
    let realDuration = 0;
    let parsedTranscript: ReturnType<typeof parseTranscriptContent>['segments'] | undefined;
    let transcriptText: string | undefined;

    if (activeTab === 'upload') {
      if (!uploadedFile) {
        setProcessingError(
          uiLanguage === 'en' ? 'Select an audio or video file first.' : 'Bitte wähle zuerst eine Audio- oder Videodatei aus.'
        );
        return;
      }
      if (uploadedFile.size > MAX_INLINE_BYTES) {
        setProcessingError(uploadMaxError);
        return;
      }
      audioSource = uploadedFile;
      audioMime = uploadedFile.type || 'audio/mpeg';
      realDuration = fileDurationSec > 0 ? fileDurationSec : 0;
    } else if (activeTab === 'record') {
      const blob = stoppedBlob || recordedAudioBlob;
      transcriptText = recordedTranscriptInput.trim() || liveTranscript.trim() || undefined;
      if (!blob && !transcriptText) {
        setProcessingError(
          uiLanguage === 'en'
            ? 'Record audio or capture live speech before analyzing.'
            : 'Nimm zuerst Audio auf oder erfasse die Live-Mitschrift.'
        );
        return;
      }
      if (blob && blob.size > 0 && blob.size <= MAX_INLINE_BYTES) {
        audioSource = blob;
        audioMime = blob.type || live.mimeType || 'audio/webm;codecs=opus';
      } else if (blob && blob.size > MAX_INLINE_BYTES && !transcriptText) {
        setProcessingError(uploadMaxError);
        return;
      }
      realDuration = Math.max(recordSeconds, 1);
    } else {
      if (!pastedTranscript.trim()) {
        setProcessingError(
          uiLanguage === 'en' ? 'Paste or upload a transcript first.' : 'Bitte füge zuerst ein Transkript ein.'
        );
        return;
      }
      const parsed = parseTranscriptContent(
        pastedTranscript.trim(),
        firstParticipantName(participantsList, language === 'de' ? 'Sprecher 1' : 'Speaker 1')
      );
      parsedTranscript = parsed.segments;
      transcriptText = parsed.fullText;
    }

    const focus = templateToFocus(template);
    const callId = committedCallIdRef.current || `call-${Date.now()}`;
    committedCallIdRef.current = callId;
    const duration = realDuration || 1;
    let audioKey: string | undefined;
    if (audioSource) {
      audioKey = `call-${callId}`;
      try {
        await saveAudioBlob(audioKey, audioSource);
      } catch {
        audioKey = undefined;
      }
    }

    const liveTranscriptSegments = transcriptText
      ? [
          {
            id: `${callId}-live`,
            speaker: firstParticipantName(participantsList, language === 'de' ? 'Sprecher 1' : 'Speaker 1'),
            startTime: 0,
            endTime: duration,
            text: transcriptText
          }
        ]
      : [];
    let storedCall: CallRecord = {
      id: callId,
      title: title.trim(),
      date: callDate,
      duration,
      audioDurationFormatted: formatClock(duration),
      audioKey,
      participants: participantsList,
      language,
      status: 'processing',
      summary: {
        executiveSummary: '',
        keyTopics: [],
        decisions: [],
        openQuestions: [],
        nextSteps: []
      },
      actionItems: [],
      transcript: parsedTranscript && parsedTranscript.length > 0 ? parsedTranscript : liveTranscriptSegments,
      notes: privateNotes.trim() || undefined,
      template,
      summaryFocus: focus
    };
    if (callCommittedRef.current) onUpdateCall?.(storedCall);
    else onCallCreated(storedCall);
    callCommittedRef.current = true;
    if (activeTab === 'record' && (audioKey || !audioSource)) {
      await clearLiveRecording();
    }

    setProcessingError(null);
    setIsProcessing(true);
    setProgressStage(
      audioSource
        ? (uiLanguage === 'en' ? 'Sending audio to the AI provider…' : 'Audio wird an den KI-Anbieter gesendet…')
        : (uiLanguage === 'en' ? 'Sending transcript to the AI provider…' : 'Transkript wird an den KI-Anbieter gesendet…')
    );

    try {
      const audioPart = audioSource ? await fileToInlinePart(audioSource, audioMime) : undefined;
      setProgressStage(
        uiLanguage === 'en'
          ? 'The model is transcribing and summarizing…'
          : 'Das Modell transkribiert und fasst zusammen…'
      );

      const result = await analyzeCallWithGemini({
        settings,
        apiKey: settings?.geminiApiKey || '',
        model: modelForProvider(settings),
        language,
        title: title.trim(),
        participants: participantLabels(participantsList),
        callDate,
        audio: audioPart,
        transcriptText,
        privateNotes,
        skipTranscript: Boolean(parsedTranscript && parsedTranscript.length > 0),
        focus
      });

      const finalTranscript =
        parsedTranscript && parsedTranscript.length > 0 ? parsedTranscript : result.transcript;

      const durationFromTranscript = finalTranscript.length
        ? Math.max(...finalTranscript.map(seg => seg.endTime || 0))
        : 0;
      const finalDuration = realDuration || durationFromTranscript || duration;
      if (autoDeleteAudio && audioKey) {
        await purgeCallAudio(storedCall);
        audioKey = undefined;
      }
      storedCall = {
        ...storedCall,
        duration: finalDuration,
        audioDurationFormatted: formatClock(finalDuration),
        audioKey,
        status: 'ready',
        summary: result.summary,
        actionItems: result.actionItems,
        transcript: finalTranscript
      };
      onUpdateCall?.(storedCall);

      setIsProcessing(false);
      onClose();
    } catch (err) {
      const message =
        err instanceof GeminiError
          ? err.message
          : err instanceof Error
            ? err.message
            : uiLanguage === 'en'
              ? 'The Gemini request failed.'
              : 'Die Gemini-Anfrage ist fehlgeschlagen.';
      storedCall = {
        ...storedCall,
        status: 'ready',
        summary: {
          ...storedCall.summary,
          executiveSummary: message
        }
      };
      onUpdateCall?.(storedCall);
      setProcessingError(message);
      setIsProcessing(false);
    }
  };

  const minimizeRecording = () => {
    setActiveTab('record');
    onClose();
  };

  const stopAndRestore = () => {
    void stopLiveRecording().then(() => onRequestOpen?.());
  };

  if (!isOpen) {
    if (!isRecording) return null;
    return (
      <div className="recording-dock" role="status" aria-live="polite">
        <span className="rec-pulse" />
        <div className="recording-dock-copy">
          <strong>
            {isPaused
              ? (uiLanguage === 'en' ? 'Paused' : 'Pausiert')
              : uiLanguage === 'en'
                ? 'Recording in background'
                : 'Aufnahme im Hintergrund'}
          </strong>
          <span>
            {formatClock(recordSeconds)}
            {liveTranscript ? ` · ${liveTranscript.slice(-48)}` : ''}
          </span>
        </div>
        <button className="btn-secondary" type="button" onClick={() => onRequestOpen?.()}>
          {uiLanguage === 'en' ? 'Show' : 'Anzeigen'}
        </button>
        <button className="btn-secondary" type="button" onClick={togglePause}>
          {isPaused ? tc.resumeRecording : tc.pauseRecording}
        </button>
        <button
          className="btn-primary"
          type="button"
          style={{ backgroundColor: 'var(--danger)', color: 'var(--on-accent, #fff)' }}
          onClick={stopAndRestore}
        >
          {uiLanguage === 'en' ? 'Stop' : 'Beenden'}
        </button>
      </div>
    );
  }

  return (
    <div className="modal-overlay" onClick={isRecording ? minimizeRecording : onClose}>
      <div
        className="modal-content modal-content-wide"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-call-title"
        onClick={e => e.stopPropagation()}
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <h2 className="modal-title" id="new-call-title">
              {t.title}
            </h2>
            {providerReady ? (
              <span className="status-chip status-chip-success">
                {provider === 'gemini-cli'
                  ? 'Gemini CLI'
                  : provider === 'gemini-api'
                    ? 'Gemini API'
                    : provider === 'openai'
                      ? 'OpenAI'
                      : provider === 'anthropic'
                        ? 'Anthropic'
                        : (uiLanguage === 'en' ? 'Local model' : 'Lokales Modell')}
              </span>
            ) : (
              <span className="status-chip status-chip-warning">
                {uiLanguage === 'en' ? 'AI provider not ready' : 'KI-Anbieter nicht bereit'}
              </span>
            )}
          </div>
          <button
            className="btn-icon"
            type="button"
            onClick={isRecording ? minimizeRecording : onClose}
            title={isRecording ? (uiLanguage === 'en' ? 'Continue in background' : 'Im Hintergrund weiter') : t.cancel}
            aria-label={t.cancel}
          >
            ✕
          </button>
        </div>

        {isProcessing ? (
          <div style={{ textAlign: 'center', padding: '3rem 1rem' }}>
            <div style={{ marginBottom: '1.5rem', color: 'var(--accent)' }}>
              <SparklesIcon size={40} />
            </div>
            <h3 style={{ fontSize: '1.15rem', marginBottom: '0.75rem', fontWeight: 600 }}>
              {uiLanguage === 'en' ? 'Processing Call...' : 'Call wird verarbeitet...'}
            </h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>{progressStage}</p>
          </div>
        ) : (
          <div>
            <div className="modal-source-tabs">
              <button
                type="button"
                className={`btn-secondary ${activeTab === 'upload' ? 'btn-primary' : ''}`}
                onClick={() => setActiveTab('upload')}
              >
                <UploadIcon size={16} />
                <span>{t.tabUpload}</span>
              </button>
              <button
                type="button"
                className={`btn-secondary ${activeTab === 'record' ? 'btn-primary' : ''}`}
                onClick={() => setActiveTab('record')}
              >
                <MicIcon size={16} />
                <span>{t.tabRecord}</span>
              </button>
              <button
                type="button"
                className={`btn-secondary ${activeTab === 'transcript' ? 'btn-primary' : ''}`}
                onClick={() => setActiveTab('transcript')}
              >
                <FileTextIcon size={16} />
                <span>{t.tabImport}</span>
              </button>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*,video/*,.mp3,.m4a,.wav,.mp4,.webm,.ogg,.aac,.flac"
              style={{ display: 'none' }}
              onChange={handleFileSelect}
            />
            <input
              ref={transcriptInputRef}
              type="file"
              accept=".vtt,.srt,.txt,.json"
              style={{ display: 'none' }}
              onChange={handleTranscriptFileSelect}
            />

            {activeTab === 'upload' && (
              <div
                className={`dropzone ${dragOver ? 'is-dragover' : ''}`}
                onClick={() => fileInputRef.current?.click()}
                onDragOver={e => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={e => {
                  e.preventDefault();
                  setDragOver(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) applyFile(file);
                }}
                role="button"
                tabIndex={0}
                onKeyDown={e => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
              >
                <UploadIcon size={32} style={{ color: 'var(--accent)', marginBottom: '0.5rem' }} />
                <p style={{ fontWeight: 600, marginBottom: '0.25rem' }}>
                  {uploadedFile ? `✓ ${t.fileSelected} ${uploadedFile.name}` : t.dragDropText}
                </p>
                <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  {uploadedFile
                    ? `${(uploadedFile.size / (1024 * 1024)).toFixed(1)} MB • ${formatClock(fileDurationSec)}`
                    : dropFormatsLabel}
                </p>
              </div>
            )}

            {activeTab === 'record' && (
              <div className="recording-box">
                {micError && (
                  <div style={{ color: 'var(--danger)', fontSize: '0.85rem', marginBottom: '0.75rem' }}>
                    {micError}
                  </div>
                )}

                {isRecording ? (
                  <div className="recording-live">
                    <div style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
                      <span className="rec-pulse" />
                      <span style={{ fontWeight: 600, color: 'var(--danger)' }}>
                        {isPaused ? (uiLanguage === 'en' ? 'Paused' : 'Pausiert') : t.recordingActive}
                      </span>
                    </div>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '2.2rem', fontWeight: 700, marginBottom: '0.75rem' }}>
                      {formatClock(recordSeconds)}
                    </div>
                    <div className={`live-note-grid ${liveFocus === 'transcript' ? 'is-transcript' : ''} ${liveFocus === 'thoughts' ? 'is-thoughts' : ''}`}>
                      <div className="live-transcript-pane">
                        <div className="live-pane-header">
                          <strong>{t.liveTranscript}</strong>
                          <div className="live-pane-tools">
                            {liveFocus !== 'thoughts' && (
                              <InNoteSearchBar search={liveSearch} placeholder={t.liveSearchPlaceholder} />
                            )}
                            <button
                              type="button"
                              className="btn-icon"
                              title={liveFocus === 'transcript' ? t.showBothPanes : t.expandTranscript}
                              aria-pressed={liveFocus === 'transcript'}
                              onClick={() => setLiveFocus(current => current === 'transcript' ? 'both' : 'transcript')}
                            >
                              {liveFocus === 'transcript' ? <CollapseIcon size={14} /> : <ExpandIcon size={14} />}
                            </button>
                          </div>
                        </div>
                        {liveFocus !== 'thoughts' && (
                          liveTranscript ? (
                            <p className="live-transcript-text" ref={transcriptRef}>
                              <HighlightedText
                                text={liveTranscript}
                                sourceIndex={0}
                                matches={liveSearch.matches}
                                activeIndex={liveSearch.activeIndex}
                              />
                            </p>
                          ) : live.speechError ? (
                            <p className="live-transcript-empty" role="alert">{live.speechError}</p>
                          ) : (
                            <p className="live-transcript-empty">
                              {recordSeconds >= 6 ? t.liveTranscriptPending : t.liveTranscriptEmpty}
                            </p>
                          )
                        )}
                      </div>
                      <div className="live-thoughts-pane">
                        <div className="live-pane-header">
                          <strong>{t.liveThoughts}</strong>
                          <button
                            type="button"
                            className="btn-icon"
                            title={liveFocus === 'thoughts' ? t.showBothPanes : t.expandThoughts}
                            aria-pressed={liveFocus === 'thoughts'}
                            onClick={() => setLiveFocus(current => current === 'thoughts' ? 'both' : 'thoughts')}
                          >
                            {liveFocus === 'thoughts' ? <CollapseIcon size={14} /> : <ExpandIcon size={14} />}
                          </button>
                        </div>
                        {liveFocus !== 'transcript' && (
                          <textarea
                            className="live-thoughts-input"
                            rows={5}
                            placeholder={t.liveThoughtsPlaceholder}
                            value={privateNotes}
                            onChange={e => setPrivateNotes(e.target.value)}
                            onClick={e => e.stopPropagation()}
                          />
                        )}
                      </div>
                    </div>
                    <div className="recording-live-actions">
                      <button type="button" className="btn-secondary" onClick={minimizeRecording}>
                        {uiLanguage === 'en' ? 'Continue in background' : 'Im Hintergrund weiter'}
                      </button>
                      <button type="button" className="btn-secondary" onClick={togglePause}>
                        {isPaused ? tc.resumeRecording : tc.pauseRecording}
                      </button>
                      <button
                        type="button"
                        className="btn-primary"
                        style={{ backgroundColor: 'var(--danger)', color: '#fff' }}
                        onClick={() => void stopLiveRecording()}
                      >
                        {t.stopRecord}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <MicIcon size={36} style={{ color: 'var(--accent)', marginBottom: '0.5rem' }} />
                    <p style={{ fontWeight: 600, marginBottom: '0.25rem' }}>
                      {recordedAudioUrl
                        ? `${uiLanguage === 'en' ? 'Recording ready' : 'Aufnahme bereit'} (${formatClock(recordSeconds)})`
                        : uiLanguage === 'en'
                          ? 'Record with your microphone'
                          : 'Direkt über dein Mikrofon aufnehmen'}
                    </p>
                    <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.75rem' }}>
                      {t.consentBeforeMic}
                    </p>
                    {recordedAudioUrl && (
                      <div style={{ marginBottom: '0.75rem' }}>
                        <audio controls src={recordedAudioUrl} style={{ height: '36px', width: '100%' }} />
                        <a
                          className="btn-secondary"
                          href={recordedAudioUrl}
                          download={`aufnahme-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.webm`}
                          style={{
                            display: 'inline-flex',
                            marginTop: '0.5rem',
                            fontSize: '0.75rem',
                            padding: '0.25rem 0.5rem'
                          }}
                        >
                          {t.downloadRecording}
                        </a>
                        <textarea
                          rows={2}
                          style={{ width: '100%', marginTop: '0.5rem', fontFamily: 'var(--font-mono)', fontSize: '0.825rem' }}
                          value={recordedTranscriptInput}
                          onChange={e => setLiveFormMeta({ transcript: e.target.value })}
                        />
                      </div>
                    )}
                    <div className="recording-start">
                      <label className="consent-row">
                        <input
                          type="checkbox"
                          checked={consentChecked}
                          onChange={e => setConsentChecked(e.target.checked)}
                        />
                        <span>{consentCopy}</span>
                      </label>
                      <button
                        type="button"
                        className="btn-primary"
                        onClick={() => void startLiveRecording()}
                        disabled={!consentChecked}
                      >
                        <MicIcon size={16} />
                        <span>{recordedAudioUrl ? (uiLanguage === 'en' ? 'Record again' : 'Neu aufnehmen') : t.startRecord}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'transcript' && (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>{t.pasteTranscript}</label>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ fontSize: '0.75rem', padding: '0.25rem 0.5rem' }}
                    onClick={() => transcriptInputRef.current?.click()}
                  >
                    VTT / SRT / TXT
                  </button>
                </div>
                <textarea
                  rows={4}
                  placeholder={t.pasteTranscript}
                  style={{ width: '100%', marginBottom: '0.5rem', fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}
                  value={pastedTranscript}
                  onChange={e => {
                    setPastedTranscript(e.target.value);
                    const parsed = parseTranscriptContent(
                      e.target.value,
                      firstParticipantName(participants, 'Sprecher 1')
                    );
                    setTranscriptSegmentsCount(parsed.segments.length);
                  }}
                />
                {pastedTranscript.trim() && (
                  <span style={{ fontSize: '0.75rem', color: 'var(--success)' }}>
                    ✓ {transcriptSegmentsCount || 1}
                  </span>
                )}
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.35rem' }}>
                  {t.fieldTitle} *
                </label>
                <input
                  type="text"
                  placeholder={t.titlePlaceholder}
                  style={{ width: '100%' }}
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.35rem' }}>
                  {t.fieldParticipants}
                </label>
                <ParticipantEditor value={participants} onChange={setParticipants} uiLanguage={uiLanguage} />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.35rem' }}>
                  {t.fieldLanguage}
                </label>
                <select
                  style={{ width: '100%', maxWidth: 220 }}
                  value={language}
                  onChange={e => setLanguage(e.target.value as 'de' | 'en')}
                >
                  <option value="de">Deutsch (DE)</option>
                  <option value="en">Englisch (EN)</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.35rem' }}>
                  {t.fieldTemplate}
                </label>
                <select
                  style={{ width: '100%' }}
                  value={template}
                  onChange={e => {
                    const next = e.target.value as MeetingTemplate;
                    setTemplate(next);
                    onUpdateSettings?.({ meetingTemplate: next });
                  }}
                >
                  <option value="standard">{t.templateStandard}</option>
                  <option value="sales">{t.templateSales}</option>
                  <option value="workshop">{t.templateWorkshop}</option>
                  <option value="one_on_one">{t.templateOneOnOne}</option>
                </select>
              </div>

              <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.6rem', fontSize: '0.8rem', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={autoDeleteAudio}
                  onChange={e => {
                    setAutoDeleteAudio(e.target.checked);
                    onUpdateSettings?.({ autoDeleteAudio: e.target.checked });
                  }}
                  style={{ marginTop: '0.15rem' }}
                />
                <span>{t.autoDeleteAudio}</span>
              </label>

              {processingError && (
                <div
                  role="alert"
                  style={{
                    color: 'var(--danger)',
                    fontSize: '0.85rem',
                    background: 'var(--danger-light)',
                    border: '1px solid var(--danger)',
                    borderRadius: 'var(--radius-sm)',
                    padding: '0.6rem 0.75rem'
                  }}
                >
                  {processingError}
                </div>
              )}

              {activeTab !== 'record' && (
                <label className="consent-row">
                  <input
                    type="checkbox"
                    checked={consentChecked}
                    onChange={e => setConsentChecked(e.target.checked)}
                  />
                  <span>{consentCopy}</span>
                </label>
              )}

              <div className="modal-footer">
                <span className="modal-footer-meta">
                  <SparklesIcon size={14} style={{ color: 'var(--accent)' }} />
                  {providerReady ? (
                    <>
                      {uiLanguage === 'en' ? 'Model:' : 'Modell:'}
                      <ModelField
                        compact
                        settings={settings}
                        value={modelForProvider(settings)}
                        uiLanguage={uiLanguage}
                        onChange={model => onUpdateSettings?.(modelPatchForProvider(provider, model))}
                      />
                    </>
                  ) : (
                    <strong>{uiLanguage === 'en' ? 'Choose an AI provider in Settings' : 'KI-Anbieter in den Einstellungen wählen'}</strong>
                  )}
                </span>
                <div className="modal-footer-actions">
                  <button type="button" className="btn-secondary" onClick={onClose}>
                    {t.cancel}
                  </button>
                  <button type="button" className="btn-primary" onClick={() => void handleStartProcessing()} disabled={!consentChecked}>
                    <SparklesIcon size={16} />
                    {t.startAnalysis}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

