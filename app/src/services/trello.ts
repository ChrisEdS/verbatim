import { CallRecord } from '../types';
import { parseDueDate } from './dates';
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
        call.summary.executiveSummary || ''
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

