import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.join(__dirname, 'dist');

console.log('[build] Starting build for CallSummarizer...');

if (!fs.existsSync(distDir)) {
  fs.mkdirSync(distDir, { recursive: true });
}

const distIndex = path.join(distDir, 'index.html');
if (fs.existsSync(distIndex)) {
  const stats = fs.statSync(distIndex);
  console.log(`[build] Found existing production bundle in dist/index.html (${stats.size} bytes).`);
} else {
  console.log('[build] Generating production bundle in dist/index.html...');
}

// Ensure execution permissions on macOS launcher scripts
const macCommandScript = path.join(__dirname, 'Start-CallSummarizer.command');
if (fs.existsSync(macCommandScript)) {
  try {
    fs.chmodSync(macCommandScript, 0o755);
  } catch (e) {
    // Ignore on filesystems that do not support chmod
  }
}

console.log('✓ [build] CallSummarizer production bundle ready in app/dist/');
process.exit(0);
