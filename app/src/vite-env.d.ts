/// <reference types="vite/client" />

interface VerbatimDesktopInfo {
  version: string;
  name: string;
  packaged: boolean;
  platform: string;
  arch: string;
  electron?: string;
  updateSupported: boolean;
  updateManualOnly: boolean;
  releasesUrl: string;
}

interface VerbatimDesktopUpdateEvent {
  type: 'checking' | 'available' | 'not-available' | 'progress' | 'downloaded' | 'error';
  version?: string;
  percent?: number;
  message?: string;
  code?: string;
}

interface VerbatimDesktop {
  platform?: string;
  onNav?: (cb: (view: string) => void) => void;
  onAction?: (cb: (action: string) => void) => void;
  getInfo?: () => Promise<VerbatimDesktopInfo>;
  checkForUpdates?: () => Promise<{ ok: boolean; message?: string; code?: string }>;
  downloadUpdate?: () => Promise<{ ok: boolean; message?: string; code?: string }>;
  installUpdate?: () => Promise<{ ok: boolean; message?: string; code?: string }>;
  onUpdateEvent?: (cb: (event: VerbatimDesktopUpdateEvent) => void) => () => void;
}

interface Window {
  desktop?: VerbatimDesktop;
}
