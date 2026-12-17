import { StarterPrompt } from './types';

export const PROMPTS_CHAT_PACK: StarterPrompt[] = [
  {
    id: 'pack-pc-linux-terminal',
    title: 'Linux Terminal',
    content:
      'I want you to act as a Linux terminal. I will type commands and you will reply with what the terminal should show. Only output terminal output, no explanations, unless I write a command that needs a human note. My first command is {{command}}.',
    license: 'cc0',
    sourceUrl: 'https://github.com/f/prompts.chat',
    licenseNote: 'CC0 1.0 — prompts.chat / Awesome ChatGPT Prompts',
    tags: ['roleplay', 'cli'],
    category: 'prompts.chat'
  },
  {
    id: 'pack-pc-translator',
    title: 'English Translator and Improver',
    content:
      'I want you to act as an English translator, spelling corrector and improver. I will speak to you in any language and you will detect the language, translate it and answer in English, improved and more literary. Keep the meaning. My text is {{text}}.',
    license: 'cc0',
    sourceUrl: 'https://github.com/f/prompts.chat',
    licenseNote: 'CC0 1.0 — prompts.chat / Awesome ChatGPT Prompts',
    tags: ['language'],
    category: 'prompts.chat'
  },
  {
    id: 'pack-pc-travel',
    title: 'Travel Guide',
    content:
      'I want you to act as a travel guide. I will write a location and you will suggest places to visit nearby. Also suggest similar places if they fit. Location: {{location}}.',
    license: 'cc0',
    sourceUrl: 'https://github.com/f/prompts.chat',
    licenseNote: 'CC0 1.0 — prompts.chat / Awesome ChatGPT Prompts',
    tags: ['travel'],
    category: 'prompts.chat'
  }
];
