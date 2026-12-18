import { describe, expect, it } from 'vitest';
import {
  buildGeminiCliArgs,
  geminiApprovalMode,
  isYoloDisabledError,
  verbatimCliSettings,
  verbatimToolPolicy
} from './geminiCliArgs';

describe('gemini CLI args', () => {
  it('uses read-only plan mode for text-only prompts and never YOLO', () => {
    const args = buildGeminiCliArgs('gemini-3.1-flash-lite', 'Rewrite this.');
    expect(args).toContain('plan');
    expect(args).not.toContain('yolo');
    expect(geminiApprovalMode(false)).toBe('plan');
  });

  it('uses auto_edit when a recording directory is attached', () => {
    const args = buildGeminiCliArgs('gemini-3.1-flash-lite', 'Transcribe.', {
      includeDir: '/tmp/job'
    });
    expect(args).toContain('auto_edit');
    expect(args).toContain('--include-directories');
    expect(args).not.toContain('yolo');
  });

  it('attaches a tool policy when one is provided', () => {
    const args = buildGeminiCliArgs('gemini-3.1-flash-lite', 'Rewrite this.', {
      policyPath: '/tmp/job/tools.toml'
    });
    expect(args).toContain('--policy');
    expect(args).toContain('/tmp/job/tools.toml');
  });

  it('denies web search for text, and keeps file reads for recordings', () => {
    const text = verbatimToolPolicy(false);
    expect(text).toContain('toolName = "google_web_search"');
    expect(text).toContain('toolName = "read_file"');
    expect(text).not.toContain('toolName = "*"');
    const recording = verbatimToolPolicy(true);
    expect(recording).toContain('google_web_search');
    expect(recording).not.toContain('read_file');
  });

  it('lowers thinking for every model passed to the CLI', () => {
    const settings = JSON.parse(verbatimCliSettings(['gemini-3.8-flash', 'gemini-3.8-flash', '']));
    expect(settings.modelConfigs.overrides).toEqual([
      {
        match: { model: 'gemini-3.8-flash' },
        modelConfig: {
          generateContentConfig: { thinkingConfig: { thinkingLevel: 'LOW', thinkingBudget: 0 } }
        }
      }
    ]);
  });

  it('detects a disabled YOLO setting in CLI output', () => {
    expect(isYoloDisabledError('YOLO mode is disabled by the "disableYolo" setting.')).toBe(true);
    expect(isYoloDisabledError('quota exceeded')).toBe(false);
  });
});
