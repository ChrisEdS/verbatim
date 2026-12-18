import { execFile, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';

import { DEFAULT_GEMINI_MODEL, GEMINI_CLI_MODELS } from '../src/data/geminiModels';
import { MAX_INLINE_MB, MAX_JSON_BODY_BYTES } from '../src/data/uploadLimits';
import { parseCliEnvelope } from '../src/services/geminiCliEnvelope';
import {
  buildGeminiCliArgs,
  isYoloDisabledError,
  verbatimCliSettings,
  verbatimToolPolicy,
  type GeminiApprovalMode
} from '../src/services/geminiCliArgs';

const DEFAULT_MODEL = DEFAULT_GEMINI_MODEL;
const FALLBACK_MODELS = GEMINI_CLI_MODELS.map(model => model.id);
const MAX_BODY_BYTES = MAX_JSON_BODY_BYTES;
const MAX_PROMPT_CHARS = 120_000;

type GenerateBody = {
  prompt?: string;
  model?: string;
  audioBase64?: string;
  mimeType?: string;
  fileName?: string;
};

let cliQueue: Promise<unknown> = Promise.resolve();

function enqueueCli<T>(work: () => Promise<T>): Promise<T> {
  const run = cliQueue.then(work, work);
  cliQueue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

export function geminiCliMiddleware() {
  return createHandler();
}

export function geminiCliPlugin(): Plugin {
  const handler = geminiCliMiddleware();
  return {
    name: 'gemini-cli-bridge',
    configureServer(server) {
      server.middlewares.use(handler);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler);
    }
  };
}

function isLocalRequest(req: IncomingMessage): boolean {
  const addr = req.socket.remoteAddress || '';
  return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1' || addr === '';
}

function createHandler() {
  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const url = req.url?.split('?')[0] || '';
    if (!url.startsWith('/api/gemini')) {
      next();
      return;
    }
    if (!isLocalRequest(req)) {
      sendJson(res, 403, { error: 'Gemini CLI Bridge nur von localhost.' });
      return;
    }

    if (req.method === 'GET' && url === '/api/gemini/status') {
      void sendJson(res, 200, getStatus());
      return;
    }

    if (req.method === 'POST' && url === '/api/gemini/generate') {
      void (async () => {
        try {
          const body = await readJsonBody<GenerateBody>(req);
          const result = await enqueueCli(() => runGeminiGenerate(body));
          sendJson(res, 200, result);
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Gemini CLI failed.';
          const quota = /quota|429|capacity/i.test(message);
          sendJson(res, quota ? 429 : 500, { error: message });
        }
      })();
      return;
    }

    sendJson(res, 404, { error: 'Not found' });
  };
}

function getStatus() {
  const bin = resolveGeminiBin();
  let email = '';
  try {
    const accountsPath = path.join(os.homedir(), '.gemini', 'google_accounts.json');
    const accounts = JSON.parse(readFileSync(accountsPath, 'utf8')) as { active?: string };
    email = accounts.active || '';
  } catch {
    email = '';
  }

  return {
    available: Boolean(bin),
    bin: bin || null,
    email,
    defaultModel: DEFAULT_MODEL,
    authenticated: Boolean(bin && email)
  };
}

async function runGeminiGenerate(body: GenerateBody): Promise<{ json: unknown; model: string; raw: string }> {
  const prompt = (body.prompt || '').trim();
  if (!prompt) {
    throw new Error('Prompt fehlt.');
  }
  if (prompt.length > MAX_PROMPT_CHARS) {
    throw new Error(`Prompt zu lang (max. ${MAX_PROMPT_CHARS} Zeichen).`);
  }

  const bin = resolveGeminiBin();
  if (!bin) {
    throw new Error('Gemini CLI nicht gefunden. Installiere sie mit `npm install -g @google/gemini-cli` und führe `gemini` einmal aus.');
  }

  const workDir = path.join(os.tmpdir(), 'verbatim', `job-${Date.now()}`);
  mkdirSync(workDir, { recursive: true });

  try {
    let fullPrompt = prompt;
    let includeDir: string | undefined;
    if (body.audioBase64) {
      const ext = extensionForMime(body.mimeType, body.fileName);
      const filePath = path.join(workDir, `recording${ext}`);
      writeFileSync(filePath, Buffer.from(body.audioBase64, 'base64'));
      fullPrompt = `Read the attached recording @${filePath}\n\n${prompt}`;
      includeDir = workDir;
    }

    const preferred = (body.model || '').trim();
    const models = unique([preferred, ...FALLBACK_MODELS].filter(Boolean));
    let lastError = '';
    const policyPath = path.join(workDir, 'tools.toml');
    const settingsPath = path.join(workDir, 'settings.json');
    writeFileSync(policyPath, verbatimToolPolicy(Boolean(includeDir)));
    writeFileSync(settingsPath, verbatimCliSettings(models));

    for (const model of models) {
      try {
        const spawned = await spawnGemini(bin, fullPrompt, model, workDir, policyPath, settingsPath, includeDir);
        const parsed = parseCliEnvelope(spawned.stdout, spawned.stderr);
        return { json: parsed.json, model, raw: parsed.raw };
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
        if (isQuotaError(lastError)) continue;
        throw err;
      }
    }

    throw new Error(lastError || 'Gemini CLI hat kein Ergebnis geliefert.');
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
}

function spawnGemini(
  bin: string,
  prompt: string,
  model: string,
  workDir: string,
  policyPath: string,
  settingsPath: string,
  includeDir?: string
): Promise<{ stdout: string; stderr: string }> {
  const modes: GeminiApprovalMode[] = includeDir ? ['auto_edit', 'plan'] : ['plan', 'auto_edit'];
  return spawnGeminiWithModes(bin, prompt, model, workDir, policyPath, settingsPath, includeDir, modes);
}

function spawnGeminiWithModes(
  bin: string,
  prompt: string,
  model: string,
  workDir: string,
  policyPath: string,
  settingsPath: string,
  includeDir: string | undefined,
  modes: GeminiApprovalMode[]
): Promise<{ stdout: string; stderr: string }> {
  const [mode, ...rest] = modes;
  if (!mode) {
    return Promise.reject(new Error('Gemini CLI ohne Ausgabe.'));
  }

  return spawnGeminiOnce(bin, prompt, model, workDir, policyPath, settingsPath, includeDir, mode).catch(err => {
    const message = err instanceof Error ? err.message : String(err);
    if (rest.length && (isYoloDisabledError(message) || /approval|YOLO/i.test(message))) {
      return spawnGeminiWithModes(bin, prompt, model, workDir, policyPath, settingsPath, includeDir, rest);
    }
    throw err;
  });
}

function spawnGeminiOnce(
  bin: string,
  prompt: string,
  model: string,
  workDir: string,
  policyPath: string,
  settingsPath: string,
  includeDir: string | undefined,
  approvalMode: GeminiApprovalMode
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const args = buildGeminiCliArgs(model, prompt, { includeDir, approvalMode, policyPath });

    execFile(
      bin,
      args,
      {
        // Empty job dir, not the home folder. Home makes the CLI attach a directory listing and search the web.
        cwd: process.env.VERBATIM_CLI_CWD || workDir,
        env: {
          ...process.env,
          CI: 'true',
          TERM: 'xterm-256color',
          GEMINI_CLI_TRUST_WORKSPACE: 'true',
          GEMINI_CLI_SYSTEM_SETTINGS_PATH: settingsPath,
          PATH: `${path.dirname(bin)}:/opt/homebrew/bin:/usr/local/bin:${process.env.PATH || ''}`
        },
        timeout: 5 * 60 * 1000,
        maxBuffer: 20 * 1024 * 1024
      },
      (error, stdout, stderr) => {
        const out = String(stdout || '').trim();
        const errText = String(stderr || '').trim();
        if (out) {
          resolve({ stdout: out.includes('{') ? out.slice(out.indexOf('{')) : out, stderr: errText });
          return;
        }
        reject(new Error(error?.message || errText || 'Gemini CLI ohne Ausgabe.'));
      }
    );
  });
}

function resolveGeminiBin(): string | null {
  if (process.env.GEMINI_CLI && fileExists(process.env.GEMINI_CLI)) {
    return process.env.GEMINI_CLI;
  }
  const candidates = [
    '/opt/homebrew/bin/gemini',
    '/usr/local/bin/gemini',
    path.join(os.homedir(), '.npm-global/bin/gemini')
  ];
  for (const candidate of candidates) {
    if (fileExists(candidate)) return candidate;
  }
  try {
    const found = execFileSync('which', ['gemini'], { encoding: 'utf8' }).trim();
    return found || null;
  } catch {
    return null;
  }
}

function fileExists(filePath: string): boolean {
  return existsSync(filePath);
}

function extensionForMime(mimeType?: string, fileName?: string): string {
  const fromName = fileName?.match(/\.[a-z0-9]+$/i)?.[0];
  if (fromName) return fromName;
  const mime = (mimeType || '').toLowerCase();
  if (mime.includes('mpeg') || mime.includes('mp3')) return '.mp3';
  if (mime.includes('wav')) return '.wav';
  if (mime.includes('mp4') || mime.includes('m4a') || mime.includes('aac')) return '.m4a';
  if (mime.includes('ogg')) return '.ogg';
  if (mime.includes('webm')) return '.webm';
  return '.webm';
}

function isQuotaError(message: string): boolean {
  return /quota|429|capacity|exhausted/i.test(message);
}

function unique(items: string[]): string[] {
  return [...new Set(items)];
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

function readJsonBody<T>(req: IncomingMessage): Promise<T> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error(`Die Datei ist zu groß für den lokalen Gemini-CLI-Bridge (max. ${MAX_INLINE_MB} MB).`));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8') || '{}';
        resolve(JSON.parse(raw) as T);
      } catch {
        reject(new Error('Ungültiger JSON-Request.'));
      }
    });
    req.on('error', reject);
  });
}
