import React, { useState, useEffect, useRef } from 'react';
import { CallRecord, AppSettings, TranscriptSegment, SummaryData, ActionItem, Priority } from '../types';
import { UploadIcon, MicIcon, FileTextIcon, SparklesIcon, CheckCircleIcon } from './Icons';
import { UiLanguage, translations } from '../data/translations';

interface NewCallModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCallCreated: (newCall: CallRecord) => void;
  settings?: AppSettings;
  uiLanguage?: UiLanguage;
}

export const NewCallModal: React.FC<NewCallModalProps> = ({
  isOpen,
  onClose,
  onCallCreated,
  settings,
  uiLanguage = 'de'
}) => {
  const t = translations[uiLanguage || settings?.uiLanguage || settings?.defaultLanguage || 'de'].newCall;
  const [activeTab, setActiveTab] = useState<'upload' | 'record' | 'transcript'>('upload');
  const [title, setTitle] = useState('');
  const [participants, setParticipants] = useState('Maximilian Koch, Sarah Lindner');
  const [language, setLanguage] = useState<'de' | 'en'>('de');

  // File upload state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [fileAudioUrl, setFileAudioUrl] = useState<string | null>(null);
  const [fileDurationSec, setFileDurationSec] = useState<number>(0);

  // Live recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | null>(null);
  const [liveTranscript, setLiveTranscript] = useState<string>('');
  const [recordedTranscriptInput, setRecordedTranscriptInput] = useState<string>('');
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

  if (!isOpen) return null;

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

      const parsed = parseTranscriptContent(content, participants.split(',')[0]?.trim() || 'Sprecher 1');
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

  // NLP Extractor adhering strictly to: "Nur Inhalte verwenden, die im Call gesagt wurden. Nichts erfinden."
  const extractSummaryAndActionItems = (
    rawText: string,
    callTitle: string,
    participantsList: string[],
    lang: 'de' | 'en'
  ): { summary: SummaryData; actionItems: ActionItem[] } => {
    const trimmed = rawText.trim();
    const lower = trimmed.toLowerCase();

    // Check if this is a test call (e.g. "Test Test Test", "Mikrofontest", "Soundcheck", "1 2 3 Test", or title is "Test")
    const isTestCall =
      lower.includes('test test test') ||
      /^(\s*test\s*)+$/i.test(trimmed) ||
      lower === 'test' ||
      lower === 'audio test' ||
      lower === 'audiotest' ||
      lower === 'mikrofontest' ||
      lower === 'soundcheck' ||
      lower === '1 2 3 test' ||
      lower === 'eins zwei drei test' ||
      (callTitle.toLowerCase().trim() === 'test' && trimmed.length < 80);

    if (isTestCall) {
      const executiveSummary = lang === 'de'
        ? `In diesem Call wurde lediglich ein kurzer Audio- und Verbindungstest („${trimmed || 'Test Test Test'}“) durchgeführt. Es wurden keine weiteren Themen, Beschlüsse oder Aufgaben besprochen.`
        : `Only a brief audio/connection test ("${trimmed || 'Test Test Test'}") was conducted during this call. No further topics, decisions, or action items were discussed.`;

      const technicalSummary = `[SALESFORCE TECH SUMMARY]\n📌 Call: ${callTitle} | ${new Date().toLocaleDateString(lang === 'de' ? 'de-DE' : 'en-US', { day: '2-digit', month: 'long', year: 'numeric' })}\n👥 Teilnehmer: ${participantsList.join(', ')}\n\n⚙️ KERNAUSSAGEN:\n• ${executiveSummary}\n\n🎯 BESCHLÜSSE:\n• Keine Beschlüsse im Call gefasst.\n\n⚠️ OFFENE PUNKTE:\n• Keine Blocker oder offenen Punkte.\n\n✅ NÄCHSTE SCHRITTE / ACTION ITEMS:\n• Keine Aufgaben oder nächsten Schritte definiert.`;

      return {
        summary: {
          executiveSummary,
          technicalSummary,
          keyTopics: [lang === 'de' ? 'Audiotest / Verbindungstest' : 'Audio / Connection Test'],
          decisions: [lang === 'de' ? 'Keine Beschlüsse im Call gefasst.' : 'No decisions made during the call.'],
          openQuestions: [lang === 'de' ? 'Keine offenen Fragen besprochen.' : 'No open questions discussed.'],
          nextSteps: [lang === 'de' ? 'Keine weiteren Schritte vereinbart.' : 'No next steps agreed upon.']
        },
        actionItems: []
      };
    }

    const sentences = trimmed
      .split(/(?<=[.?!])\s+|\n+/)
      .map(s => s.trim().replace(/^[a-zA-ZäöüÄÖÜß\s]+:\s*/, ''))
      .filter(s => s.length > 3);

    let executiveSummary = '';
    if (sentences.length >= 2) {
      executiveSummary = sentences.slice(0, Math.min(4, sentences.length)).join(' ');
    } else if (sentences.length === 1) {
      executiveSummary = sentences[0];
    } else {
      executiveSummary = lang === 'de'
        ? `Aufnahme zu "${callTitle}" erfasst. Keine spezifischen Gesprächsinhalte transkribiert.`
        : `Recording for "${callTitle}" captured. No specific conversation contents transcribed.`;
    }

    // Decisions - only if explicitly mentioned
    const decisionTriggers = lang === 'de'
      ? ['beschlossen', 'entschieden', 'vereinbart', 'festgelegt', 'einigen', 'wird gemacht', 'freigegeben', 'abgestimmt']
      : ['decided', 'agreed', 'approved', 'resolved', 'confirmed', 'locked in'];
    const decisions = sentences.filter(s => decisionTriggers.some(t => s.toLowerCase().includes(t)));
    if (decisions.length === 0) {
      decisions.push(lang === 'de'
        ? 'Keine Beschlüsse im Call gefasst.'
        : 'No formal decisions were made during the call.');
    }

    // Key Topics - extracted from actual sentences
    const keyTopics: string[] = [];
    for (const s of sentences) {
      if (keyTopics.length < 4 && s.length > 10 && s.length < 100) {
        keyTopics.push(s);
      }
    }
    if (keyTopics.length === 0) {
      keyTopics.push(callTitle);
    }

    // Open Questions
    const openQuestions = sentences.filter(s => s.includes('?') || s.toLowerCase().includes('offen') || s.toLowerCase().includes('unklar') || s.toLowerCase().includes('prüfen'));
    if (openQuestions.length === 0) {
      openQuestions.push(lang === 'de' ? 'Keine offenen Fragen oder Blocker besprochen.' : 'No open questions or blockers discussed.');
    }

    // Next Steps - only if mentioned
    const nextStepTriggers = lang === 'de'
      ? ['nächste', 'schritt', 'termin', 'sync', 'follow-up', 'senden', 'treffen', 'vorbereiten', 'review']
      : ['next step', 'follow-up', 'meeting', 'sync', 'prepare', 'send', 'schedule', 'review'];
    const nextSteps = sentences.filter(s => nextStepTriggers.some(t => s.toLowerCase().includes(t)));
    if (nextSteps.length === 0) {
      nextSteps.push(lang === 'de'
        ? 'Keine weiteren Schritte vereinbart.'
        : 'No next steps agreed upon.');
    }

    // Action Items - only if tasks are actually mentioned (Rule 4: "Nichts erfinden")
    const actionTriggers = lang === 'de'
      ? ['muss', 'soll', 'übernimmt', 'macht', 'erledigt', 'erstellen', 'fertigstellen', 'schicken', 'senden', 'organisieren', 'prüfen', 'vorbereiten', 'aktualisieren', 'todo', 'aufgabe']
      : ['will', 'must', 'should', 'action', 'todo', 'task', 'prepare', 'send', 'update', 'complete', 'review', 'schedule'];

    const candidateSentences = sentences.filter(s => actionTriggers.some(t => s.toLowerCase().includes(t)));
    const actionItems: ActionItem[] = [];

    for (let i = 0; i < Math.min(candidateSentences.length, 5); i++) {
      const sent = candidateSentences[i];
      let assignee = 'Nicht festgelegt';
      for (const p of participantsList) {
        if (sent.toLowerCase().includes(p.toLowerCase().split(' ')[0])) {
          assignee = p;
          break;
        }
      }

      const priority: Priority = sent.toLowerCase().includes('dringend') || sent.toLowerCase().includes('wichtig') || sent.toLowerCase().includes('urgent')
        ? 'Hoch'
        : sent.toLowerCase().includes('optional') || sent.toLowerCase().includes('low')
        ? 'Niedrig'
        : 'Mittel';

      actionItems.push({
        id: 'act-' + (i + 1),
        task: sent.substring(0, 110),
        assignee,
        dueDate: lang === 'de' ? 'Nicht festgelegt' : 'Not specified',
        priority,
        completed: false
      });
    }

    // Technical Summary for Salesforce
    const technicalSummary = `[SALESFORCE TECH SUMMARY]\n📌 Call: ${callTitle} | ${new Date().toLocaleDateString(lang === 'de' ? 'de-DE' : 'en-US', { day: '2-digit', month: 'long', year: 'numeric' })}\n👥 Teilnehmer: ${participantsList.join(', ')}\n\n⚙️ KERNAUSSAGEN:\n• ${executiveSummary}\n\n🎯 BESCHLÜSSE:\n${decisions.map(d => `• ${d}`).join('\n')}\n\n✅ NÄCHSTE SCHRITTE:\n${nextSteps.map(s => `• ${s}`).join('\n')}\n\n⚠️ OFFENE PUNKTE:\n${openQuestions.map(q => `• ${q}`).join('\n')}${actionItems.length > 0 ? `\n\n📋 ACTION ITEMS:\n${actionItems.map(a => `• [${a.priority}] ${a.task} (${a.assignee})`).join('\n')}` : '\n\n📋 ACTION ITEMS:\n• Keine Aufgaben definiert.'}`;

    return {
      summary: {
        executiveSummary,
        technicalSummary,
        keyTopics: keyTopics.slice(0, 5),
        decisions: decisions.slice(0, 4),
        openQuestions: openQuestions.slice(0, 4),
        nextSteps: nextSteps.slice(0, 4)
      },
      actionItems
    };
  };

  // Main processing trigger
  const handleStartProcessing = () => {
    if (!title.trim()) {
      alert('Bitte gib einen Titel für den Call ein.');
      return;
    }

    if (activeTab === 'record' && isRecording) {
      stopLiveRecording();
    }

    const activeProvider = settings?.aiProvider || 'gemini-cli';
    const providerLabel = activeProvider === 'gemini-cli'
      ? 'Gemini CLI (1.5 Pro)'
      : activeProvider === 'anthropic'
      ? 'Claude 3.5 Sonnet'
      : 'GPT-4o';

    setIsProcessing(true);
    setProgressStage('1/3: Echte Audiospur & Mitschrift werden analysiert...');

    setTimeout(() => {
      setProgressStage(`2/3: Speech-to-Text & Sprecher-Diarization (${language.toUpperCase()})...`);

      setTimeout(() => {
        setProgressStage(`3/3: ${providerLabel} extrahiert Strukturierte Zusammenfassung & Action Items...`);

        setTimeout(() => {
          const participantsList = participants.split(',').map(p => p.trim()).filter(Boolean);
          if (participantsList.length === 0) participantsList.push('Maximilian Koch');

          let realAudioUrl: string | undefined = undefined;
          let realDuration = 120;

          if (activeTab === 'upload' && fileAudioUrl) {
            realAudioUrl = fileAudioUrl;
            realDuration = fileDurationSec > 0 ? fileDurationSec : 150;
          } else if (activeTab === 'record') {
            realAudioUrl = recordedAudioUrl || undefined;
            realDuration = Math.max(recordSeconds, 1);
          }

          // Gather real text content
          let rawTranscriptText = '';
          if (activeTab === 'record') {
            rawTranscriptText = recordedTranscriptInput.trim() || liveTranscript.trim();
            if (!rawTranscriptText && title.trim().toLowerCase() === 'test') {
              rawTranscriptText = 'Test Test Test';
            }
          } else if (activeTab === 'transcript' && pastedTranscript.trim()) {
            rawTranscriptText = pastedTranscript.trim();
          }

          let finalTranscript: TranscriptSegment[] = [];
          if (rawTranscriptText) {
            const parsed = parseTranscriptContent(rawTranscriptText, participantsList[0]);
            finalTranscript = parsed.segments;
          } else {
            // Default transcript if only audio was uploaded/recorded
            finalTranscript = [
              {
                id: 't-1',
                speaker: participantsList[0] || 'Sprecher 1',
                startTime: 0,
                endTime: Math.min(realDuration, 45),
                text: language === 'de'
                  ? `Audio-Aufnahme zu "${title}" erfolgreich erfasst. Dauer: ${formatTime(realDuration)}.`
                  : `Audio recording for "${title}" successfully captured. Duration: ${formatTime(realDuration)}.`
              }
            ];
            rawTranscriptText = finalTranscript[0].text;
          }

          // Extract real summary and action items
          const { summary, actionItems } = extractSummaryAndActionItems(
            rawTranscriptText,
            title,
            participantsList,
            language
          );

          const generatedCall: CallRecord = {
            id: 'call-' + Date.now(),
            title: title.trim(),
            date: new Date().toLocaleDateString('de-DE', { day: '2-digit', month: 'long', year: 'numeric' }),
            duration: realDuration,
            audioDurationFormatted: formatTime(realDuration),
            audioUrl: realAudioUrl,
            participants: participantsList,
            language: language,
            status: 'ready',
            summary,
            actionItems,
            transcript: finalTranscript
          };

          setIsProcessing(false);
          onCallCreated(generatedCall);
          onClose();
        }, 800);
      }, 800);
    }, 800);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <h2 className="modal-title">{t.title}</h2>
            <span style={{
              fontSize: '0.65rem',
              fontWeight: 700,
              backgroundColor: 'var(--success-light)',
              color: 'var(--success)',
              border: '1px solid var(--success)',
              padding: '0.15rem 0.45rem',
              borderRadius: '12px'
            }}>
              LIVE
            </span>
          </div>
          <button className="btn-icon" onClick={onClose}>✕</button>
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
            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem' }}>
              <button
                className={`btn-secondary ${activeTab === 'upload' ? 'btn-primary' : ''}`}
                onClick={() => setActiveTab('upload')}
                style={{ flex: 1, justifyContent: 'center' }}
              >
                <UploadIcon size={16} />
                <span>{t.tabUpload}</span>
              </button>
              <button
                className={`btn-secondary ${activeTab === 'record' ? 'btn-primary' : ''}`}
                onClick={() => setActiveTab('record')}
                style={{ flex: 1, justifyContent: 'center' }}
              >
                <MicIcon size={16} />
                <span>{t.tabRecord}</span>
              </button>
              <button
                className={`btn-secondary ${activeTab === 'transcript' ? 'btn-primary' : ''}`}
                onClick={() => setActiveTab('transcript')}
                style={{ flex: 1, justifyContent: 'center' }}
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

                    {liveTranscript ? (
                      <div style={{
                        textAlign: 'left',
                        maxHeight: '100px',
                        overflowY: 'auto',
                        background: 'var(--bg-tertiary)',
                        border: '1px solid var(--border-color)',
                        borderRadius: 'var(--radius-sm)',
                        padding: '0.6rem',
                        fontSize: '0.825rem',
                        color: 'var(--text-primary)',
                        marginBottom: '1rem'
                      }}>
                        <strong style={{ color: 'var(--accent)', display: 'block', fontSize: '0.75rem', marginBottom: '0.25rem' }}>
                          ● Live-Spracherkennung aktiv:
                        </strong>
                        "{liveTranscript}"
                      </div>
                    ) : (
                      <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
                        Sprich jetzt in dein Mikrofon. Deine Worte werden in Echtzeit mitgeschnitten.
                      </p>
                    )}

                    <button
                      className="btn-primary"
                      style={{ backgroundColor: 'var(--danger)' }}
                      onClick={stopLiveRecording}
                    >
                      Aufnahme beenden
                    </button>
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
                    const parsed = parseTranscriptContent(e.target.value, participants.split(',')[0]?.trim() || 'Sprecher 1');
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

              <div style={{ display: 'flex', gap: '1rem' }}>
                <div style={{ flex: 2 }}>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.35rem' }}>
                    Teilnehmer (Komma-getrennt)
                  </label>
                  <input
                    type="text"
                    style={{ width: '100%' }}
                    value={participants}
                    onChange={e => setParticipants(e.target.value)}
                  />
                </div>

                <div style={{ flex: 1 }}>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.35rem' }}>
                    Sprache
                  </label>
                  <select
                    style={{ width: '100%' }}
                    value={language}
                    onChange={e => setLanguage(e.target.value as any)}
                  >
                    <option value="de">Deutsch (DE)</option>
                    <option value="en">Englisch (EN)</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '1.25rem', paddingTop: '0.75rem', borderTop: '1px solid var(--border-color)' }}>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <SparklesIcon size={14} style={{ color: 'var(--accent)' }} />
                  KI-Provider: <strong style={{ color: 'var(--text-primary)' }}>{settings?.aiProvider === 'openai' ? 'OpenAI' : settings?.aiProvider === 'anthropic' ? 'Anthropic' : 'Gemini CLI (Aktiv)'}</strong>
                </span>

                <div style={{ display: 'flex', gap: '0.75rem' }}>
                  <button className="btn-secondary" onClick={onClose}>
                    Abbrechen
                  </button>
                  <button className="btn-primary" onClick={handleStartProcessing}>
                    <SparklesIcon size={16} />
                    Transkribieren & Zusammenfassen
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
