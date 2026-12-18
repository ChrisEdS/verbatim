import React, { useEffect, useState } from 'react';
import { translations, UiLanguage } from '../data/translations';

type Phase = 'idle' | 'checking' | 'available' | 'downloading' | 'ready' | 'current' | 'error' | 'manual';

export const DesktopUpdates: React.FC<{ uiLanguage?: UiLanguage }> = ({ uiLanguage = 'de' }) => {
  const t = translations[uiLanguage].settings;
  const bridge = typeof window !== 'undefined' ? window.desktop : undefined;
  const [version, setVersion] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');
  const [remoteVersion, setRemoteVersion] = useState('');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [releasesUrl, setReleasesUrl] = useState('https://github.com/ChrisEdS/verbatim/releases');
  const [updateSupported, setUpdateSupported] = useState(false);

  useEffect(() => {
    if (!bridge?.getInfo) return;
    void bridge.getInfo().then(info => {
      setVersion(info.version);
      setReleasesUrl(info.releasesUrl);
      setUpdateSupported(info.updateSupported);
      if (info.updateManualOnly) setPhase('manual');
    });
    const unsubscribe = bridge.onUpdateEvent?.(event => {
      if (event.type === 'checking') setPhase('checking');
      if (event.type === 'available' && event.version) {
        setRemoteVersion(event.version);
        setPhase('available');
      }
      if (event.type === 'not-available') setPhase('current');
      if (event.type === 'progress') {
        setPhase('downloading');
        setProgress(event.percent || 0);
      }
      if (event.type === 'downloaded' && event.version) {
        setRemoteVersion(event.version);
        setPhase('ready');
      }
      if (event.type === 'error') {
        setError(event.message || '');
        setPhase(event.code === 'signature' || event.code === 'unsigned' ? 'manual' : 'error');
      }
    });
    return () => unsubscribe?.();
  }, [bridge]);

  if (!bridge?.getInfo) return null;

  const check = async () => {
    setError('');
    const result = await bridge.checkForUpdates?.();
    if (result && !result.ok) {
      setPhase(result.code === 'unsigned' || result.code === 'signature' ? 'manual' : 'error');
      setError(result.message || '');
    }
  };

  return (
    <div className="section-card" style={{ padding: '0.75rem 1rem' }}>
      <h3 className="section-title" style={{ fontSize: '0.95rem', marginBottom: '0.5rem' }}>
        {t.desktopAppTitle}
      </h3>
      <p style={{ margin: '0 0 0.65rem', color: 'var(--text-secondary)', fontSize: '0.8rem' }}>
        {t.desktopVersion(version || '…')}
      </p>
      {phase === 'manual' || !updateSupported ? (
        <>
          <p style={{ margin: '0 0 0.65rem', color: 'var(--text-secondary)', fontSize: '0.8rem' }}>
            {t.desktopUpdateUnsigned}
          </p>
          <a className="btn-secondary" href={releasesUrl} target="_blank" rel="noreferrer">
            {t.desktopOpenReleases}
          </a>
        </>
      ) : (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', alignItems: 'center' }}>
          {phase === 'idle' || phase === 'current' || phase === 'error' ? (
            <button type="button" className="btn-secondary" onClick={() => void check()}>
              {t.desktopCheckUpdates}
            </button>
          ) : null}
          {phase === 'available' ? (
            <button
              type="button"
              className="btn-primary"
              onClick={() => void bridge.downloadUpdate?.()}
            >
              {t.desktopDownloadUpdate}
            </button>
          ) : null}
          {phase === 'ready' ? (
            <button type="button" className="btn-primary" onClick={() => void bridge.installUpdate?.()}>
              {t.desktopInstallUpdate}
            </button>
          ) : null}
          <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
            {phase === 'checking' && t.desktopUpdateChecking}
            {phase === 'available' && t.desktopUpdateAvailable(remoteVersion)}
            {phase === 'current' && t.desktopUpdateCurrent}
            {phase === 'downloading' && t.desktopUpdateDownloading(progress)}
            {phase === 'ready' && t.desktopUpdateReady(remoteVersion)}
            {phase === 'error' && error}
          </span>
        </div>
      )}
    </div>
  );
};
