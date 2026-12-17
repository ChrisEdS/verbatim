export type GeminiCliEnvelope = {
  response?: unknown;
  error?: { message?: string };
};

function parseJsonObject(raw: string): unknown {
  const trimmed = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1));
    }
    throw new Error('Gemini CLI hat kein gültiges JSON geliefert.');
  }
}

export function looksLikeModelJson(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return (
    'transcript' in record ||
    'executiveSummary' in record ||
    'summary' in record ||
    'text' in record ||
    'actionItems' in record
  );
}

export function hasUsefulModelJson(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  if (typeof record.text === 'string' && record.text.trim()) return true;
  if (typeof record.executiveSummary === 'string' && record.executiveSummary.trim()) return true;
  if (typeof record.summary === 'string' && record.summary.trim()) return true;
  if (record.summary && typeof record.summary === 'object') {
    const exec = (record.summary as { executiveSummary?: unknown }).executiveSummary;
    if (typeof exec === 'string' && exec.trim()) return true;
  }
  if (typeof record.transcript === 'string' && record.transcript.trim()) return true;
  if (Array.isArray(record.transcript) && record.transcript.length > 0) return true;
  if (Array.isArray(record.actionItems) && record.actionItems.length > 0) return true;
  return false;
}

export function parseCliEnvelope(raw: string, stderr = ''): { json: unknown; raw: string } {
  const sliced = raw.includes('{') ? raw.slice(raw.indexOf('{')) : raw.trim();
  if (!sliced) {
    throw new Error(cliEmptyMessage(stderr));
  }

  const parsed = parseJsonObject(sliced);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error(cliEmptyMessage(stderr));
  }

  const envelope = parsed as GeminiCliEnvelope;
  if (envelope.error?.message) {
    throw new Error(joinError(envelope.error.message, stderr));
  }

  if (!('response' in envelope) && looksLikeModelJson(envelope)) {
    return { json: envelope, raw: sliced };
  }

  const response = envelope.response;
  if (response === undefined || response === null) {
    throw new Error(cliEmptyMessage(stderr));
  }
  if (typeof response === 'object') {
    if (!hasUsefulModelJson(response) && !looksLikeModelJson(response)) {
      throw new Error(cliEmptyMessage(stderr));
    }
    return { json: response, raw: JSON.stringify(response) };
  }

  const text = String(response).trim();
  if (!text) {
    throw new Error(cliEmptyMessage(stderr));
  }
  return { json: parseJsonObject(text), raw: text };
}

function cliEmptyMessage(stderr: string): string {
  const detail = stderr.replace(/\s+/g, ' ').trim();
  return detail
    ? `Gemini CLI hat eine leere Antwort geliefert. ${detail}`
    : 'Gemini CLI hat eine leere Antwort geliefert.';
}

function joinError(message: string, stderr: string): string {
  const detail = stderr.replace(/\s+/g, ' ').trim();
  if (!detail || message.includes(detail)) return message;
  return `${message} ${detail}`;
}
