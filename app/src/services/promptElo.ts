import { AppSettings, PromptTestCase, PromptWriterDraft, PromptWriterResult } from '../types';
import { addTokenUsage, EMPTY_TOKEN_USAGE, generateGeminiJson, TokenUsage } from './gemini';
import { loadPromptStudioSettings } from './promptStudio';
import { runPlayground, wouldExceedTokenLimit } from './promptPlayground';
import { runPromptWriter } from './promptWriter';

export const ELO_K = 32;
export const ELO_START = 1000;
export const DEFAULT_VARIANT_COUNT = 3;

export interface EloVariant {
  id: string;
  prompt: string;
  techniques: PromptWriterResult['techniques'];
  rating: number;
  wins: number;
  losses: number;
  ties: number;
}

export interface EloMatch {
  a: string;
  b: string;
  winner: 'A' | 'B' | 'tie';
  reason: string;
}

export interface EloRanking {
  variants: EloVariant[];
  matches: EloMatch[];
  usage: TokenUsage;
}

export function expectedScore(ratingA: number, ratingB: number): number {
  return 1 / (1 + 10 ** ((ratingB - ratingA) / 400));
}

export function applyEloResult(
  ratingA: number,
  ratingB: number,
  winner: 'A' | 'B' | 'tie',
  k = ELO_K
): { ratingA: number; ratingB: number } {
  const expA = expectedScore(ratingA, ratingB);
  const expB = expectedScore(ratingB, ratingA);
  if (winner === 'tie') {
    return { ratingA: ratingA + k * (0.5 - expA), ratingB: ratingB + k * (0.5 - expB) };
  }
  if (winner === 'A') {
    return { ratingA: ratingA + k * (1 - expA), ratingB: ratingB + k * (0 - expB) };
  }
  return { ratingA: ratingA + k * (0 - expA), ratingB: ratingB + k * (1 - expB) };
}

const JUDGE_SYSTEM = `You compare two prompts (A and B) for the same task. Prefer the clearer, more complete, less invented prompt. Do not invent facts. Reply ONLY JSON: {"winner":"A"|"B"|"tie","reason":"string"}`;

export async function judgePromptPair(opts: {
  task: string;
  promptA: string;
  promptB: string;
  sampleOutputA?: string;
  sampleOutputB?: string;
  appSettings?: AppSettings;
  apiKey?: string;
  model?: string;
}): Promise<{ winner: 'A' | 'B' | 'tie'; reason: string; usage: TokenUsage }> {
  const userText = [
    `TASK:\n${opts.task}`,
    `PROMPT A:\n${opts.promptA}`,
    `PROMPT B:\n${opts.promptB}`,
    opts.sampleOutputA ? `SAMPLE OUTPUT A:\n${opts.sampleOutputA}` : '',
    opts.sampleOutputB ? `SAMPLE OUTPUT B:\n${opts.sampleOutputB}` : ''
  ]
    .filter(Boolean)
    .join('\n\n');
  const generated = await generateGeminiJson<{ winner?: string; reason?: string }>({
    settings: opts.appSettings,
    apiKey: opts.apiKey,
    model: opts.model,
    systemInstruction: JUDGE_SYSTEM,
    userText,
    temperature: 0
  });
  const winnerRaw = String(generated.data.winner || 'tie').toUpperCase();
  const winner: 'A' | 'B' | 'tie' = winnerRaw === 'A' || winnerRaw === 'B' ? winnerRaw : 'tie';
  return {
    winner,
    reason: String(generated.data.reason || '').trim() || 'No reason.',
    usage: generated.usage
  };
}

export async function runVariantElo(opts: {
  draft: PromptWriterDraft;
  count?: number;
  tests?: PromptTestCase[];
  appSettings?: AppSettings;
  apiKey?: string;
  model?: string;
}): Promise<EloRanking> {
  const count = Math.min(8, Math.max(2, opts.count || DEFAULT_VARIANT_COUNT));
  const limit = loadPromptStudioSettings().tokenLimitPerRun;
  let usage = EMPTY_TOKEN_USAGE;
  const variants: EloVariant[] = [];

  for (let i = 0; i < count; i++) {
    const generated = await runPromptWriter({
      draft: opts.draft,
      appSettings: opts.appSettings,
      apiKey: opts.apiKey,
      model: opts.model,
      temperature: 0.7
    });
    usage = addTokenUsage(usage, generated.usage);
    if (usage.totalTokens >= limit) throw new Error('tokenLimitReached');
    variants.push({
      id: `var-${i + 1}`,
      prompt: generated.result.prompt,
      techniques: generated.result.techniques,
      rating: ELO_START,
      wins: 0,
      losses: 0,
      ties: 0
    });
  }

  const tests = (opts.tests || []).slice(0, 5);
  const outputs: Record<string, Record<string, string>> = {};
  for (const test of tests) {
    outputs[test.id] = {};
    for (const variant of variants) {
      const nextChars = variant.prompt.length + JSON.stringify(test.inputs).length;
      if (wouldExceedTokenLimit(usage, nextChars, limit)) throw new Error('tokenLimitReached');
      const ran = await runPlayground({
        template: variant.prompt,
        inputs: test.inputs,
        appSettings: opts.appSettings,
        apiKey: opts.apiKey,
        model: opts.model,
        used: usage
      });
      usage = addTokenUsage(usage, ran.usage);
      outputs[test.id][variant.id] = ran.text;
    }
  }

  const matches: EloMatch[] = [];
  for (let i = 0; i < variants.length; i++) {
    for (let j = i + 1; j < variants.length; j++) {
      const a = variants[i];
      const b = variants[j];
      const firstTest = tests[0];
      const judged = await judgePromptPair({
        task: opts.draft.task,
        promptA: a.prompt,
        promptB: b.prompt,
        sampleOutputA: firstTest ? outputs[firstTest.id]?.[a.id] : undefined,
        sampleOutputB: firstTest ? outputs[firstTest.id]?.[b.id] : undefined,
        appSettings: opts.appSettings,
        apiKey: opts.apiKey,
        model: opts.model
      });
      usage = addTokenUsage(usage, judged.usage);
      matches.push({ a: a.id, b: b.id, winner: judged.winner, reason: judged.reason });
      const next = applyEloResult(a.rating, b.rating, judged.winner);
      a.rating = next.ratingA;
      b.rating = next.ratingB;
      if (judged.winner === 'A') {
        a.wins += 1;
        b.losses += 1;
      } else if (judged.winner === 'B') {
        b.wins += 1;
        a.losses += 1;
      } else {
        a.ties += 1;
        b.ties += 1;
      }
      if (usage.totalTokens >= limit) {
        return {
          variants: [...variants].sort((left, right) => right.rating - left.rating),
          matches,
          usage
        };
      }
    }
  }

  return {
    variants: [...variants].sort((left, right) => right.rating - left.rating),
    matches,
    usage
  };
}
