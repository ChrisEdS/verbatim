import React, { useState, useEffect, useMemo, useRef } from 'react';
import { CallRecord, AppSettings, CallParticipant, TranscriptSegment } from '../types';
import { ParticipantEditor } from './ParticipantEditor';
import { compactParticipants, firstParticipantName, participantLabels } from '../services/participants';
import { GeminiModelSelect } from './GeminiModelSelect';
import { UploadIcon, MicIcon, FileTextIcon, SparklesIcon } from './Icons';
import { HighlightedText, InNoteSearchBar } from './InNoteSearch';
import { useInNoteSearch } from '../hooks/useInNoteSearch';
import { UiLanguage, translations } from '../data/translations';
import { analyzeCallWithGemini, fileToInlinePart, GeminiCliStatus, GeminiError, getGeminiCliStatus } from '../services/gemini';

interface NewCallModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRequestOpen?: () => void;
  onCallCreated: (newCall: CallRecord) => void;
  onUpdateSettings?: (patch: Partial<AppSettings>) => void;
  settings?: AppSettings;
  uiLanguage?: UiLanguage;
}

export const NewCallModal: React.FC<NewCallModalProps> = ({
  isOpen,
  onClose,
  onRequestOpen,
  onCallCreated,
  onUpdateSettings,
  settings,
  uiLanguage = 'de'
}) => {
  const t = translations[uiLanguage || settings?.uiLanguage || settings?.defaultLanguage || 'de'].newCall;
  const [activeTab, setActiveTab] = useState<'upload' | 'record' | 'transcript'>('upload');
  const [title, setTitle] = useState('');
  const [participants, setParticipants] = useState<CallParticipant[]>([{ name: '', role: '' }]);
  const [language, setLanguage] = useState<'de' | 'en'>(settings?.defaultLanguage || 'de');
  const [consentChecked, setConsentChecked] = useState(false);

  // File upload state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [fileAudioUrl, setFileAudioUrl] = useState<string | null>(null);
  const [fileDurationSec, setFileDurationSec] = useState<number>(0);

  // Live recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | null>(null);
  const [recordedAudioBlob, setRecordedAudioBlob] = useState<Blob | null>(null);
  const [liveTranscript, setLiveTranscript] = useState<string>('');
  const [recordedTranscriptInput, setRecordedTranscriptInput] = useState<string>('');
  const [privateNotes, setPrivateNotes] = useState('');
  const [micError, setMicError] = useState<string | null>(null);

  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recognitionRef = useRef<any>(null);

  // Transcript state
  const transcriptInputRef = useRef<HTMLInputElement | null>(null);
  const [pastedTranscript, setPastedTranscript] = useState('');
  const [transcriptSegmentsCount, setTranscriptSegmentsCount] = useState(0);

  // Processing state
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressStage, setProgressStage] = useState('');
  const [processingError, setProcessingError] = useState<string | null>(null);
  const [cliStatus, setCliStatus] = useState<GeminiCliStatus | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    void getGeminiCliStatus().then(setCliStatus);
  }, [isOpen]);

  const cliReady = Boolean(cliStatus?.authenticated || settings?.geminiApiKey?.trim());
  const liveSources = useMemo(() => [liveTranscript], [liveTranscript]);
  const liveSearch = useInNoteSearch({
    enabled: isOpen && activeTab === 'record' && (isRecording || Boolean(liveTranscript)),
    sources: liveSources,
    snapshotOnOpen: true
  });

  // Live recording timer
  useEffect(() => {
    let interval: any = null;
    if (isRecording) {
      interval = setInterval(() => {
        setRecordSeconds(s => s + 1);
      }, 1000);
    } else {
      clearInterval(interval);
    }
    return () => clearInterval(interval);
  }, [isRecording]);

  // Clean up streams on unmount
  useEffect(() => {
    return () => {
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach(t => t.stop());
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch (e) {}
      }
    };
  }, []);

  // Format MM:SS
  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60).toString().padStart(2, '0');
    const s = Math.floor(sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  // 1. File Upload Handler
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadedFile(file);
    const url = URL.createObjectURL(file);
    setFileAudioUrl(url);

    // Load actual duration from file
    const tempAudio = new Audio(url);
    tempAudio.onloadedmetadata = () => {
      const dur = Math.round(tempAudio.duration);
      if (!isNaN(dur) && dur > 0) {
        setFileDurationSec(dur);
      } else {
        setFileDurationSec(120);
      }
    };

    if (!title.trim()) {
      const suggested = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ');
      setTitle(suggested.charAt(0).toUpperCase() + suggested.slice(1));
    }
  };

  // 2. Microphone Recording Handlers
  const startLiveRecording = async () => {
    setMicError(null);
    audioChunksRef.current = [];
    setRecordedAudioUrl(null);
    setRecordedAudioBlob(null);
    setLiveTranscript('');
    setRecordedTranscriptInput('');
    setRecordSeconds(0);

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Dein Browser unterstützt keine Audioaufnahme (getUserMedia fehlt).');
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';

      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: mimeType || 'audio/webm' });
        const url = URL.createObjectURL(blob);
        setRecordedAudioBlob(blob);
        setRecordedAudioUrl(url);
      };

      recorder.start(1000);

      // Web Speech API for real-time live transcription
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        try {
          const recognition = new SpeechRecognition();
          recognition.continuous = true;
          recognition.interimResults = true;
          recognition.lang = language === 'de' ? 'de-DE' : 'en-US';

          recognition.onresult = (event: any) => {
            let fullText = '';
            for (let i = 0; i < event.results.length; i++) {
              fullText += event.results[i][0].transcript + ' ';
            }
            const cleanText = fullText.trim();
            setLiveTranscript(cleanText);
            setRecordedTranscriptInput(cleanText);
          };

          recognition.onerror = (err: any) => {
            console.warn('SpeechRecognition error:', err);
          };

          recognition.start();
          recognitionRef.current = recognition;
        } catch (err) {
          console.warn('Could not initialize SpeechRecognition:', err);
        }
      }

      setIsRecording(true);
    } catch (err: any) {
      console.error('Microphone error:', err);
      setMicError('Mikrofon-Zugriff nicht möglich: ' + (err.message || 'Bitte erlaube den Mikrofon-Zugriff im Browser.'));
    }
  };

  const stopLiveRecording = () => {
    setIsRecording(false);

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(t => t.stop());
      mediaStreamRef.current = null;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (e) {}
      recognitionRef.current = null;
    }

    if (!title.trim()) {
      setTitle('Meeting-Aufnahme: ' + new Date().toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }));
    }
  };

  // 3. Transcript File Import Handler
  const handleTranscriptFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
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

  // Transcript Parser (supports WebVTT, SRT, or line-by-line speaker text)
  const parseTranscriptContent = (raw: string, defaultSpeaker: string): { segments: TranscriptSegment[]; fullText: string } => {
    const lines = raw.split('\n');
    const segments: TranscriptSegment[] = [];
    let currentSpeaker = defaultSpeaker;
    let currentStart = 0;
    let currentEnd = 30;
    let currentText = '';

    const isVttOrSrt = raw.includes('-->');

    if (isVttOrSrt) {
      const timeRegex = /(\d{2}:)?(\d{2}):(\d{2})[.,](\d{3})\s*-->\s*(\d{2}:)?(\d{2}):(\d{2})[.,](\d{3})/;
      let idCounter = 1;

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line || line === 'WEBVTT' || /^\d+$/.test(line)) continue;

        const timeMatch = line.match(timeRegex);
        if (timeMatch) {
          if (currentText.trim()) {
            segments.push({
              id: 't-' + idCounter++,
              speaker: currentSpeaker,
              startTime: currentStart,
              endTime: currentEnd,
              text: currentText.trim()
            });
            currentText = '';
          }

          const parseSec = (h: string, m: string, s: string) => (parseInt(h || '0') * 3600) + (parseInt(m || '0') * 60) + parseInt(s || '0');
          currentStart = parseSec(timeMatch[1], timeMatch[2], timeMatch[3]);
          currentEnd = parseSec(timeMatch[5], timeMatch[6], timeMatch[7]);
        } else {
          const speakerMatch = line.match(/<v\s+([^>]+)>|([^:]+):/);
          if (speakerMatch) {
            currentSpeaker = (speakerMatch[1] || speakerMatch[2]).trim();
            const cleanLine = line.replace(/<v\s+[^>]+>/, '').replace(/^[^:]+:\s*/, '').trim();
            if (cleanLine) currentText += (currentText ? ' ' : '') + cleanLine;
          } else {
            currentText += (currentText ? ' ' : '') + line;
          }
        }
      }

      if (currentText.trim()) {
        segments.push({
          id: 't-' + idCounter++,
          speaker: currentSpeaker,
          startTime: currentStart,
          endTime: currentEnd,
          text: currentText.trim()
        });
      }
    } else {
      const paragraphs = raw.split(/\n+/).filter(p => p.trim());
      let idCounter = 1;
      let timeOffset = 0;

      for (const para of paragraphs) {
        let speaker = defaultSpeaker;
        let text = para.trim();

        const colonIdx = para.indexOf(':');
        if (colonIdx > 0 && colonIdx < 30) {
          speaker = para.substring(0, colonIdx).trim();
          text = para.substring(colonIdx + 1).trim();
        }

        const dur = Math.max(15, Math.round(text.length * 0.15));
        segments.push({
          id: 't-' + idCounter++,
          speaker,
          startTime: timeOffset,
          endTime: timeOffset + dur,
          text
        });
        timeOffset += dur;
      }
    }

    const fullText = segments.map(s => `${s.speaker}: ${s.text}`).join('\n') || raw.trim();
    return { segments, fullText };
  };

  const handleStartProcessing = async () => {
    if (!title.trim()) {
      setProcessingError(uiLanguage === 'en' ? 'Please enter a title for the call.' : 'Bitte gib einen Titel für den Call ein.');
      return;
    }

    if (!consentChecked) {
      setProcessingError(
        uiLanguage === 'en'
          ? 'Confirm that all participants were informed before starting.'
          : 'Bitte bestätige die Einwilligung aller Teilnehmer, bevor du startest.'
      );
      return;
    }

    if (activeTab === 'record' && isRecording) {
      stopLiveRecording();
    }

    const participantsList = compactParticipants(participants);
    const callDate = new Date().toLocaleDateString(language === 'de' ? 'de-DE' : 'en-US', {
      day: '2-digit',
      month: 'long',
      year: 'numeric'
    });

    let audioSource: Blob | File | null = null;
    let audioMime = '';
    let realAudioUrl: string | undefined;
    let realDuration = 0;
    let parsedTranscript: TranscriptSegment[] | undefined;
    let transcriptText: string | undefined;

    if (activeTab === 'upload') {
      if (!uploadedFile) {
        setProcessingError(
          uiLanguage === 'en' ? 'Select an audio or video file first.' : 'Bitte wähle zuerst eine Audio- oder Videodatei aus.'
        );
        return;
      }
      audioSource = uploadedFile;
      audioMime = uploadedFile.type || 'audio/mpeg';
      realAudioUrl = fileAudioUrl || undefined;
      realDuration = fileDurationSec > 0 ? fileDurationSec : 0;
    } else if (activeTab === 'record') {
      if (!recordedAudioBlob && !recordedTranscriptInput.trim() && !liveTranscript.trim()) {
        setProcessingError(
          uiLanguage === 'en'
            ? 'Record audio or capture live speech before analyzing.'
            : 'Nimm zuerst Audio auf oder erfasse die Live-Mitschrift.'
        );
        return;
      }
      audioSource = recordedAudioBlob;
      audioMime = recordedAudioBlob?.type || 'audio/webm';
      realAudioUrl = recordedAudioUrl || undefined;
      realDuration = Math.max(recordSeconds, 1);
      transcriptText = recordedTranscriptInput.trim() || liveTranscript.trim() || undefined;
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

    setProcessingError(null);
    setIsProcessing(true);
    setProgressStage(
      audioSource
        ? (uiLanguage === 'en' ? 'Sending audio to Gemini…' : 'Audio wird an Gemini gesendet…')
        : (uiLanguage === 'en' ? 'Sending transcript to Gemini…' : 'Transkript wird an Gemini gesendet…')
    );

    try {
      const audioPart = audioSource
        ? await fileToInlinePart(audioSource, audioMime)
        : undefined;

      setProgressStage(
        uiLanguage === 'en'
          ? 'Gemini is transcribing and summarizing…'
          : 'Gemini transkribiert und fasst zusammen…'
      );

      const result = await analyzeCallWithGemini({
        apiKey: settings?.geminiApiKey || '',
        model: settings?.geminiModel,
        language,
        title: title.trim(),
        participants: participantLabels(participantsList),
        callDate,
        audio: audioPart,
        transcriptText,
        privateNotes,
        skipTranscript: Boolean(parsedTranscript && parsedTranscript.length > 0)
      });

      const finalTranscript =
        parsedTranscript && parsedTranscript.length > 0
          ? parsedTranscript
          : result.transcript;

      if (finalTranscript.length === 0 && !result.summary.executiveSummary) {
        throw new GeminiError(
          uiLanguage === 'en'
            ? 'Gemini returned an empty transcript and summary.'
            : 'Gemini hat ein leeres Transkript und keine Zusammenfassung geliefert.'
        );
      }

      const durationFromTranscript = finalTranscript.length
        ? Math.max(...finalTranscript.map(seg => seg.endTime || 0))
        : 0;

      const generatedCall: CallRecord = {
        id: 'call-' + Date.now(),
        title: title.trim(),
        date: callDate,
        duration: realDuration || durationFromTranscript || 1,
        audioDurationFormatted: formatTime(realDuration || durationFromTranscript || 1),
        audioUrl: settings?.autoDeleteAudio ? undefined : realAudioUrl,
        participants: participantsList,
        language,
        status: 'ready',
        summary: result.summary,
        actionItems: result.actionItems,
        transcript: finalTranscript,
        notes: privateNotes.trim() || undefined
      };

      setIsProcessing(false);
      onCallCreated(generatedCall);
      onClose();
    } catch (err) {
      const message = err instanceof GeminiError
        ? err.message
        : err instanceof Error
          ? err.message
          : (uiLanguage === 'en' ? 'The Gemini request failed.' : 'Die Gemini-Anfrage ist fehlgeschlagen.');
      setProcessingError(message);
      setIsProcessing(false);
    }
  };

  const minimizeRecording = () => {
    setActiveTab('record');
    onClose();
  };

  const stopAndRestore = () => {
    stopLiveRecording();
    onRequestOpen?.();
  };

  if (!isOpen) {
    if (!isRecording) return null;
    return (
      <div className="recording-dock" role="status" aria-live="polite">
        <span className="rec-pulse" />
        <div className="recording-dock-copy">
          <strong>
            {uiLanguage === 'en' ? 'Recording in background' : 'Aufnahme im Hintergrund'}
          </strong>
          <span>
            {formatTime(recordSeconds)}
            {liveTranscript ? ` · ${liveTranscript.slice(-48)}` : ''}
          </span>
        </div>
        <button className="btn-secondary" style={{ fontSize: '0.75rem', padding: '0.3rem 0.6rem' }} onClick={() => onRequestOpen?.()}>
          {uiLanguage === 'en' ? 'Show' : 'Anzeigen'}
        </button>
        <button
          className="btn-primary"
          style={{ backgroundColor: 'var(--danger)', fontSize: '0.75rem', padding: '0.3rem 0.6rem' }}
          onClick={stopAndRestore}
        >
          {uiLanguage === 'en' ? 'Stop' : 'Beenden'}
        </button>
      </div>
    );
  }

  return (
    <div className="modal-overlay" onClick={isRecording ? minimizeRecording : onClose}>
      <div className="modal-content" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <h2 className="modal-title">{t.title}</h2>
            {cliReady ? (
              <span style={{
                fontSize: '0.65rem',
                fontWeight: 700,
                backgroundColor: 'var(--success-light)',
                color: 'var(--success)',
                border: '1px solid var(--success)',
                padding: '0.15rem 0.45rem',
                borderRadius: '12px'
              }}>
                Gemini CLI
              </span>
            ) : (
              <span style={{
                fontSize: '0.65rem',
                fontWeight: 700,
                backgroundColor: 'var(--warning-light, #fef3c7)',
                color: 'var(--warning, #b45309)',
                border: '1px solid var(--warning, #f59e0b)',
                padding: '0.15rem 0.45rem',
                borderRadius: '12px'
              }}>
                {uiLanguage === 'en' ? 'CLI not connected' : 'CLI nicht verbunden'}
              </span>
            )}
          </div>
          <button className="btn-icon" onClick={isRecording ? minimizeRecording : onClose} title={isRecording ? (uiLanguage === 'en' ? 'Continue in background' : 'Im Hintergrund weiter') : undefined}>✕</button>
        </div>

        {isProcessing ? (
          <div style={{ textAlign: 'center', padding: '3rem 1rem' }}>
            <div style={{ marginBottom: '1.5rem', color: 'var(--accent)' }}>
              <SparklesIcon size={40} />
            </div>
            <h3 style={{ fontSize: '1.15rem', marginBottom: '0.75rem', fontWeight: 600 }}>
              {uiLanguage === 'en' ? 'Processing Call...' : 'Call wird verarbeitet...'}
            </h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
              {progressStage}
            </p>
          </div>
        ) : (
          <div>
            {/* Input tabs */}
            <div className="modal-source-tabs">
              <button
                className={`btn-secondary ${activeTab === 'upload' ? 'btn-primary' : ''}`}
                onClick={() => setActiveTab('upload')}
              >
                <UploadIcon size={16} />
                <span>{t.tabUpload}</span>
              </button>
              <button
                className={`btn-secondary ${activeTab === 'record' ? 'btn-primary' : ''}`}
                onClick={() => setActiveTab('record')}
              >
                <MicIcon size={16} />
                <span>{t.tabRecord}</span>
              </button>
              <button
                className={`btn-secondary ${activeTab === 'transcript' ? 'btn-primary' : ''}`}
                onClick={() => setActiveTab('transcript')}
              >
                <FileTextIcon size={16} />
                <span>{t.tabImport}</span>
              </button>
            </div>

            {/* Hidden file inputs */}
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

            {/* Source Area */}
            {activeTab === 'upload' && (
              <div
                className="dropzone"
                onClick={() => fileInputRef.current?.click()}
                style={{ cursor: 'pointer' }}
              >
                <UploadIcon size={32} style={{ color: 'var(--accent)', marginBottom: '0.5rem' }} />
                <p style={{ fontWeight: 600, marginBottom: '0.25rem' }}>
                  {uploadedFile ? `✓ Ausgewählt: ${uploadedFile.name}` : 'Audio- oder Videodatei auswählen'}
                </p>
                <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  {uploadedFile
                    ? `${(uploadedFile.size / (1024 * 1024)).toFixed(1)} MB • Dauer: ~${formatTime(fileDurationSec)} • Klicke zum Ändern`
                    : 'Klicke hier, um deine echte Aufnahme hochzuladen (MP3, M4A, WAV, MP4, WebM)'}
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
                  <div>
                    <div style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
                      <span className="rec-pulse" />
                      <span style={{ fontWeight: 600, color: 'var(--danger)' }}>
                        Echtes Mikrofon aktiv (Aufnahme läuft)...
                      </span>
                    </div>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '2.2rem', fontWeight: 700, marginBottom: '0.75rem' }}>
                      {formatTime(recordSeconds)}
                    </div>

                    <div className="live-note-grid">
                      <div className="live-transcript-pane">
                        <div className="live-pane-header">
                          <strong>{t.liveTranscript}</strong>
                          <InNoteSearchBar search={liveSearch} placeholder={t.liveSearchPlaceholder} />
                        </div>
                        {liveTranscript ? (
                          <p className="live-transcript-text">
                            <HighlightedText
                              text={liveTranscript}
                              sourceIndex={0}
                              matches={liveSearch.matches}
                              activeIndex={liveSearch.activeIndex}
                            />
                          </p>
                        ) : (
                          <p className="live-transcript-empty">
                            {uiLanguage === 'en'
                              ? 'Speak into your microphone. Words appear here as they are heard.'
                              : 'Sprich jetzt in dein Mikrofon. Deine Worte erscheinen hier in Echtzeit.'}
                          </p>
                        )}
                      </div>
                      <div className="live-thoughts-pane">
                        <strong>{t.liveThoughts}</strong>
                        <textarea
                          className="live-thoughts-input"
                          rows={5}
                          placeholder={t.liveThoughtsPlaceholder}
                          value={privateNotes}
                          onChange={e => setPrivateNotes(e.target.value)}
                          onClick={e => e.stopPropagation()}
                        />
                      </div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                      <button
                        className="btn-secondary"
                        onClick={minimizeRecording}
                      >
                        {uiLanguage === 'en' ? 'Continue in background' : 'Im Hintergrund weiter'}
                      </button>
                      <button
                        className="btn-primary"
                        style={{ backgroundColor: 'var(--danger)' }}
                        onClick={stopLiveRecording}
                      >
                        Aufnahme beenden
                      </button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <MicIcon size={36} style={{ color: 'var(--accent)', marginBottom: '0.5rem' }} />
                    <p style={{ fontWeight: 600, marginBottom: '0.25rem' }}>
                      {recordedAudioUrl ? `Aufnahme bereit (${formatTime(recordSeconds)})` : 'Direkt über dein Mikrofon aufnehmen'}
                    </p>
                    <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.75rem' }}>
                      Nimmt echtes Audio via MediaRecorder auf & transkribiert live im Browser.
                    </p>
                    {!recordedAudioUrl && (
                      <div className="live-thoughts-pane" style={{ marginBottom: '0.85rem', minHeight: 0, textAlign: 'left' }}>
                        <strong>{t.liveThoughts}</strong>
                        <textarea
                          className="live-thoughts-input"
                          rows={3}
                          placeholder={t.liveThoughtsPlaceholder}
                          value={privateNotes}
                          onChange={e => setPrivateNotes(e.target.value)}
                        />
                      </div>
                    )}

                    {recordedAudioUrl && (
                      <div style={{ marginBottom: '0.75rem' }}>
                        <audio controls src={recordedAudioUrl} style={{ height: '36px', width: '100%' }} />
                        <div style={{ marginTop: '0.75rem', textAlign: 'left' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.25rem' }}>
                            <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                              Mitschrift der Aufnahme (automatisch erfasst & bearbeitbar):
                            </label>
                            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                              Nur gesprochene Inhalte
                            </span>
                          </div>
                          <textarea
                            rows={2}
                            style={{
                              width: '100%',
                              fontSize: '0.825rem',
                              fontFamily: 'var(--font-mono)',
                              padding: '0.5rem',
                              backgroundColor: 'var(--bg-tertiary)',
                              border: '1px solid var(--border-color)',
                              borderRadius: 'var(--radius-sm)'
                            }}
                            placeholder="Transkript der Aufnahme (z. B. 'Test Test Test')..."
                            value={recordedTranscriptInput}
                            onChange={e => setRecordedTranscriptInput(e.target.value)}
                          />
                          <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', margin: '0.75rem 0 0.25rem' }}>
                            {t.liveThoughts}
                          </label>
                          <textarea
                            rows={3}
                            className="live-thoughts-input"
                            placeholder={t.liveThoughtsPlaceholder}
                            value={privateNotes}
                            onChange={e => setPrivateNotes(e.target.value)}
                          />
                        </div>
                      </div>
                    )}

                    <button
                      className="btn-primary"
                      onClick={startLiveRecording}
                    >
                      <MicIcon size={16} />
                      <span>{recordedAudioUrl ? 'Neu aufnehmen' : 'Mikrofon-Aufnahme starten'}</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'transcript' && (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                    Transkript-Inhalt (Einfügen oder Datei hochladen)
                  </label>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ fontSize: '0.75rem', padding: '0.25rem 0.5rem' }}
                    onClick={() => transcriptInputRef.current?.click()}
                  >
                    VTT / SRT / TXT Datei laden
                  </button>
                </div>
                <textarea
                  rows={4}
                  placeholder="Füge hier dein Transkript aus Zoom, Teams oder Google Meet ein (z.B. VTT, SRT oder Text mit Sprechern)..."
                  style={{ width: '100%', marginBottom: '0.5rem', fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}
                  value={pastedTranscript}
                  onChange={e => {
                    setPastedTranscript(e.target.value);
                    const parsed = parseTranscriptContent(e.target.value, firstParticipantName(participants, 'Sprecher 1'));
                    setTranscriptSegmentsCount(parsed.segments.length);
                  }}
                />
                {pastedTranscript.trim() && (
                  <span style={{ fontSize: '0.75rem', color: 'var(--success)' }}>
                    ✓ {transcriptSegmentsCount || 1} Abschnitte erkannt • {pastedTranscript.split(/\s+/).length} Wörter
                  </span>
                )}
              </div>
            )}

            {/* Metadata Fields */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.35rem' }}>
                  Titel des Meetings *
                </label>
                <input
                  type="text"
                  placeholder="z.B. Marketing Strategy Sync, Sprint Review..."
                  style={{ width: '100%' }}
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.35rem' }}>
                  {t.fieldParticipants}
                </label>
                <ParticipantEditor
                  value={participants}
                  onChange={setParticipants}
                  uiLanguage={uiLanguage}
                />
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

              <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.6rem', fontSize: '0.8rem', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={consentChecked}
                  onChange={e => setConsentChecked(e.target.checked)}
                  style={{ marginTop: '0.15rem' }}
                />
                <span>
                  <strong style={{ color: 'var(--text-primary)' }}>{t.gdprLabel}</strong>
                  {t.gdprText}
                </span>
              </label>

              {processingError && (
                <div style={{ color: 'var(--danger)', fontSize: '0.85rem', background: 'var(--danger-light, rgba(239,68,68,0.08))', border: '1px solid var(--danger)', borderRadius: 'var(--radius-sm)', padding: '0.6rem 0.75rem' }}>
                  {processingError}
                </div>
              )}

              <div className="modal-footer">
                <span className="modal-footer-meta">
                  <SparklesIcon size={14} style={{ color: 'var(--accent)' }} />
                  {cliReady ? (
                    <>
                      {uiLanguage === 'en' ? 'Model:' : 'Modell:'}
                      <GeminiModelSelect
                        compact
                        value={settings?.geminiModel}
                        uiLanguage={uiLanguage}
                        onChange={geminiModel => onUpdateSettings?.({ geminiModel })}
                      />
                    </>
                  ) : (
                    <strong>{uiLanguage === 'en' ? 'Gemini CLI required' : 'Gemini CLI erforderlich'}</strong>
                  )}
                </span>

                <div className="modal-footer-actions">
                  <button className="btn-secondary" onClick={onClose}>
                    {t.cancel}
                  </button>
                  <button className="btn-primary" onClick={handleStartProcessing}>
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
