export type Priority = 'Hoch' | 'Mittel' | 'Niedrig';

export type UiLanguage = 'de' | 'en';

export type MeetingTemplate = 'standard' | 'sales' | 'workshop' | 'one_on_one';

export interface ActionItem {
  id: string;
  task: string;
  assignee: string;
  dueDate: string;
  priority: Priority;
  completed: boolean;
}

export interface TranscriptSegment {
  id: string;
  speaker: string;
  startTime: number; // in seconds
  endTime: number; // in seconds
  text: string;
}

export interface SummaryData {
  executiveSummary: string;
  technicalSummary?: string;
  keyTopics: string[];
  decisions: string[];
  openQuestions: string[];
  nextSteps: string[];
}

export interface CallRecord {
  id: string;
  title: string;
  date: string;
  duration: number; // in seconds
  participants: string[];
  language: 'de' | 'en';
  status: 'ready' | 'processing';
  summary: SummaryData;
  actionItems: ActionItem[];
  transcript: TranscriptSegment[];
  notes?: string;
  audioDurationFormatted?: string;
  audioUrl?: string;
  template?: MeetingTemplate;
  trelloBoardUrl?: string;
}

export interface GoogleCliAuth {
  isAuthenticated: boolean;
  email: string;
  userName: string;
  authMethod: 'oauth_cli' | 'gcloud_adc' | 'api_key';
  activeModel: 'gemini-1.5-pro' | 'gemini-1.5-flash' | 'gemini-2.0-flash';
  projectId: string;
  lastVerified: string;
  statusText: string;
  apiKey?: string;
}

export interface AppSettings {
  aiProvider: 'gemini-cli' | 'openai' | 'anthropic';
  geminiApiKey: string;
  geminiModel?: string;
  openaiApiKey: string;
  anthropicApiKey: string;
  whisperApiKey: string;
  defaultLanguage: 'de' | 'en';
  uiLanguage?: UiLanguage;
  defaultExportFormat: 'markdown' | 'pdf' | 'email' | 'calendar';
  meetingTemplate?: MeetingTemplate;
  autoDeleteAudio?: boolean;
  desktopMode?: boolean;
  windowStyle?: 'macos' | 'windows';
  googleCliAuth?: GoogleCliAuth;
  trelloApiKey?: string;
  trelloToken?: string;
}
