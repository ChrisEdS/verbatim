import { CallRecord } from '../types';

export interface SharedNote {
  subject: string;
  body: string;
  markdown: string;
}

export function buildSharedNote(call: CallRecord, lang: 'de' | 'en' = 'de'): SharedNote {
  const subject = lang === 'de'
    ? `Notizen: ${call.title} — ${call.date}`
    : `Notes: ${call.title} — ${call.date}`;

  const lines: string[] = [];
  lines.push(call.title);
  lines.push(call.date);
  if (call.participants.length) {
    lines.push(lang === 'de'
      ? `Teilnehmer: ${call.participants.join(', ')}`
      : `Participants: ${call.participants.join(', ')}`);
  }
  lines.push('');

  if (call.notes?.trim()) {
    lines.push(lang === 'de' ? 'Notizen' : 'Notes');
    lines.push(call.notes.trim());
    lines.push('');
  }

  if (call.summary.executiveSummary.trim()) {
    lines.push(lang === 'de' ? 'Kurzfassung' : 'Summary');
    lines.push(call.summary.executiveSummary.trim());
    lines.push('');
  }

  if (call.summary.decisions.length) {
    lines.push(lang === 'de' ? 'Entscheidungen' : 'Decisions');
    call.summary.decisions.forEach(d => lines.push(`• ${d}`));
    lines.push('');
  }

  if (call.summary.nextSteps.length) {
    lines.push(lang === 'de' ? 'Nächste Schritte' : 'Next steps');
    call.summary.nextSteps.forEach(s => lines.push(`• ${s}`));
    lines.push('');
  }

  const openItems = call.actionItems.filter(a => !a.completed);
  const doneItems = call.actionItems.filter(a => a.completed);
  if (openItems.length) {
    lines.push(lang === 'de' ? 'Offene Aufgaben' : 'Open tasks');
    openItems.forEach(a => {
      const due = a.dueDate && a.dueDate !== 'Nicht festgelegt' && a.dueDate !== 'Not specified'
        ? `, ${a.dueDate}`
        : '';
      lines.push(`☐ ${a.task} (${a.assignee}${due}, ${a.priority})`);
    });
    lines.push('');
  }
  if (doneItems.length) {
    lines.push(lang === 'de' ? 'Erledigt' : 'Done');
    doneItems.forEach(a => lines.push(`☑ ${a.task} (${a.assignee})`));
    lines.push('');
  }

  const body = lines.join('\n').trim() + '\n';
  const markdown = toMarkdown(call, lang);
  return { subject, body, markdown };
}

function toMarkdown(call: CallRecord, lang: 'de' | 'en'): string {
  const parts: string[] = [];
  parts.push(`# ${call.title}`);
  parts.push(`**${lang === 'de' ? 'Datum' : 'Date'}:** ${call.date}`);
  if (call.participants.length) {
    parts.push(`**${lang === 'de' ? 'Teilnehmer' : 'Participants'}:** ${call.participants.join(', ')}`);
  }
  parts.push('');
  if (call.notes?.trim()) {
    parts.push(lang === 'de' ? '## Notizen' : '## Notes');
    parts.push(call.notes.trim());
    parts.push('');
  }
  if (call.summary.executiveSummary.trim()) {
    parts.push(lang === 'de' ? '## Kurzfassung' : '## Summary');
    parts.push(call.summary.executiveSummary.trim());
    parts.push('');
  }
  if (call.summary.keyTopics.length) {
    parts.push(lang === 'de' ? '## Themen' : '## Topics');
    call.summary.keyTopics.forEach(t => parts.push(`- ${t}`));
    parts.push('');
  }
  if (call.summary.decisions.length) {
    parts.push(lang === 'de' ? '## Entscheidungen' : '## Decisions');
    call.summary.decisions.forEach(d => parts.push(`- ${d}`));
    parts.push('');
  }
  if (call.actionItems.length) {
    parts.push(lang === 'de' ? '## Aufgaben' : '## Tasks');
    parts.push(`| ${lang === 'de' ? 'Aufgabe' : 'Task'} | ${lang === 'de' ? 'Verantwortlich' : 'Owner'} | ${lang === 'de' ? 'Fällig' : 'Due'} | ${lang === 'de' ? 'Priorität' : 'Priority'} | Status |`);
    parts.push('|---|---|---|---|---|');
    call.actionItems.forEach(a => {
      const status = a.completed
        ? (lang === 'de' ? 'Erledigt' : 'Done')
        : (lang === 'de' ? 'Offen' : 'Open');
      parts.push(`| ${a.task} | ${a.assignee} | ${a.dueDate} | ${a.priority} | ${status} |`);
    });
    parts.push('');
  }
  return parts.join('\n');
}

export const MAILTO_SAFE_LENGTH = 1800;

export function mailtoUrl(to: string, subject: string, body: string): string {
  const params = new URLSearchParams();
  params.set('subject', subject);
  if (body) params.set('body', body);
  const query = params.toString().replace(/\+/g, '%20');
  const prefix = to.trim() ? `mailto:${encodeURIComponent(to.trim())}` : 'mailto:';
  return `${prefix}?${query}`;
}
