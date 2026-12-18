export type GeminiApprovalMode = 'plan' | 'auto_edit' | 'default';

export function geminiApprovalMode(hasAttachments: boolean): GeminiApprovalMode {
  return hasAttachments ? 'auto_edit' : 'plan';
}

export function buildGeminiCliArgs(
  model: string,
  prompt: string,
  opts?: { includeDir?: string; approvalMode?: GeminiApprovalMode; policyPath?: string }
): string[] {
  const mode = opts?.approvalMode || geminiApprovalMode(Boolean(opts?.includeDir));
  const args = ['-m', model, '-o', 'json', '-p', prompt, '--skip-trust', '--approval-mode', mode];
  if (opts?.policyPath) args.push('--policy', opts.policyPath);
  if (opts?.includeDir) args.push('--include-directories', opts.includeDir);
  return args;
}

const ALWAYS_DENIED_TOOLS = [
  'google_web_search',
  'web_fetch',
  'run_shell_command',
  'write_file',
  'replace',
  'ask_user',
  'codebase_investigator',
  'cli_help',
  'enter_plan_mode',
  'exit_plan_mode',
  'activate_skill',
  'get_internal_docs'
];

const FILE_READ_TOOLS = ['read_file', 'read_many_files', 'list_directory', 'glob', 'grep_search'];

/** Gemini 3 defaults to high thinking, which turns a short Prompt Studio call into a minute of waiting. */
export function verbatimCliSettings(models: string[]): string {
  const unique = [...new Set(models.map(model => model.trim()).filter(Boolean))];
  return JSON.stringify(
    {
      modelConfigs: {
        overrides: unique.map(model => ({
          match: { model },
          modelConfig: {
            generateContentConfig: {
              thinkingConfig: { thinkingLevel: 'LOW', thinkingBudget: 0 }
            }
          }
        }))
      }
    },
    null,
    2
  );
}

/** Headless calls must answer from the prompt. A wildcard deny leaves an empty tool and the API rejects the request. */
export function verbatimToolPolicy(allowFileReads: boolean): string {
  const names = allowFileReads ? ALWAYS_DENIED_TOOLS : [...ALWAYS_DENIED_TOOLS, ...FILE_READ_TOOLS];
  return names
    .map(name => `[[rule]]\ntoolName = "${name}"\ndecision = "deny"\npriority = 999\n`)
    .join('\n');
}

export function isYoloDisabledError(message: string): boolean {
  return /YOLO mode is disabled|disableYolo/i.test(message);
}
