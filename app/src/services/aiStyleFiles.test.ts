import { describe, expect, it } from 'vitest';
import {
  buildExportBody,
  buildStoredZip,
  exportFileName,
  readImportedDocument,
  readZipText,
  textFromHtml,
  textFromOfficeXml,
  textFromRtf
} from './aiStyleFiles';

describe('aiStyle file helpers', () => {
  it('names the export after the source file', () => {
    expect(exportFileName('Brief Entwurf.docx', 'md')).toBe('Brief_Entwurf-klartext.md');
    expect(exportFileName(undefined, 'txt')).toBe('klartext.txt');
  });

  it('builds markdown with changes and skips them for txt', () => {
    const md = buildExportBody({
      text: 'Der Launch ist im Q3.',
      kind: 'md',
      title: 'Notiz',
      changes: ['Floskeln entfernt'],
      changesLabel: 'Änderungen'
    });
    expect(md).toContain('# Notiz');
    expect(md).toContain('Der Launch ist im Q3.');
    expect(md).toContain('- Floskeln entfernt');

    const txt = buildExportBody({ text: 'Der Launch ist im Q3.', kind: 'txt', changes: ['x'] });
    expect(txt).toBe('Der Launch ist im Q3.\n');
    expect(txt).not.toContain('x');
  });

  it('strips HTML, RTF and Office XML to plain text', () => {
    expect(textFromHtml('<p>Hallo <strong>Welt</strong></p>')).toMatch(/Hallo\s+Welt/);
    expect(textFromRtf('{\\rtf1 Hallo\\par Welt}')).toMatch(/Hallo\s+Welt/);
    expect(textFromOfficeXml('<w:p><w:t>Q3</w:t><w:t> Launch</w:t></w:p>')).toBe('Q3 Launch');
  });

  it('reads a stored zip entry and a fake docx file', async () => {
    const xml = '<w:p><w:t>In der heutigen schnelllebigen Welt</w:t></w:p>';
    const zip = buildStoredZip('word/document.xml', xml);
    expect(await readZipText(zip, 'word/document.xml')).toContain('schnelllebigen');

    const file = new File([zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.byteLength) as ArrayBuffer], 'pitch.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    });
    const imported = await readImportedDocument(file, 'de');
    expect(imported.fileName).toBe('pitch.docx');
    expect(imported.text).toContain('schnelllebigen');
  });

  it('imports markdown and rejects PDF', async () => {
    const md = new File(['# Titel\n\nText'], 'notes.md', { type: 'text/markdown' });
    expect((await readImportedDocument(md, 'de')).text).toContain('Titel');

    const pdf = new File(['%PDF-1.4 fake'], 'doc.pdf', { type: 'application/pdf' });
    await expect(readImportedDocument(pdf, 'de')).rejects.toThrow(/PDF/);
  });
});
