import { AWESOME_PROMPTS_PACK } from './awesomePrompts';
import { PROMPTS_CHAT_PACK } from './promptsChat';
import { StarterPrompt } from './types';

export type { StarterLicense, StarterPrompt } from './types';

export const STARTER_PACKS: Array<{ id: string; title: string; license: 'cc0' | 'gpl-3.0'; prompts: StarterPrompt[] }> = [
  { id: 'prompts.chat', title: 'prompts.chat', license: 'cc0', prompts: PROMPTS_CHAT_PACK },
  { id: 'awesome-prompts', title: 'ai-boost/awesome-prompts', license: 'gpl-3.0', prompts: AWESOME_PROMPTS_PACK }
];
