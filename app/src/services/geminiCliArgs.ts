export type GeminiApprovalMode = 'plan' | 'auto_edit' | 'default';

export function geminiApprovalMode(hasAttachments: boolean): GeminiApprovalMode {
  return hasAttachments ? 'auto_edit' : 'plan';
}

export function buildGeminiCliArgs(
  model: string,
  prompt: string,
  opts?: { includeDir?: string; approvalMode?: GeminiApprovalMode }
): string[] {
  const mode = opts?.approvalMode || geminiApprovalMode(Boolean(opts?.includeDir));
  const args = ['-m', model, '-o', 'json', '-p', prompt, '--skip-trust', '--approval-mode', mode];
  if (opts?.includeDir) args.push('--include-directories', opts.includeDir);
  return args;
}

export function isYoloDisabledError(message: string): boolean {
  return /YOLO mode is disabled|disableYolo/i.test(message);
}
