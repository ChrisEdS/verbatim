import { CallRecord } from '../types';
import { buildSharedNote } from './share';

const TRELLO_API = 'https://api.trello.com/1';

export function trelloAuthorizeUrl(apiKey: string): string {
  const params = new URLSearchParams({
    expiration: 'never',
    scope: 'read,write',
    response_type: 'token',
    name: 'CallSummarizer',
    key: apiKey
  });
  return `https://trello.com/1/authorize?${params.toString()}`;
}

export function hasTrelloCredentials(apiKey?: string, token?: string): boolean {
  return Boolean(apiKey?.trim() && token?.trim());
}

export class TrelloError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TrelloError';
  }
}

export async function createTrelloBoardForCall(
  call: CallRecord,
  apiKey: string,
  token: string,
  lang: 'de' | 'en' = 'de'
): Promise<string> {
  const key = apiKey.trim();
  const tok = token.trim();
  if (!key || !tok) {
    throw new TrelloError(
      lang === 'de'
        ? 'Trello-Schlüssel oder Token fehlt. Trage beides unter Einstellungen ein.'
        : 'Trello key or token is missing. Add both in Settings.'
    );
  }

  const shared = buildSharedNote(call, lang);
  const board = await trelloPost<{ id: string; url: string }>('/boards', {
    name: `${call.title} · ${call.date}`,
    desc: shared.body.slice(0, 16000),
    defaultLists: 'false',
    prefs_permissionLevel: 'private'
  }, key, tok);

  const openList = await trelloPost<{ id: string }>('/lists', {
    name: lang === 'de' ? 'Offen' : 'Open',
    idBoard: board.id,
    pos: 'top'
  }, key, tok);

  const doneList = await trelloPost<{ id: string }>('/lists', {
    name: lang === 'de' ? 'Erledigt' : 'Done',
    idBoard: board.id,
    pos: 'bottom'
  }, key, tok);

  for (const item of call.actionItems) {
    const due = parseDueDate(item.dueDate);
    await trelloPost('/cards', {
      idList: item.completed ? doneList.id : openList.id,
      name: item.task.slice(0, 160),
      desc: [
        lang === 'de' ? `Verantwortlich: ${item.assignee}` : `Owner: ${item.assignee}`,
        lang === 'de' ? `Priorität: ${item.priority}` : `Priority: ${item.priority}`,
        item.dueDate ? (lang === 'de' ? `Fällig: ${item.dueDate}` : `Due: ${item.dueDate}`) : '',
        '',
        call.summary.executiveSummary || call.notes || ''
      ].filter(Boolean).join('\n'),
      ...(due ? { due } : {})
    }, key, tok);
  }

  return board.url;
}

async function trelloPost<T>(path: string, fields: Record<string, string>, key: string, token: string): Promise<T> {
  const body = new URLSearchParams({ ...fields, key, token });
  const response = await fetch(`${TRELLO_API}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body
  });
  if (!response.ok) {
    const text = await response.text();
    throw new TrelloError(text || `Trello-Fehler (${response.status}).`);
  }
  return response.json() as Promise<T>;
}

function parseDueDate(value: string): string | null {
  const raw = (value || '').trim();
  if (!raw || /^nicht festgelegt$/i.test(raw) || /^not specified$/i.test(raw)) {
    return null;
  }

  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) {
    return new Date(`${iso[1]}-${iso[2]}-${iso[3]}T12:00:00`).toISOString();
  }

  const de = raw.match(/^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})/);
  if (de) {
    const day = de[1].padStart(2, '0');
    const month = de[2].padStart(2, '0');
    return new Date(`${de[3]}-${month}-${day}T12:00:00`).toISOString();
  }

  const months: Record<string, string> = {
    januar: '01', january: '01',
    februar: '02', february: '02',
    märz: '03', marz: '03', march: '03',
    april: '04',
    mai: '05', may: '05',
    juni: '06', june: '06',
    juli: '07', july: '07',
    august: '08',
    september: '09',
    oktober: '10', october: '10',
    november: '11',
    dezember: '12', december: '12'
  };
  const named = raw.match(/^(\d{1,2})\.\s*([A-Za-zäöüÄÖÜ]+)\s+(\d{4})/);
  if (named) {
    const month = months[named[2].toLowerCase()];
    if (month) {
      const day = named[1].padStart(2, '0');
      return new Date(`${named[3]}-${month}-${day}T12:00:00`).toISOString();
    }
  }

  const parsed = Date.parse(raw);
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toISOString();
  }
  return null;
}
