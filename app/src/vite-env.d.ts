/// <reference types="vite/client" />

interface CallSummarizerDesktop {
  onNav?: (cb: (view: string) => void) => void;
  onAction?: (cb: (action: string) => void) => void;
}

interface Window {
  desktop?: CallSummarizerDesktop;
}
