export type DateLang = 'de' | 'en';

const MONTHS: Record<string, number> = {
  januar: 1, january: 1,
  februar: 2, february: 2,
  märz: 3, marz: 3, march: 3,
  april: 4,
  mai: 5, may: 5,
  juni: 6, june: 6,
  juli: 7, july: 7,
  august: 8,
  september: 9,
  oktober: 10, october: 10,
  november: 11,
  dezember: 12, december: 12
};

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

export function isUnspecifiedDueDate(value?: string): boolean {
  const raw = (value || '').trim();
  return !raw || /^nicht festgelegt$/i.test(raw) || /^not specified$/i.test(raw);
}

export function unspecifiedDueDate(lang: DateLang = 'de'): string {
  return lang === 'en' ? 'Not specified' : 'Nicht festgelegt';
}

export function parseDueDateParts(value?: string): { year: number; month: number; day: number } | null {
  const raw = (value || '').trim();
  if (isUnspecifiedDueDate(raw)) return null;

  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) {
    return { year: Number(iso[1]), month: Number(iso[2]), day: Number(iso[3]) };
  }

  const numeric = raw.match(/^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})/);
  if (numeric) {
    return { year: Number(numeric[3]), month: Number(numeric[2]), day: Number(numeric[1]) };
  }

  const named = raw.match(/^(\d{1,2})\.\s*([A-Za-zäöüÄÖÜ]+)\s+(\d{4})/);
  if (named) {
    const month = MONTHS[named[2].toLowerCase()];
    if (month) {
      return { year: Number(named[3]), month, day: Number(named[1]) };
    }
  }

  const english = raw.match(/^([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})/);
  if (english) {
    const month = MONTHS[english[1].toLowerCase()];
    if (month) {
      return { year: Number(english[3]), month, day: Number(english[2]) };
    }
  }

  const parsed = Date.parse(raw);
  if (!Number.isNaN(parsed)) {
    const date = new Date(parsed);
    return { year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() };
  }

  return null;
}

export function parseDueDate(value?: string): string | null {
  const parts = parseDueDateParts(value);
  if (!parts) return null;
  return new Date(`${parts.year}-${pad(parts.month)}-${pad(parts.day)}T12:00:00`).toISOString();
}

export function dueDateToInputValue(value?: string): string {
  const parts = parseDueDateParts(value);
  if (!parts) return '';
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
}

export function formatDueDate(year: number, month: number, day: number, lang: DateLang = 'de'): string {
  const date = new Date(year, month - 1, day);
  return date.toLocaleDateString(lang === 'de' ? 'de-DE' : 'en-US', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
}

export function inputValueToDueDate(isoDay: string, lang: DateLang = 'de'): string {
  if (!isoDay) return unspecifiedDueDate(lang);
  const [year, month, day] = isoDay.split('-').map(Number);
  if (!year || !month || !day) return unspecifiedDueDate(lang);
  return formatDueDate(year, month, day, lang);
}
