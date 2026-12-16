import { CallParticipant } from '../types';

export function formatParticipant(person: CallParticipant | string): string {
  if (typeof person === 'string') return person.trim();
  const name = person.name.trim();
  const role = person.role?.trim();
  if (!name) return '';
  return role ? `${name} (${role})` : name;
}

export function participantLabels(people: Array<CallParticipant | string>): string[] {
  return people.map(formatParticipant).filter(Boolean);
}

export function formatParticipantList(people: Array<CallParticipant | string>): string {
  return participantLabels(people).join(', ');
}

export function firstParticipantName(
  people: Array<CallParticipant | string>,
  fallback = ''
): string {
  const first = people[0];
  if (!first) return fallback;
  if (typeof first === 'string') return first.trim() || fallback;
  return first.name.trim() || fallback;
}

export function normalizeParticipants(raw: unknown): CallParticipant[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item): CallParticipant | null => {
      if (typeof item === 'string') {
        const trimmed = item.trim();
        if (!trimmed) return null;
        const match = trimmed.match(/^(.*?)(?:\s*\((.+)\))?$/);
        const name = (match?.[1] || trimmed).trim();
        const role = match?.[2]?.trim();
        return name ? { name, role: role || undefined } : null;
      }
      if (item && typeof item === 'object' && 'name' in item) {
        const name = String((item as CallParticipant).name || '').trim();
        const role = String((item as CallParticipant).role || '').trim();
        return name ? { name, role: role || undefined } : null;
      }
      return null;
    })
    .filter((item): item is CallParticipant => Boolean(item));
}

export function compactParticipants(people: CallParticipant[]): CallParticipant[] {
  return people
    .map(p => ({
      name: p.name.trim(),
      role: p.role?.trim() || undefined
    }))
    .filter(p => p.name);
}
