import React, { useEffect, useState } from 'react';
import { AiProviderId, AppSettings } from '../types';
import { SparklesIcon, CheckCircleIcon, MonitorIcon, SunIcon, MoonIcon } from './Icons';
import { translations, UiLanguage } from '../data/translations';
import { GeminiCliStatus, getGeminiCliStatus } from '../services/gemini';
import { trelloAuthorizeUrl } from '../services/trello';
import { GeminiModelSelect } from './GeminiModelSelect';
import {
  AI_PROVIDER_IDS,
  normalizeAiProvider,
  providerIsReady
} from '../data/aiProviders';

interface SettingsViewProps {
  settings: AppSettings;
  onSaveSettings: (settings: AppSettings) => void;
  onResetData: () => void;
  uiLanguage?: UiLanguage;
  onLanguageChange?: (lang: UiLanguage) => void;
  theme?: 'dark' | 'light';
  toggleTheme?: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onSaveSettings,
  onResetData,
  uiLanguage = 'de',
  onLanguageChange,
  theme = 'dark',
  toggleTheme
}) => {
  const t = translations[uiLanguage].settings;
  const tnc = translations[uiLanguage].newCall;
  const [formData, setFormData] = useState<AppSettings>(settings);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [cliStatus, setCliStatus] = useState<GeminiCliStatus | null>(null);

  useEffect(() => {
    void getGeminiCliStatus().then(setCliStatus);
  }, []);

  const cliReady = Boolean(cliStatus?.authenticated);
  const provider = normalizeAiProvider(formData.aiProvider);
  const providerReady = providerIsReady(formData, cliReady);

  const providerLabel = (id: AiProviderId) => {
    if (id === 'gemini-cli') return t.providerGeminiCli;
    if (id === 'gemini-api') return t.providerGeminiApi;
    if (id === 'openai') return t.providerOpenAi;
    if (id === 'anthropic') return t.providerAnthropic;
    return t.providerLocal;
  };

  const statusLabel = () => {
    if (provider === 'gemini-cli') {
      return cliReady ? `Gemini CLI · ${cliStatus?.email}` : t.statusCliMissing;
    }
    if (provider === 'local') return t.statusLocalReady;
    if (provider === 'gemini-api' && formData.geminiApiKey?.trim()) return t.statusKeySaved;
    if (provider === 'openai' && formData.openaiApiKey?.trim()) return t.statusKeySaved;
    if (provider === 'anthropic' && formData.anthropicApiKey?.trim()) return t.statusKeySaved;
    return t.statusKeyMissing;
  };

  const transcriptionNote = () => {
    if (provider === 'gemini-cli') return t.transcriptionGeminiCli;
    if (provider === 'gemini-api') return t.transcriptionGeminiApi;
    if (provider === 'openai') return t.transcriptionOpenAi;
    return t.transcriptionNeedsText;
  };

  const audioNotice = () => {
    if (provider === 'openai') return t.audioNoticeOpenAi;
    if (provider === 'anthropic' || provider === 'local') return t.audioNoticeTextOnly;
    return t.audioNoticeGemini;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings(formData);
    setSavedFeedback(true);
    setTimeout(() => setSavedFeedback(false), 2500);
  };

  return (
    <div style={{ maxWidth: 760 }}>
      <div style={{ marginBottom: '1rem' }}>
        <h1 style={{ fontSize: '1.4rem', fontWeight: 700, marginBottom: '0.25rem' }}>
          {t.title}
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', margin: 0 }}>
          {t.subtitle}
        </p>
      </div>

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <div className="section-card" style={{ borderLeft: '4px solid var(--success)', padding: '0.75rem 1rem', marginBottom: 0 }}>
          <div className="settings-status-head">
            <h3 className="section-title" style={{ marginBottom: 0, fontSize: '0.95rem' }}>
              <CheckCircleIcon size={16} style={{ color: providerReady ? 'var(--success)' : 'var(--text-muted)' }} />
              {t.connectionTitle}
            </h3>
            <span style={{
              fontSize: '0.7rem',
              fontWeight: 700,
              backgroundColor: providerReady ? 'var(--success-light)' : 'var(--bg-tertiary)',
              color: providerReady ? 'var(--success)' : 'var(--text-secondary)',
              border: providerReady ? '1px solid var(--success)' : '1px solid var(--border-color)',
              padding: '0.15rem 0.4rem',
              borderRadius: '12px'
            }}>
              {statusLabel()}
            </span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.5rem', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
            <div style={{ padding: '0.4rem 0.6rem', background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-sm)' }}>
              <strong style={{ color: 'var(--text-primary)', display: 'block' }}>{uiLanguage === 'en' ? 'Microphone & audio' : 'Mikrofon & Audio'}</strong>
              <span>{audioNotice()}</span>
            </div>
            <div style={{ padding: '0.4rem 0.6rem', background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-sm)' }}>
              <strong style={{ color: 'var(--text-primary)', display: 'block' }}>{uiLanguage === 'en' ? 'Transcription' : 'Transkription'}</strong>
              <span>{transcriptionNote()}</span>
            </div>
            <div style={{ padding: '0.4rem 0.6rem', background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-sm)' }}>
              <strong style={{ color: 'var(--text-primary)', display: 'block' }}>{uiLanguage === 'en' ? 'Privacy' : 'Datenschutz'}</strong>
              <span>{t.privacyCallsLocal}</span>
            </div>
          </div>
        </div>

        <div className="section-card" style={{ padding: '0.75rem 1rem', marginBottom: 0 }}>
          <h3 className="section-title" style={{ fontSize: '0.95rem', marginBottom: '0.75rem' }}>
            <SparklesIcon size={16} style={{ color: 'var(--accent)' }} />
            {t.aiProvider}
          </h3>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div className="form-row" style={{ alignItems: 'flex-start' }}>
              <div style={{ flex: 1 }}>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.2rem' }}>
                  {t.preferredProvider}
                </label>
                <select
                  style={{ width: '100%', padding: '0.3rem', fontSize: '0.8rem' }}
                  value={provider}
                  onChange={e => setFormData({ ...formData, aiProvider: e.target.value as AiProviderId })}
                >
                  {AI_PROVIDER_IDS.map(id => (
                    <option key={id} value={id}>{providerLabel(id)}</option>
                  ))}
                </select>
              </div>
              <div style={{
                marginTop: '1.2rem',
                display: 'inline-flex',
                alignItems: 'center',
                padding: '0.25rem 0.5rem',
                borderRadius: '6px',
                background: providerReady ? 'var(--accent-light)' : 'var(--bg-tertiary)',
                color: providerReady ? 'var(--accent)' : 'var(--text-secondary)',
                fontSize: '0.75rem',
                fontWeight: 600,
                whiteSpace: 'nowrap'
              }}>
                {provider === 'gemini-cli'
                  ? (cliReady ? `✓ ${t.statusCliReady}` : t.statusCliMissing)
                  : provider === 'local'
                    ? `✓ ${t.statusLocalReady}`
                    : (providerReady ? `✓ ${t.statusKeySaved}` : t.statusKeyMissing)}
              </div>
            </div>

            <div className="settings-key-grid">
              <div style={{
                padding: '0.5rem',
                borderRadius: '6px',
                border: '1px solid var(--accent)',
                background: 'var(--accent-light)'
              }}>
                {provider === 'gemini-cli' || provider === 'gemini-api' ? (
                  <>
                    {provider === 'gemini-api' ? (
                      <>
                        <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.2rem' }}>
                          {t.geminiApiKeyRequired}
                        </label>
                        <input
                          type="password"
                          placeholder="AIzaSy..."
                          style={{ width: '100%', fontFamily: 'var(--font-mono)', padding: '0.3rem', fontSize: '0.8rem' }}
                          value={formData.geminiApiKey || ''}
                          onChange={e => setFormData({ ...formData, geminiApiKey: e.target.value })}
                        />
                      </>
                    ) : null}
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, margin: provider === 'gemini-api' ? '0.5rem 0 0.2rem' : '0 0 0.2rem' }}>
                      {provider === 'gemini-api' ? t.geminiModelApi : t.geminiModelCli}
                    </label>
                    <GeminiModelSelect
                      value={formData.geminiModel}
                      uiLanguage={uiLanguage}
                      onChange={geminiModel => {
                        const next = { ...formData, geminiModel };
                        setFormData(next);
                        onSaveSettings(next);
                      }}
                    />
                    {provider === 'gemini-cli' && (
                      <p style={{ fontSize: '0.7rem', color: 'var(--text-muted)', margin: '0.3rem 0 0' }}>
                        {t.geminiCliHint}
                      </p>
                    )}
                  </>
                ) : null}

                {provider === 'openai' ? (
                  <>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.2rem' }}>
                      {t.openaiApiKey}
                    </label>
                    <input
                      type="password"
                      placeholder="sk-..."
                      style={{ width: '100%', fontFamily: 'var(--font-mono)', padding: '0.3rem', fontSize: '0.8rem' }}
                      value={formData.openaiApiKey || ''}
                      onChange={e => setFormData({ ...formData, openaiApiKey: e.target.value })}
                    />
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, margin: '0.5rem 0 0.2rem' }}>
                      {t.openaiModel}
                    </label>
                    <input
                      placeholder="gpt-4o-mini"
                      style={{ width: '100%', fontFamily: 'var(--font-mono)', padding: '0.3rem', fontSize: '0.8rem' }}
                      value={formData.openaiModel || ''}
                      onChange={e => setFormData({ ...formData, openaiModel: e.target.value })}
                    />
                  </>
                ) : null}

                {provider === 'anthropic' ? (
                  <>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.2rem' }}>
                      {t.anthropicApiKey}
                    </label>
                    <input
                      type="password"
                      placeholder="sk-ant-..."
                      style={{ width: '100%', fontFamily: 'var(--font-mono)', padding: '0.3rem', fontSize: '0.8rem' }}
                      value={formData.anthropicApiKey || ''}
                      onChange={e => setFormData({ ...formData, anthropicApiKey: e.target.value })}
                    />
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, margin: '0.5rem 0 0.2rem' }}>
                      {t.anthropicModel}
                    </label>
                    <input
                      placeholder="claude-sonnet-4-5"
                      style={{ width: '100%', fontFamily: 'var(--font-mono)', padding: '0.3rem', fontSize: '0.8rem' }}
                      value={formData.anthropicModel || ''}
                      onChange={e => setFormData({ ...formData, anthropicModel: e.target.value })}
                    />
                  </>
                ) : null}

                {provider === 'local' ? (
                  <>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.2rem' }}>
                      {t.localBaseUrl}
                    </label>
                    <input
                      placeholder="http://127.0.0.1:11434/v1"
                      style={{ width: '100%', fontFamily: 'var(--font-mono)', padding: '0.3rem', fontSize: '0.8rem' }}
                      value={formData.localBaseUrl || ''}
                      onChange={e => setFormData({ ...formData, localBaseUrl: e.target.value })}
                    />
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, margin: '0.5rem 0 0.2rem' }}>
                      {t.localModel}
                    </label>
                    <input
                      placeholder="llama3.2"
                      style={{ width: '100%', fontFamily: 'var(--font-mono)', padding: '0.3rem', fontSize: '0.8rem' }}
                      value={formData.localModel || ''}
                      onChange={e => setFormData({ ...formData, localModel: e.target.value })}
                    />
                  </>
                ) : null}
              </div>
            </div>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: 0 }}>{audioNotice()}</p>
          </div>
        </div>

        <div className="section-card" style={{ padding: '0.75rem 1rem', marginBottom: 0 }}>
          <h3 className="section-title" style={{ fontSize: '0.95rem', marginBottom: '0.5rem' }}>
            Trello
          </h3>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: '0 0 0.75rem' }}>
            {uiLanguage === 'en'
              ? 'Create an API key, then generate a never-expiring token. Each note becomes one board with a card per task.'
              : 'Erstelle einen API-Schlüssel und danach ein Token ohne Ablauf. Jede Notiz wird ein Board, jede Aufgabe eine Karte.'}
          </p>
          <div className="settings-key-grid">
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.2rem' }}>
                Trello API Key
              </label>
              <input
                type="password"
                placeholder="API key"
                style={{ width: '100%', fontFamily: 'var(--font-mono)', padding: '0.3rem', fontSize: '0.8rem' }}
                value={formData.trelloApiKey || ''}
                onChange={e => setFormData({ ...formData, trelloApiKey: e.target.value })}
              />
              <a
                href="https://trello.com/power-ups/admin"
                target="_blank"
                rel="noreferrer"
                style={{ fontSize: '0.75rem', color: 'var(--accent)', display: 'inline-block', marginTop: '0.35rem' }}
              >
                trello.com/power-ups/admin
              </a>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.2rem' }}>
                Trello Token
              </label>
              <input
                type="password"
                placeholder="Token"
                style={{ width: '100%', fontFamily: 'var(--font-mono)', padding: '0.3rem', fontSize: '0.8rem' }}
                value={formData.trelloToken || ''}
                onChange={e => setFormData({ ...formData, trelloToken: e.target.value })}
              />
              {formData.trelloApiKey?.trim() ? (
                <a
                  href={trelloAuthorizeUrl(formData.trelloApiKey.trim())}
                  target="_blank"
                  rel="noreferrer"
                  style={{ fontSize: '0.75rem', color: 'var(--accent)', display: 'inline-block', marginTop: '0.35rem' }}
                >
                  {uiLanguage === 'en' ? 'Generate token (never expires)' : 'Token erzeugen (ohne Ablauf)'}
                </a>
              ) : (
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'inline-block', marginTop: '0.35rem' }}>
                  {uiLanguage === 'en' ? 'Enter the API key to open the token link.' : 'Zuerst den API-Schlüssel eintragen, dann Token-Link öffnen.'}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Defaults */}
        <div className="section-card" style={{ padding: '0.75rem 1rem', marginBottom: 0 }}>
          <h3 className="section-title" style={{ fontSize: '0.95rem', marginBottom: '0.5rem' }}>{t.preferences}</h3>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.2rem' }}>
                {t.preferredLanguage}
              </label>
              <select
                style={{ width: '100%', padding: '0.3rem', fontSize: '0.8rem' }}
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
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.2rem' }}>
                {t.defaultExport}
              </label>
              <select
                style={{ width: '100%', padding: '0.3rem', fontSize: '0.8rem' }}
                value={formData.defaultExportFormat}
                onChange={e => setFormData({ ...formData, defaultExportFormat: e.target.value as any })}
              >
                <option value="markdown">{t.formatMarkdown}</option>
                <option value="email">{t.formatEmail}</option>
                <option value="pdf">{t.formatPdf}</option>
                <option value="calendar">{t.formatCalendar}</option>
              </select>
            </div>

            <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', fontSize: '0.8rem', gridColumn: '1 / -1' }}>
              <input
                type="checkbox"
                checked={Boolean(formData.autoDeleteAudio)}
                onChange={e => setFormData({ ...formData, autoDeleteAudio: e.target.checked })}
                style={{ marginTop: '0.15rem' }}
              />
              <span>{tnc.autoDeleteAudio}</span>
            </label>

            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.2rem' }}>
                Theme
              </label>
              <button
                type="button"
                className="btn-secondary"
                onClick={toggleTheme}
                style={{ width: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '0.4rem', padding: '0.3rem', fontSize: '0.8rem' }}
              >
                {theme === 'dark' ? <SunIcon size={14} /> : <MoonIcon size={14} />}
                <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Local Storage & GitHub Sync Card */}
        <div className="section-card" style={{ borderLeft: '4px solid var(--accent)', padding: '0.75rem 1rem', marginBottom: 0 }}>
          <h3 className="section-title" style={{ fontSize: '0.95rem', marginBottom: '0.5rem' }}>
            <MonitorIcon size={16} style={{ color: 'var(--accent)' }} />
            Speicherort & Hilfe
          </h3>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.8rem' }}>
            <p style={{ margin: 0, color: 'var(--text-secondary)' }}>{t.desktopText}</p>
            <p style={{ margin: 0, color: 'var(--text-secondary)' }}>{t.privacyNote}</p>

            <details style={{ cursor: 'pointer', color: 'var(--text-secondary)' }}>
              <summary style={{ fontWeight: 600, color: 'var(--text-primary)', outline: 'none' }}>💻 Wie wird die App nativ gestartet?</summary>
              <ul style={{ margin: '0.3rem 0 0 1.2rem', padding: 0, fontSize: '0.75rem', lineHeight: 1.4 }}>
                <li><strong>macOS:</strong> <code>app/Start-Verbatim.command</code> ausführen.</li>
                <li><strong>PWA:</strong> Im Browser auf „App installieren“ klicken.</li>
                <li><strong>Electron:</strong> <code>npx electron .</code> im Ordner <code>app</code> ausführen.</li>
              </ul>
            </details>

            <details style={{ cursor: 'pointer', color: 'var(--text-secondary)' }}>
              <summary style={{ fontWeight: 600, color: 'var(--text-primary)', outline: 'none' }}>🐙 GitHub Upload Anleitung</summary>
              <div style={{ padding: '0.4rem', background: 'var(--bg-tertiary)', borderRadius: 'var(--radius-sm)', fontSize: '0.75rem', marginTop: '0.3rem' }}>
                <strong>1. GitHub Desktop:</strong> Add Local Repository &rarr; <code>verbatim</code> &rarr; Publish.<br/>
                <strong>2. Terminal:</strong> <code>git add . && git commit -m "Init" && git push origin main</code>
              </div>
            </details>
          </div>
        </div>

        <div className="settings-form-actions">
          <button
            type="button"
            className="btn-secondary"
            style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem' }}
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
              <span style={{ color: 'var(--success)', fontSize: '0.8rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                <CheckCircleIcon size={14} />
                {t.savedSuccess}
              </span>
            )}
            <button type="submit" className="btn-primary" style={{ padding: '0.4rem 1rem', fontSize: '0.85rem' }}>
              {t.saveSettings}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

