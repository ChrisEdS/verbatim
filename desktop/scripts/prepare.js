const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const desktopDir = path.join(__dirname, '..');
const repoRoot = path.join(desktopDir, '..');
const appDir = path.join(repoRoot, 'app');
const bundleDir = path.join(desktopDir, 'bundle');
const webDir = path.join(bundleDir, 'web');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const shell = process.platform === 'win32';

execFileSync(npm, ['run', 'build'], { cwd: appDir, stdio: 'inherit', shell });

fs.rmSync(bundleDir, { recursive: true, force: true });
fs.mkdirSync(webDir, { recursive: true });
fs.cpSync(path.join(appDir, 'dist'), webDir, { recursive: true });

execFileSync(
  npx,
  [
    'esbuild',
    path.join(appDir, 'server/desktopServer.ts'),
    '--bundle',
    '--platform=node',
    '--format=cjs',
    `--outfile=${path.join(bundleDir, 'server.cjs')}`,
    '--legal-comments=none'
  ],
  { cwd: desktopDir, stdio: 'inherit', shell }
);

if (!fs.existsSync(path.join(bundleDir, 'server.cjs'))) {
  throw new Error(`Server fehlt: ${path.join(bundleDir, 'server.cjs')}`);
}
if (!fs.existsSync(path.join(webDir, 'index.html'))) {
  throw new Error(`Web-Bundle fehlt: ${path.join(webDir, 'index.html')}`);
}

console.log(`Verbatim desktop bundle ready: ${bundleDir}`);
