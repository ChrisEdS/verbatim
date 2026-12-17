import { StarterPrompt } from './types';

export const AWESOME_PROMPTS_PACK: StarterPrompt[] = [
  {
    id: 'pack-ab-costar',
    title: 'CO-STAR prompt frame',
    content:
      'Context: {{context}}\nObjective: {{objective}}\nStyle: {{style}}\nTone: {{tone}}\nAudience: {{audience}}\nResponse format: {{format}}\n\nWrite the answer that satisfies the objective. Invent no facts. Mark unknowns as {{unknown}}.',
    license: 'gpl-3.0',
    sourceUrl: 'https://github.com/ai-boost/awesome-prompts',
    licenseNote: 'GPL-3.0 — adapted from ai-boost/awesome-prompts',
    tags: ['framework'],
    category: 'awesome-prompts'
  },
  {
    id: 'pack-ab-risen',
    title: 'RISEN prompt frame',
    content:
      'Role: {{role}}\nInstructions: {{instructions}}\nSteps: {{steps}}\nEnd goal: {{end_goal}}\nNarrowing: {{constraints}}\n\nFollow the steps in order. Do not add facts that were not given.',
    license: 'gpl-3.0',
    sourceUrl: 'https://github.com/ai-boost/awesome-prompts',
    licenseNote: 'GPL-3.0 — adapted from ai-boost/awesome-prompts',
    tags: ['framework'],
    category: 'awesome-prompts'
  }
];
