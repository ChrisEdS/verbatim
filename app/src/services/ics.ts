import { CallRecord } from '../types';
import { parseDueDateParts } from './dates';

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function icsStamp(date: Date): string {
  return (
    date.getUTCFullYear().toString() +
    pad(date.getUTCMonth() + 1) +
    pad(date.getUTCDate()) +
    'T' +
    pad(date.getUTCHours()) +
    pad(date.getUTCMinutes()) +
    pad(date.getUTCSeconds()) +
    'Z'
  );
}

function escapeIcs(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

function startFromCall(call: CallRecord): Date {
  const parts = parseDueDateParts(call.date);
  if (parts) return new Date(parts.year, parts.month - 1, parts.day, 9, 0, 0);
  return new Date();
}

export function buildIcs(call: CallRecord): string {
  const start = startFromCall(call);
  const end = new Date(start.getTime() + Math.max(call.duration || 0, 60) * 1000);
  const desc = [
    call.summary.executiveSummary,
    '',
    ...(call.actionItems.length
      ? ['Tasks:', ...call.actionItems.map(a => `- ${a.task} (${a.assignee})`)]
      : [])
  ]
    .join('\n')
    .trim();

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//CallSummarizer//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${call.id}@callsummarizer.local`,
    `DTSTAMP:${icsStamp(new Date())}`,
    `DTSTART:${icsStamp(start)}`,
    `DTEND:${icsStamp(end)}`,
    `SUMMARY:${escapeIcs(call.title)}`,
    `DESCRIPTION:${escapeIcs(desc)}`,
    'END:VEVENT',
    'END:VCALENDAR',
    ''
  ].join('\r\n');
}

export function downloadIcs(call: CallRecord): void {
  const blob = new Blob([buildIcs(call)], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${call.title.replace(/\s+/g, '_')}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
