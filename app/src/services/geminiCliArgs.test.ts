import { describe, expect, it } from 'vitest';
import { buildGeminiCliArgs, geminiApprovalMode, isYoloDisabledError } from './geminiCliArgs';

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

  it('detects a disabled YOLO setting in CLI output', () => {
    expect(isYoloDisabledError('YOLO mode is disabled by the "disableYolo" setting.')).toBe(true);
    expect(isYoloDisabledError('quota exceeded')).toBe(false);
  });
});
