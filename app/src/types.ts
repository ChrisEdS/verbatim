export type Priority = 'Hoch' | 'Mittel' | 'Niedrig';

export type UiLanguage = 'de' | 'en';

export type MeetingTemplate = 'standard' | 'sales' | 'workshop' | 'one_on_one';

export type SummaryFocus = 'balanced' | 'tech' | 'sales' | 'todos';

export type TodoStatus = 'open' | 'in_progress' | 'done';

export interface ChecklistItem {
  id: string;
  text: string;
  completed: boolean;
}

export interface ActionItem {
  id: string;
  task: string;
  assignee: string;
  dueDate: string;
  priority: Priority;
  completed: boolean;
  status?: TodoStatus;
  description?: string;
  checklist?: ChecklistItem[];
  /** Set when the task was created from a call; the to-do still lives independently. */
  sourceCallId?: string;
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

export interface CallParticipant {
  name: string;
  role?: string;
}

export interface CallRecord {
  id: string;
  title: string;
  date: string;
  duration: number; // in seconds
  participants: CallParticipant[];
  language: 'de' | 'en';
  status: 'ready' | 'processing';
  summary: SummaryData;
  actionItems: ActionItem[];
  transcript: TranscriptSegment[];
  notes?: string;
  audioDurationFormatted?: string;
  audioUrl?: string;
  audioKey?: string;
  isSample?: boolean;
  template?: MeetingTemplate;
  summaryFocus?: SummaryFocus;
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

export type AppView =
  | 'home'
  | 'dashboard'
  | 'todos'
  | 'dictionary'
  | 'snippets'
  | 'style'
  | 'scratchpad'
  | 'aiStyle'
  | 'promptStudio'
  | 'settings';

export type PromptSource = 'own' | 'import';

export type PromptTechnique =
  | 'auto'
  | 'zero-shot'
  | 'few-shot'
  | 'chain-of-thought'
  | 'self-consistency'
  | 'prompt-chaining';

export type PromptWriterMode = 'write' | 'improve';

export type PromptStudioTab = 'writer' | 'library' | 'tests';

export interface PromptVariable {
  name: string;
  description?: string;
}

export interface PromptLabels {
  production?: string;
  draft?: string;
}

export interface LibraryPrompt {
  id: string;
  title: string;
  description: string;
  content: string;
  variables: PromptVariable[];
  tags: string[];
  category: string;
  language: UiLanguage;
  targetModel: string;
  technique: PromptTechnique;
  source: PromptSource;
  licenseNote: string;
  favorite: boolean;
  createdAt: string;
  updatedAt: string;
  currentVersionId: string;
  labels: PromptLabels;
}

export interface PromptVersion {
  id: string;
  promptId: string;
  version: number;
  title: string;
  description: string;
  content: string;
  variables: PromptVariable[];
  tags: string[];
  category: string;
  language: UiLanguage;
  targetModel: string;
  technique: PromptTechnique;
  changeNote: string;
  createdAt: string;
}

export interface PromptTestCase {
  id: string;
  promptId?: string;
  name: string;
  inputs: Record<string, string>;
  expected?: string;
  createdAt: string;
}

export interface PromptStudioSettings {
  schemaVersion: 1;
  starterPacksEnabled: boolean;
  tokenLimitPerRun: number;
}

export interface PromptWriterResult {
  prompt: string;
  techniques: Array<{ id: PromptTechnique; reason: string }>;
  variables: PromptVariable[];
  assumptions: string[];
  weaknesses: string[];
}

export interface PromptWriterDraft {
  mode: PromptWriterMode;
  task: string;
  targetModel: string;
  tone: string;
  outputFormat: string;
  examples: string;
  technique: PromptTechnique;
  existingPrompt: string;
  result: PromptWriterResult | null;
}

export type AiStyleLevel = 1 | 2 | 3;

export type DictationTone = 'formal' | 'casual' | 'very_casual' | 'excited';
export type DictationCleanup = 'none' | 'light' | 'medium';

export interface DictationStyleSettings {
  tone: DictationTone;
  cleanup: DictationCleanup;
}

export interface DictionaryEntry {
  id: string;
  word: string;
  misspelling?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Snippet {
  id: string;
  trigger: string;
  expansion: string;
  createdAt: string;
  updatedAt: string;
}

export interface Dictation {
  id: string;
  createdAt: string;
  rawText: string;
  displayText: string;
  audioKey?: string;
  undone?: boolean;
}

export interface ScratchNote {
  id: string;
  title: string;
  body: string;
  updatedAt: string;
}

export type AiProviderId = 'gemini-cli' | 'gemini-api' | 'openai' | 'anthropic' | 'local';

export interface AppSettings {
  aiProvider: AiProviderId;
  geminiApiKey: string;
  geminiModel?: string;
  openaiApiKey?: string;
  openaiModel?: string;
  anthropicApiKey?: string;
  anthropicModel?: string;
  localBaseUrl?: string;
  localModel?: string;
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
