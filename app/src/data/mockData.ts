import { CallRecord } from '../types';

export const initialCalls: CallRecord[] = [
  {
    id: 'call-1',
    title: 'Sprint Planning & Release Q1 2027 (Zoom)',
    date: '15. Dezember 2026',
    duration: 184, // 3 min 4 sec
    participants: [
      { name: 'Sarah Lindner', role: 'Lead' },
      { name: 'Maximilian Koch', role: 'Dev' },
      { name: 'Anna Weber', role: 'Design' }
    ],
    language: 'de',
    status: 'ready',
    isSample: true,
    audioDurationFormatted: '03:04',
    summary: {
      executiveSummary: 'In diesem Planungs-Call wurden die Prioritäten für den anstehenden Q1 Release 2027 festgelegt. Maximilian übernimmt die Fertigstellung der Whisper-Transkriptionspipeline bis Freitag. Anna finalisiert das neue Dark-Mode Designsystem bis zum 18. Dezember. Das Team einigte sich einstimmig auf einen Soft-Launch am 10. Januar 2027 mit ausgewählten Pilotkunden.',
      technicalSummary: `[SALESFORCE TECH SUMMARY]
📌 Call: Sprint Planning & Release Q1 2027 (Zoom) | 15. Dez. 2026
👥 Teilnehmer: Sarah Lindner (Lead), Maximilian Koch (Dev), Anna Weber (Design)

⚙️ ARCHITEKTUR & TECH STACK:
• Speech-to-Text: OpenAI Whisper large-v3 als primäres Batch-Transkriptionsmodell bestätigt; Latenz- und Kostenoptimierung für lange Audio-Streams auf Kurs.
• Client-Fallback: Lokale Browser Web Speech API wird als Offline-Ersatz integriert.
• Design-Tokens: Figma Dark-/Light-Mode Tokens werden bis 18.12. in CSS-Variablen überführt.

🎯 ENTSCHEIDUNGEN & DEADLINES:
• Soft-Launch verbindlich am Freitag, 10. Januar 2027 mit ausgewählten Pilotkunden.
• PR für Whisper-Pipeline inkl. Timeout-Handling bis 19.12. (M. Koch).

⚠️ RISIKEN / OFFENE FRAGEN:
• DSGVO-Prüfung für On-Premises Audiospeicherung; Termin mit Legal-Team durch S. Lindner in Abstimmung.`,
      keyTopics: [
        'Whisper API Latenz & Kostenoptimierung für lange Audio-Streams',
        'Neues Interface-Design im Stil von Linear / Notion',
        'Diarization-Genauigkeit bei zweisprachigen Meetings (DE/EN)',
        'Testphasen und Go-Live Zeitplan für Q1 2027'
      ],
      decisions: [
        'Whisper large-v3 wird als primäres Modell für Batch-Transkriptionen genutzt.',
        'Lokaler Browser Web Speech API Fallback wird für Offline-Notizen integriert.',
        'Der Soft-Launch findet verbindlich am Freitag, den 10. Januar 2027 statt.'
      ],
      openQuestions: [
        'Können Audiodaten in Kundenservern (On-Premises) verarbeitet werden?',
        'Wie wird mit Hintergrundgeräuschen bei Straßenaufnahmen umgegangen?'
      ],
      nextSteps: [
        'Maximilian stellt PR für Whisper Integration bis Freitag bereit.',
        'Anna aktualisiert die Figma-Tokens für Dark- und Light-Mode.',
        'Sarah setzt den Termin mit dem Legal-Team für DSGVO-Prüfung auf.'
      ]
    },
    actionItems: [
      {
        id: 'todo-1',
        task: 'Whisper Pipeline Fehlerbehandlung und Timeouts implementieren',
        assignee: 'Maximilian Koch',
        dueDate: '19. Dezember 2026',
        priority: 'Hoch',
        completed: false
      },
      {
        id: 'todo-2',
        task: 'Figma Design Tokens für Dark-Mode nach CSS Variablen überführen',
        assignee: 'Anna Weber',
        dueDate: '18. Dezember 2026',
        priority: 'Mittel',
        completed: true
      },
      {
        id: 'todo-3',
        task: 'Pilotkunden-Einladungen für den Soft-Launch vorbereiten',
        assignee: 'Sarah Lindner',
        dueDate: '23. Dezember 2026',
        priority: 'Hoch',
        completed: false
      },
      {
        id: 'todo-4',
        task: 'Datenschutz-Folgenabschätzung für Audio-Speicherung verfassen',
        assignee: 'Nicht festgelegt',
        dueDate: 'Nicht festgelegt',
        priority: 'Niedrig',
        completed: false
      }
    ],
    transcript: [
      {
        id: 'seg-1',
        speaker: 'Sarah Lindner',
        startTime: 0,
        endTime: 24,
        text: 'Guten Morgen zusammen! Willkommen zum Sprint Planning für unseren großen Q1 Release. Heute müssen wir die Kernpunkte für die Transkription und das UI festzurren.'
      },
      {
        id: 'seg-2',
        speaker: 'Maximilian Koch',
        startTime: 25,
        endTime: 68,
        text: 'Moin Sarah! Aus Entwicklersicht steht die Whisper API Integration weitgehend. Wir erreichen eine Genauigkeit von über 96 Prozent bei deutscher und englischer Sprache. Ich brauche noch bis Freitag für das Timeout-Handling.'
      },
      {
        id: 'seg-3',
        speaker: 'Anna Weber',
        startTime: 69,
        endTime: 112,
        text: 'Super! Auf Designseite ist das moderne Dashboard im Notion-Stil fertiggestellt. Wir unterstützen sowohl Light- als auch Dark-Mode mit nahtloser Umschaltung und synchronisierter Text-Hervorhebung.'
      },
      {
        id: 'seg-4',
        speaker: 'Sarah Lindner',
        startTime: 113,
        endTime: 154,
        text: 'Klasse Fortschritt. Lass uns festhalten: Max liefert die Pipeline bis Freitag, Anna finalisiert die Design-Tokens bis 18. Dezember, und wir peilen den Soft-Launch für den 10. Januar an.'
      },
      {
        id: 'seg-5',
        speaker: 'Maximilian Koch',
        startTime: 155,
        endTime: 184,
        text: 'Klingt nach einem hervorragenden Plan. Ich starte direkt mit dem PR.'
      }
    ]
  },
  {
    id: 'call-2',
    title: 'Customer Onboarding: Acme Corp Enterprise (Teams)',
    date: '14. Dezember 2026',
    duration: 145, // 2 min 25 sec
    participants: [
      { name: 'David Miller', role: 'CSM' },
      { name: 'Elena Rostova', role: 'CTO, Acme' },
      { name: 'Marcus Vogt', role: 'Solutions' }
    ],
    language: 'en',
    status: 'ready',
    isSample: true,
    audioDurationFormatted: '02:25',
    summary: {
      executiveSummary: 'Acme Corp initiated their enterprise integration for CallSummarizer across 250 active licenses. Key requirements include automated webhook delivery into Notion databases and SSO via Okta. Security audit checklist was delivered with full compliance approval expected by next Monday.',
      technicalSummary: `[SALESFORCE TECH SUMMARY]
📌 Call: Customer Onboarding: Acme Corp Enterprise (Teams) | Dec 14, 2026
👥 Participants: David Miller (CSM), Elena Rostova (CTO, Acme), Marcus Vogt (Solutions)

⚙️ ARCHITECTURE & INTEGRATION:
• Identity & SSO: Okta SAML 2.0 integration across 250 enterprise seats. Metadata XML & test certs shared.
• Webhooks: Automated summary delivery to Notion engineering hub using JSON schema v2 with Diarization timestamps.
• Data Compliance: 30-day automated raw audio purge policy enforced.

🎯 DECISIONS & MILESTONES:
• Staging SAML configuration and test login verification by Dec 18 (E. Rostova).
• Enterprise deployment scheduled for January 2027.

⚠️ OPEN ITEMS:
• Verification if custom fine-tuned acoustic vocabulary is required for proprietary terms.`,
      keyTopics: [
        'Enterprise Okta SAML 2.0 Single Sign-On setup',
        'Notion & Slack automated webhook triggers upon call conclusion',
        'Data retention policy: Auto-delete raw audio after 30 days'
      ],
      decisions: [
        'Acme Corp will deploy the desktop & web apps starting January 2027.',
        'Audio files will be purged automatically after 30 days per internal compliance.',
        'Webhook payload will follow JSON schema v2 with Diarization timestamps.'
      ],
      openQuestions: [
        'Does Acme require custom fine-tuned vocabulary for medical jargon?'
      ],
      nextSteps: [
        'Marcus sends Okta integration manual and metadata XML today.',
        'Elena configures SAML test environment by Friday, Dec 18.',
        'David schedules technical check-in for next Monday.'
      ]
    },
    actionItems: [
      {
        id: 'todo-201',
        task: 'Send Okta SSO documentation and test certificates',
        assignee: 'Marcus Vogt',
        dueDate: '16. Dezember 2026',
        priority: 'Hoch',
        completed: true
      },
      {
        id: 'todo-202',
        task: 'Configure SAML staging tenant and verify test logins',
        assignee: 'Elena Rostova',
        dueDate: '18. Dezember 2026',
        priority: 'Hoch',
        completed: false
      },
      {
        id: 'todo-203',
        task: 'Set up Notion workspace integration template for meeting summaries',
        assignee: 'David Miller',
        dueDate: '21. Dezember 2026',
        priority: 'Mittel',
        completed: false
      }
    ],
    transcript: [
      {
        id: 'seg-201',
        speaker: 'David Miller',
        startTime: 0,
        endTime: 30,
        text: 'Hello Elena, thanks for joining today! We are thrilled to kick off the onboarding for Acme Corp. Marcus and I will walk you through security and webhook configuration.'
      },
      {
        id: 'seg-202',
        speaker: 'Elena Rostova',
        startTime: 31,
        endTime: 85,
        text: 'Thank you David. Our top priority is seamless Okta SSO integration and automated summary forwarding into our central Notion engineering hub.'
      },
      {
        id: 'seg-203',
        speaker: 'Marcus Vogt',
        startTime: 86,
        endTime: 145,
        text: 'Both features are standard in CallSummarizer. I will forward the SAML certificates and the Notion template right after this meeting. We are all set for next week!'
      }
    ]
  }
];
