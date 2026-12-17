export const AI_STYLE_MAX_FILE_BYTES = 2 * 1024 * 1024;
export const AI_STYLE_MAX_TEXT_CHARS = 80_000;
export const AI_STYLE_IMPORT_ACCEPT =
  '.txt,.md,.markdown,.text,.html,.htm,.csv,.json,.docx,.odt,.rtf,text/plain,text/markdown,text/html,text/csv,application/json,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.oasis.opendocument.text,application/rtf';

export class AiStyleFileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AiStyleFileError';
  }
}

export type AiStyleExportKind = 'txt' | 'md';

const TEXT_EXT = new Set(['txt', 'md', 'markdown', 'text', 'csv', 'json']);
const HTML_EXT = new Set(['html', 'htm']);

export function fileExtension(name: string): string {
  const match = name.trim().toLowerCase().match(/\.([a-z0-9]+)$/);
  return match?.[1] || '';
}

export function stemFileName(name: string): string {
  const base = name.split(/[/\\]/).pop()?.trim() || 'klartext';
  return base.replace(/\.[a-z0-9]+$/i, '') || 'klartext';
}

export function exportFileName(sourceName: string | undefined, kind: AiStyleExportKind): string {
  const raw = sourceName?.trim();
  const stem = stemFileName(raw || 'klartext');
  const safe = stem.replace(/[^\p{L}\p{N}.-]+/gu, '_').replace(/^_+|_+$/g, '') || 'klartext';
  return raw ? `${safe}-klartext.${kind}` : `klartext.${kind}`;
}

export function buildExportBody(opts: {
  text: string;
  kind: AiStyleExportKind;
  title?: string;
  changes?: string[];
  uncertainties?: string[];
  changesLabel?: string;
  uncertaintiesLabel?: string;
}): string {
  const body = opts.text.replace(/\s+$/, '');
  if (opts.kind === 'txt') return `${body}\n`;

  const parts = [`# ${opts.title || 'Klartext'}`, '', body];
  if (opts.changes?.length) {
    parts.push('', `## ${opts.changesLabel || 'Änderungen'}`, ...opts.changes.map(item => `- ${item}`));
  }
  if (opts.uncertainties?.length) {
    parts.push('', `## ${opts.uncertaintiesLabel || 'Unsicherheiten'}`, ...opts.uncertainties.map(item => `- ${item}`));
  }
  return `${parts.join('\n')}\n`;
}

export function downloadTextFile(filename: string, text: string, mime: string): void {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 500);
}

export async function readImportedDocument(
  file: File,
  language: 'de' | 'en' = 'de'
): Promise<{ text: string; fileName: string }> {
  if (!file || file.size === 0) {
    throw new AiStyleFileError(language === 'en' ? 'The file is empty.' : 'Die Datei ist leer.');
  }
  if (file.size > AI_STYLE_MAX_FILE_BYTES) {
    throw new AiStyleFileError(
      language === 'en'
        ? 'The file is larger than 2 MB.'
        : 'Die Datei ist größer als 2 MB.'
    );
  }

  const name = file.name || 'document.txt';
  const ext = fileExtension(name);
  const bytes = new Uint8Array(await file.arrayBuffer());
  rejectBinaryDocument(bytes, ext, language);

  let text = '';
  if (ext === 'docx' || file.type.includes('wordprocessingml')) {
    text = await textFromDocx(bytes, language);
  } else if (ext === 'odt' || file.type.includes('opendocument.text')) {
    text = await textFromOdt(bytes, language);
  } else if (ext === 'rtf' || file.type === 'application/rtf') {
    text = textFromRtf(decodeUtf8(bytes));
  } else if (HTML_EXT.has(ext) || file.type === 'text/html') {
    text = textFromHtml(decodeUtf8(bytes));
  } else if (!ext || TEXT_EXT.has(ext) || file.type.startsWith('text/') || file.type === 'application/json') {
    text = decodeUtf8(bytes);
  } else {
    throw unsupportedError(language);
  }

  text = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trim();
  if (!text) {
    throw new AiStyleFileError(
      language === 'en' ? 'No readable text in this file.' : 'In dieser Datei steckt kein lesbarer Text.'
    );
  }
  if (text.length > AI_STYLE_MAX_TEXT_CHARS) {
    text = `${text.slice(0, AI_STYLE_MAX_TEXT_CHARS)}\n`;
  }
  return { text, fileName: name };
}

function unsupportedError(language: 'de' | 'en'): AiStyleFileError {
  return new AiStyleFileError(
    language === 'en'
      ? 'Use TXT, Markdown, HTML, Word (.docx), OpenDocument or RTF. PDF is not supported.'
      : 'Bitte TXT, Markdown, HTML, Word (.docx), OpenDocument oder RTF. PDF geht nicht.'
  );
}

function rejectBinaryDocument(bytes: Uint8Array, ext: string, language: 'de' | 'en'): void {
  if (ext === 'pdf' || startsWith(bytes, '%PDF')) {
    throw new AiStyleFileError(
      language === 'en'
        ? 'PDF is not supported. Export the text or save as Word/Markdown first.'
        : 'PDF wird nicht unterstützt. Speichere den Text zuerst als Word oder Markdown.'
    );
  }
  if (ext === 'doc' || (bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0)) {
    throw new AiStyleFileError(
      language === 'en'
        ? 'Old .doc files are not supported. Save as .docx or TXT.'
        : 'Alte .doc-Dateien gehen nicht. Speichere als .docx oder TXT.'
    );
  }
}

function startsWith(bytes: Uint8Array, ascii: string): boolean {
  if (bytes.length < ascii.length) return false;
  for (let i = 0; i < ascii.length; i += 1) {
    if (bytes[i] !== ascii.charCodeAt(i)) return false;
  }
  return true;
}

function decodeUtf8(bytes: Uint8Array): string {
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
}

export function textFromHtml(html: string): string {
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return (doc.body?.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
  }
  return html
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export function textFromRtf(raw: string): string {
  return raw
    .replace(/\\'[0-9a-fA-F]{2}/g, ' ')
    .replace(/\\par[d]?/g, '\n')
    .replace(/\\tab/g, '\t')
    .replace(/\\[a-zA-Z]+-?\d* ?/g, '')
    .replace(/[{}]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function textFromOfficeXml(xml: string): string {
  return decodeXml(
    xml
      .replace(/<\/w:p>/g, '\n')
      .replace(/<\/text:p>/g, '\n')
      .replace(/<\/text:h>/g, '\n')
      .replace(/<w:tab\/>/g, '\t')
      .replace(/<text:tab\/>/g, '\t')
      .replace(/<text:line-break\/>/g, '\n')
      .replace(/<w:br\b[^>]*\/>/g, '\n')
      .replace(/<[^>]+>/g, '')
  )
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function decodeXml(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, code) => String.fromCharCode(parseInt(code, 16)));
}

async function textFromDocx(bytes: Uint8Array, language: 'de' | 'en'): Promise<string> {
  const xml = await readZipText(bytes, 'word/document.xml');
  if (!xml) throw new AiStyleFileError(language === 'en' ? 'Could not read this Word file.' : 'Die Word-Datei konnte nicht gelesen werden.');
  return textFromOfficeXml(xml);
}

async function textFromOdt(bytes: Uint8Array, language: 'de' | 'en'): Promise<string> {
  const xml = await readZipText(bytes, 'content.xml');
  if (!xml) throw new AiStyleFileError(language === 'en' ? 'Could not read this OpenDocument file.' : 'Die OpenDocument-Datei konnte nicht gelesen werden.');
  return textFromOfficeXml(xml);
}

export async function readZipText(bytes: Uint8Array, path: string): Promise<string | null> {
  const entry = findZipEntry(bytes, path);
  if (!entry) return null;
  const raw = entry.method === 0 ? entry.data : await inflateRaw(entry.data);
  return decodeUtf8(raw);
}

function findZipEntry(bytes: Uint8Array, path: string): { method: number; data: Uint8Array } | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const eocd = findEocd(view, bytes.length);
  if (eocd < 0) return null;
  const count = u16(view, eocd + 10);
  let offset = u32(view, eocd + 16);
  const decoder = new TextDecoder('utf-8');
  for (let i = 0; i < count && offset + 46 <= bytes.length; i += 1) {
    if (u32(view, offset) !== 0x02014b50) break;
    const method = u16(view, offset + 10);
    const compSize = u32(view, offset + 20);
    const nameLen = u16(view, offset + 28);
    const extraLen = u16(view, offset + 30);
    const commentLen = u16(view, offset + 32);
    const localOffset = u32(view, offset + 42);
    const name = decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLen));
    if (name === path || name.endsWith(`/${path}`)) {
      if (u32(view, localOffset) !== 0x04034b50) return null;
      const localNameLen = u16(view, localOffset + 26);
      const localExtraLen = u16(view, localOffset + 28);
      const dataStart = localOffset + 30 + localNameLen + localExtraLen;
      return { method, data: bytes.subarray(dataStart, dataStart + compSize) };
    }
    offset += 46 + nameLen + extraLen + commentLen;
  }
  return null;
}

function findEocd(view: DataView, length: number): number {
  const min = Math.max(0, length - 65557);
  for (let i = length - 22; i >= min; i -= 1) {
    if (u32(view, i) === 0x06054b50) return i;
  }
  return -1;
}

function u16(view: DataView, offset: number): number {
  return view.getUint16(offset, true);
}

function u32(view: DataView, offset: number): number {
  return view.getUint32(offset, true);
}

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytesAsBuffer(data)]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export function buildStoredZip(path: string, content: string): Uint8Array {
  const name = new TextEncoder().encode(path);
  const data = new TextEncoder().encode(content);
  const crc = crc32(data);
  const local = new Uint8Array(30 + name.length + data.length);
  const localView = new DataView(local.buffer);
  localView.setUint32(0, 0x04034b50, true);
  localView.setUint16(4, 20, true);
  localView.setUint32(14, crc, true);
  localView.setUint32(18, data.length, true);
  localView.setUint32(22, data.length, true);
  localView.setUint16(26, name.length, true);
  local.set(name, 30);
  local.set(data, 30 + name.length);

  const central = new Uint8Array(46 + name.length);
  const centralView = new DataView(central.buffer);
  centralView.setUint32(0, 0x02014b50, true);
  centralView.setUint16(4, 20, true);
  centralView.setUint16(6, 20, true);
  centralView.setUint32(16, crc, true);
  centralView.setUint32(20, data.length, true);
  centralView.setUint32(24, data.length, true);
  centralView.setUint16(28, name.length, true);
  central.set(name, 46);

  const eocd = new Uint8Array(22);
  const eocdView = new DataView(eocd.buffer);
  eocdView.setUint32(0, 0x06054b50, true);
  eocdView.setUint16(8, 1, true);
  eocdView.setUint16(10, 1, true);
  eocdView.setUint32(12, central.length, true);
  eocdView.setUint32(16, local.length, true);

  const out = new Uint8Array(local.length + central.length + eocd.length);
  out.set(local, 0);
  out.set(central, local.length);
  out.set(eocd, local.length + central.length);
  return out;
}

function bytesAsBuffer(data: Uint8Array): ArrayBuffer {
  return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
}

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i += 1) {
    crc ^= data[i];
    for (let bit = 0; bit < 8; bit += 1) {
      const take = crc & 1;
      crc >>>= 1;
      if (take) crc ^= 0xedb88320;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}
