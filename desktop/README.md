# Verbatim Desktop

Electron shell for Mac, Windows, and Linux. It starts a local server on port **4318** (Gemini CLI + LLM proxy + the built UI) and opens it in its own window.

## Start from the repo

Node 20, in this folder:

```bash
cd ../app && npm install
cd ../desktop && npm install
npm start
```

## Package

```bash
cd desktop
npm run dist
```

Output is under `desktop/dist/`:

- macOS: `.dmg` and `.zip` for this Mac’s architecture
- Windows: NSIS installer
- Linux: AppImage and `.deb`

GitHub Actions (`.github/workflows/desktop.yml`) builds every platform. A tag `v*` uploads the files as a GitHub Release, including `latest*.yml` for in-app updates.

Without Apple and Windows certificates the packages are unsigned. Linux AppImage starts directly. Windows may show SmartScreen. Unsigned macOS downloads often need:

```bash
sh scripts/unquarantine.sh /Applications/Verbatim.app
# or: xattr -dr com.apple.quarantine /Applications/Verbatim.app
```

Signing uses the same Actions secrets as SETBUILDER: `MAC_CSC_LINK`, `MAC_CSC_KEY_PASSWORD`, `APPLE_API_KEY`, `APPLE_API_KEY_ID`, `APPLE_API_ISSUER`, `WIN_CSC_LINK`, `WIN_CSC_KEY_PASSWORD`. Empty secrets leave the build unsigned.
