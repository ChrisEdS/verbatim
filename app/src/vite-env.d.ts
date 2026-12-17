/// <reference types="vite/client" />

interface VerbatimDesktop {
  onNav?: (cb: (view: string) => void) => void;
  onAction?: (cb: (action: string) => void) => void;
}

interface Window {
  desktop?: VerbatimDesktop;
}
