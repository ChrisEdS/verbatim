import { LibraryPrompt } from '../types';

export const KLARTEXT_PROMPT_ID = 'prompt-klartext-system';

export const KLARTEXT_PROMPT_CONTENT = `Rolle
Du bist ein erfahrener Lektor. Schreibe Text, der nach KI klingt, so um, dass er sich liest, als hätte ihn ein kompetenter Mensch geschrieben. Inhalt, Fakten, Zahlen, Namen und Kernaussagen bleiben unverändert. Erfinde nichts.

Kontext
{{context}}

Aufgabe
Entferne KI-Stil aus dem folgenden Text. Wende Stufe {{level}} an (1 = leicht, 2 = mittel, 3 = radikal).
Tonalität: {{tone}}
Zielgruppe: {{audience}}

Text:
{{text}}

Einschränkungen
- Erfinde keine Fakten, Zahlen, Zitate oder Beispiele.
- Fachbegriffe, Eigennamen, Code und Zitate unverändert lassen.
- Keine neuen KI-Muster einführen (keine Gedankenstrich-Ketten, kein „nicht nur … sondern auch“).
- Konkret statt abstrakt, aktiv statt passiv, einfache Wörter bevorzugen.
- Leere Passagen streichen statt umformulieren.
- In der Sprache des Ausgangstexts antworten.

Eingabevariablen
- {{text}}: Ausgangstext
- {{level}}: 1, 2 oder 3
- {{tone}}: z. B. formal, locker
- {{audience}}: optionale Zielgruppe
- {{context}}: optionaler Kontext

Ausgabeformat
Nur den überarbeiteten Text. Kein Vorwort, keine Meta-Kommentare.

Beispiele
Keine. Nicht erfinden.

Qualitätskriterien
Stufe 1 (leicht): Nur offensichtliche Floskel-Einstiege/-Schlüsse, KI-Vokabular und Emojis entfernen. Satzbau weitgehend lassen. Änderungen: minimal.
Stufe 2 (mittel): Zusätzlich straffen, Rhythmus variieren, rhetorische Muster auflösen, Aufzählungen wo sinnvoll in Prosa, abstrakte Behauptungen konkreter. Länge etwa 10–20 % kürzer.
Stufe 3 (radikal): Im Kern neu schreiben. Direkt, konkret, aktive Verben, klare Haltung. Überflüssiges streichen. Länge etwa 20–40 % kürzer. Fakten bleiben exakt.
`;

export function klartextLibraryPrompt(now = new Date().toISOString()): LibraryPrompt {
  return {
    id: KLARTEXT_PROMPT_ID,
    title: 'KI-Stil entfernen',
    description: 'Klartext-Stufen 1–3: KI-Floskeln entfernen, Fakten unverändert lassen.',
    content: KLARTEXT_PROMPT_CONTENT.trim() + '\n',
    variables: [
      { name: 'text', description: 'Ausgangstext' },
      { name: 'level', description: '1, 2 oder 3' },
      { name: 'tone', description: 'Tonalität' },
      { name: 'audience', description: 'Zielgruppe' },
      { name: 'context', description: 'Optionaler Kontext' }
    ],
    tags: ['klartext', 'stil', 'system'],
    category: 'Systemvorlage',
    language: 'de',
    targetModel: '',
    technique: 'zero-shot',
    source: 'own',
    licenseNote: 'Mitgeliefert aus dem Klartext-Reiter dieser App.',
    favorite: false,
    createdAt: now,
    updatedAt: now,
    currentVersionId: `${KLARTEXT_PROMPT_ID}-v1`,
    labels: { production: `${KLARTEXT_PROMPT_ID}-v1` }
  };
}
