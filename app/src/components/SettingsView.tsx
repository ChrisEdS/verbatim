import React, { useState } from 'react';
import { AppSettings } from '../types';
import { SettingsIcon, SparklesIcon, CheckCircleIcon, MonitorIcon, CopyIcon } from './Icons';
import { UiLanguage, translations } from '../data/translations';

interface SettingsViewProps {
  settings: AppSettings;
  onSaveSettings: (settings: AppSettings) => void;
  onResetData: () => void;
  uiLanguage?: UiLanguage;
  onLanguageChange?: (lang: UiLanguage) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onSaveSettings,
  onResetData,
  uiLanguage = 'de',
  onLanguageChange
}) => {
  const t = translations[uiLanguage].settings;
  const [formData, setFormData] = useState<AppSettings>(settings);
  const [savedFeedback, setSavedFeedback] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings(formData);
    setSavedFeedback(true);
    setTimeout(() => setSavedFeedback(false), 2500);
  };

  return (
    <div style={{ maxWidth: 760 }}>
      <div style={{ marginBottom: '1.5rem' }}>
        <h1 style={{ fontSize: '1.6rem', fontWeight: 700, marginBottom: '0.5rem' }}>
          {t.title}
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
          {t.subtitle}
        </p>
      </div>

      <form onSubmit={handleSubmit}>
        {/* Production Status Card */}
        <div className="section-card" style={{ borderLeft: '4px solid var(--success)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
            <h3 className="section-title" style={{ marginBottom: 0 }}>
              <CheckCircleIcon size={18} style={{ color: 'var(--success)' }} />
              System- & Produktionsstatus
            </h3>
            <span style={{
              fontSize: '0.75rem',
              fontWeight: 700,
              backgroundColor: 'var(--success-light)',
              color: 'var(--success)',
              border: '1px solid var(--success)',
              padding: '0.2rem 0.6rem',
              borderRadius: '12px'
            }}>
              PRODUKTIONS-BETRIEB
            </span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem', fontSize: '0.825rem', color: 'var(--text-secondary)' }}>
            <div style={{ padding: '0.6rem', background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-sm)' }}>
              <strong style={{ color: 'var(--text-primary)', display: 'block', marginBottom: '0.2rem' }}>Mikrofon & Audio</strong>
              <span>Echte Audioaufnahme via MediaRecorder & Web Audio Stream aktiv.</span>
            </div>
            <div style={{ padding: '0.6rem', background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-sm)' }}>
              <strong style={{ color: 'var(--text-primary)', display: 'block', marginBottom: '0.2rem' }}>Spracherkennung</strong>
              <span>Live Web Speech API (DE/EN) & Transkript-Parser aktiv.</span>
            </div>
            <div style={{ padding: '0.6rem', background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-sm)' }}>
              <strong style={{ color: 'var(--text-primary)', display: 'block', marginBottom: '0.2rem' }}>Datenschutz</strong>
              <span>Aufnahmen & Schlüssel verbleiben sicher in deiner Browser-Session.</span>
            </div>
          </div>
        </div>

        {/* API Keys */}
        <div className="section-card">
          <h3 className="section-title">
            <SparklesIcon size={18} style={{ color: 'var(--accent)' }} />
            KI & Transkriptions-Provider
          </h3>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.4rem' }}>
                Bevorzugter KI-Provider
              </label>
              <select
                style={{ width: '100%', marginBottom: '0.5rem' }}
                value={formData.aiProvider || 'gemini-cli'}
                onChange={e => setFormData({ ...formData, aiProvider: e.target.value as any })}
              >
                <option value="gemini-cli">Gemini CLI (Google Gemini 1.5 Pro / Flash) – Empfohlen</option>
                <option value="openai">OpenAI (Whisper Audio-Transkription & GPT-4o)</option>
                <option value="anthropic">Anthropic (Claude 3.5 Sonnet)</option>
              </select>
              <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.35rem 0.65rem',
                borderRadius: '6px',
                background: formData.aiProvider === 'gemini-cli' ? 'var(--accent-light)' : 'rgba(255,255,255,0.05)',
                color: formData.aiProvider === 'gemini-cli' ? 'var(--accent)' : 'var(--text-secondary)',
                fontSize: '0.8rem',
                fontWeight: 600
              }}>
                {formData.aiProvider === 'gemini-cli' ? '✓ Gemini CLI ist als primärer KI-Provider aktiv' : `Ausgewählt: ${formData.aiProvider.toUpperCase()}`}
              </div>
            </div>

            <div style={{
              padding: '0.9rem',
              borderRadius: '8px',
              border: formData.aiProvider === 'gemini-cli' ? '1px solid var(--accent)' : '1px solid var(--border-color)',
              background: formData.aiProvider === 'gemini-cli' ? 'rgba(99, 102, 241, 0.06)' : 'transparent'
            }}>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.4rem' }}>
                Gemini CLI / Google Gemini API Key (Optional bei CLI-Auth)
              </label>
              <input
                type="password"
                placeholder="AIzaSy... (oder lokaler Gemini CLI Login aktiv)"
                style={{ width: '100%', fontFamily: 'var(--font-mono)' }}
                value={formData.geminiApiKey || ''}
                onChange={e => setFormData({ ...formData, geminiApiKey: e.target.value })}
              />
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginTop: '0.3rem' }}>
                Nutzt Gemini CLI für Audio-Verarbeitung, Diarization und präzise strukturierte Zusammenfassungen.
              </span>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.4rem' }}>
                OpenAI API Key (für Whisper Audio-Transkription & GPT-4o)
              </label>
              <input
                type="password"
                placeholder="sk-proj-..."
                style={{ width: '100%', fontFamily: 'var(--font-mono)' }}
                value={formData.openaiApiKey}
                onChange={e => setFormData({ ...formData, openaiApiKey: e.target.value })}
              />
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                Verwendet für Whisper Large-v3 Speech-to-Text und automatische Zusammenfassung.
              </span>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.4rem' }}>
                Anthropic API Key (Claude 3.5 Sonnet Alternative)
              </label>
              <input
                type="password"
                placeholder="sk-ant-..."
                style={{ width: '100%', fontFamily: 'var(--font-mono)' }}
                value={formData.anthropicApiKey}
                onChange={e => setFormData({ ...formData, anthropicApiKey: e.target.value })}
              />
            </div>
          </div>
        </div>

        {/* Defaults */}
        <div className="section-card">
          <h3 className="section-title">{t.preferences}</h3>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.25rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.4rem' }}>
                {t.preferredLanguage}
              </label>
              <select
                style={{ width: '100%' }}
                value={formData.defaultLanguage}
                onChange={e => {
                  const newLang = e.target.value as any;
                  setFormData({ ...formData, defaultLanguage: newLang, uiLanguage: newLang });
                  if (onLanguageChange) onLanguageChange(newLang);
                }}
              >
                <option value="de">{t.langGerman}</option>
                <option value="en">{t.langEnglish}</option>
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.4rem' }}>
                {t.defaultExport}
              </label>
              <select
                style={{ width: '100%' }}
                value={formData.defaultExportFormat}
                onChange={e => setFormData({ ...formData, defaultExportFormat: e.target.value as any })}
              >
                <option value="markdown">{t.formatMarkdown}</option>
                <option value="email">{t.formatEmail}</option>
                <option value="pdf">{t.formatPdf}</option>
              </select>
            </div>
          </div>
        </div>

        {/* Local Storage & GitHub Sync Card */}
        <div className="section-card" style={{ borderLeft: '4px solid var(--accent)' }}>
          <h3 className="section-title">
            <MonitorIcon size={18} style={{ color: 'var(--accent)' }} />
            Speicherort, Desktop-Installation & GitHub
          </h3>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', fontSize: '0.85rem' }}>
            <div style={{ padding: '0.85rem', background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-sm)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                <strong style={{ color: 'var(--text-primary)' }}>📁 Lokaler Speicherort auf deinem Mac:</strong>
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ padding: '0.2rem 0.6rem', fontSize: '0.75rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
                  onClick={() => {
                    navigator.clipboard?.writeText('/Users/cscherm/Documents/Github/call-recorder');
                    alert('Pfad in die Zwischenablage kopiert!');
                  }}
                >
                  <CopyIcon size={12} />
                  <span>Pfad kopieren</span>
                </button>
              </div>
              <code style={{ display: 'block', fontSize: '0.8rem', color: 'var(--accent)', wordBreak: 'break-all' }}>
                /Users/cscherm/Documents/Github/call-recorder
              </code>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.35rem', marginBottom: 0 }}>
                In diesem Ordner liegt dein kompletter Code, die Web-App und der produktive Build.
              </p>
            </div>

            <div>
              <strong style={{ display: 'block', color: 'var(--text-primary)', marginBottom: '0.3rem' }}>
                💻 Wie wird die App nativ gestartet?
              </strong>
              <ul style={{ margin: '0 0 0 1.2rem', padding: 0, color: 'var(--text-secondary)', fontSize: '0.825rem', lineHeight: 1.6 }}>
                <li><strong>macOS Schnellstarter:</strong> Öffne den Ordner <code>app/</code> und doppelklicke auf <code>Start-CallSummarizer.command</code>. <em>(Hinweis: Falls Apple die Datei blockiert: In den Mac-Systemeinstellungen unter „Datenschutz &amp; Sicherheit“ auf „Dennoch öffnen“ klicken oder Rechtsklick &rarr; Öffnen).</em></li>
                <li><strong>1-Klick Browser-App (PWA):</strong> Klicke in Chrome/Edge oben rechts auf das Installations-Symbol („App installieren“) oder in Safari auf „Ablage &gt; Zum Dock hinzufügen“.</li>
                <li><strong>Electron Desktop-App:</strong> Führe im Terminal <code>npx electron .</code> im Ordner <code>app</code> aus für das native Electron-Fenster.</li>
              </ul>
            </div>

            <div>
              <strong style={{ display: 'block', color: 'var(--text-primary)', marginBottom: '0.3rem' }}>
                🐙 Kann das Projekt auf deinen GitHub Account geschoben werden?
              </strong>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.825rem', margin: '0 0 0.5rem 0' }}>
                Ja! Du kannst das Repository ganz einfach über GitHub Desktop oder das Terminal hochladen:
              </p>
              <div style={{ padding: '0.65rem 0.85rem', background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-sm)', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                <div style={{ marginBottom: '0.3rem' }}>
                  <strong style={{ color: 'var(--text-primary)' }}>1. GitHub Desktop (Ohne Terminal): </strong>
                  Öffne GitHub Desktop &rarr; „File &gt; Add Local Repository“ &rarr; Ordner <code>call-recorder</code> auswählen &rarr; Auf den Link „create a repository“ klicken &rarr; „Create Repository“ &rarr; „Publish repository“ klicken.
                </div>
                <div>
                  <strong style={{ color: 'var(--text-primary)' }}>2. Terminal: </strong>
                  <code>git add . && git commit -m "Initial commit" && git push origin main</code>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '1rem' }}>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              if (confirm(t.resetConfirm)) {
                onResetData();
              }
            }}
          >
            {t.resetData}
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            {savedFeedback && (
              <span style={{ color: 'var(--success)', fontSize: '0.875rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                <CheckCircleIcon size={16} />
                {t.savedSuccess}
              </span>
            )}
            <button type="submit" className="btn-primary">
              {t.saveSettings}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
