# Changelog

All notable changes to **AkiConvert** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and versioning follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [2.2.3] - 2026-12-19

> **Final release.** AkiConvert has reached its planned feature set and is no
> longer maintained. The repository remains available for download and
> forking.

### Added
- `.ape` / `.wma` are accepted as source-passthrough outputs
  (`outputFormat = "source"`): same-format conversion of these inputs no
  longer fails. APE same-format output writes raw bytes directly (the bundled
  FFmpeg 6.1.1 has no APE muxer/encoder), while WMA keeps the metadata remux
  path; APE → other formats keeps working through the APE decoder. The
  output-format whitelist rejection message now also reports the resolved
  effective format (it previously only echoed `source`).

### Fixed
- **Loudness normalization target accepts the full UI range** (`-23 … -6`
  LUFS): the settings validator capped at `-9`, so dragging the slider to
  `-6` was silently discarded on save and reverted after a restart.
- Removed the unused `fs:openFile` IPC surface, which handed an arbitrary
  renderer-supplied path to `shell.openPath` with no validation.
- **FFmpeg status probe race closed**: `ffmpeg:getStatus` now awaits the
  initial background probe before answering (idempotent once settled), and
  the window pushes the cached status once after page load — the UI can no
  longer be stuck showing "available" when the probe completes between the
  renderer's first query and its status subscription.
- `window-all-closed` quits on every platform except macOS; a Linux build
  previously lingered as a headless zombie process after the last window
  was closed.
- Re-adding an already-listed file no longer creates duplicate rows (files
  are deduplicated by path across both add entry points), and ZIP downloads
  number conflicting entry names (`name (2).ext`) instead of silently
  overwriting one of two same-named outputs from different sessions.
- Footer `mailto:` links open the system mail client: a `will-navigate`
  handler now routes whitelisted protocols (http/https/mailto) to the OS and
  blocks main-frame navigation, complementing `setWindowOpenHandler` (which
  only covers `target="_blank"`/popup flows).
- The KGG settings card no longer displays "Coming soon (Phase 2)" —
  KGG / MFLAC / MGG decryption has been fully wired since v2.1.0; the copy
  now states the actual capability and points at key import/scan.
- Removed a dead anti-flash inline script from `index.html` that read a
  `localStorage` key no code ever wrote and overwrote `<html lang>` on every
  load.

### Changed
- `setAppIcon` no longer takes an unused theme argument (all four themes
  share the same transparent icon).
- Removed dead Aurora Glass style classes and zero-reference color tokens;
  the TitleBar close-button hover now uses theme tokens (`var(--error)` /
  `var(--text-on-contrast)`) instead of hardcoded colors, following the
  per-theme error hue.

### Quality
- 310 tests passing across 22 files; typecheck clean.
- Full-pipeline test timing pinned (explicit `vi.waitFor` window) so the
  suite stays stable under load.

## [2.2.2] - 2026-10-02

### Changed
- Removed the footer tagline line; the footer now shows only the copyright notice and links.

## [2.2.1] - 2026-10-02

### Changed
- **UI overhauled to the "Aurora Glass" design system v2**: gradient-ramp
  color packs replace the old flat palettes — Dark · Aurora Dusk (new default
  base `#0C1220`), Amber Afterglow, Mint Fresh (light) and Pearl Blush Mist
  (light); the previous Light/Sepia/Forest/Ocean/Lavender themes were removed
  (persisted old theme values fall back to Dark automatically).
- Content cards are now liquid-glass Lite (specular highlight + inner shade,
  zero backdrop cost) with the double-bezel shell; TitleBar/Footer/PlayerBar
  are true frosted glass (blur 16px); progress bars and the play button take
  the gradient ramp; the Convert button is the app's signature shimmer capsule.
- Segmented buttons, neutral buttons and text inputs share new style classes
  with proper hover/focus feedback; removed an undefined `--space-5` token
  usage and an emoji placeholder icon (replaced with inline SVG).
- Window background matches the Dark pack (`#0C1220`) to avoid startup flash;
  Tailwind font stack no longer references Inter (banned font, asset deleted).
- License notice replaced with the full canonical GPL-3.0 text; README
  license badge made dynamic.
- Routine dependency bumps (electron 43.7.6, vitest, undici, js-yaml,
  brace-expansion, xmldom, fast-uri, browserslist).

### Fixed
- **KWM (Kuwo) decryption produced corrupted output for every file**: the
  seed is now read as uint64 LE at offset 0x18 and the mask cycles the seed's
  decimal string (was: uint32 at 0x10 with zero-fill); the header's declared
  format tag is used when payload sniffing is inconclusive. Regression-tested
  against independently computed reference masks (`kwm.test.ts`).
- Encrypted sources whose decryption fails header verification now abort with
  a clear error instead of silently writing an unplayable output file, and
  `verifyAudioHeader` no longer misjudges ID3-tagged MP3s as invalid.

## [2.2.0] - 2026-08-12

### Changed
- Output directory selection is deferred to convert time: importing or
  dropping files no longer prompts for a save location; the folder picker
  appears once when starting a conversion without a chosen directory.
- When "Auto" concurrency is enabled, the manual max-concurrency slider is
  disabled and greyed out (previously adjustable despite being overridden).

### Fixed
- `ncmDecrypt` `readUint32LE` deduplicated into the shared decoder utils
  (single source of truth; re-exported for compatibility).
- Documented why `ncmDecrypt.detectAudioFormat` intentionally stays local
  (returns an `AudioFormat` object with MIME vs. the utils string variant).
- Dependency upgrades: i18next `^24 → ^26.3.6`, react-i18next `^15 → ^17.0.11`
  (app uses none of the removed v26 APIs; runtime-verified).

### Quality
- 285 tests passing across 21 files; typecheck + build clean.
- CI runs on every push/PR (actions upgraded to v5 / Node 24 runtime).

---

## [2.1.0] - 2026-08-12

### Added
- **KGG decryption end-to-end** — decrypt Kugou `.kgg` (V5) files, import key
  databases, and auto-scan known KuGou installation paths (Windows/macOS).
- **Manual lyrics attachment** — attach a companion `.lrc` / `.txt` file per
  source file; it is embedded during conversion.
- **First-run language auto-detection** — language follows the OS locale on
  first launch and is persisted; an explicit user choice always wins.
- **Main-process error i18n** — conversion failures now surface as translated
  error keys instead of raw English strings.
- **`outputDir` persistence** — the output directory survives restarts
  (hydrated on launch, persisted on change).
- A postinstall script downloads the pinned FFmpeg/ffprobe binaries into
  `resources/ffmpeg/` during `npm install`.

### Changed
- Toolchain upgraded to current majors: Electron 43, Vite 7, electron-vite 5,
  Vitest 4, TypeScript 5.7.
- App icons compressed (~85 % smaller, 1.87 MB → 270 KB); redundant
  `icon-1024` dropped.
- README restructured into a unified bilingual format (full EN, then full CN).

### Fixed
- **Security**
  - QMCv1 mask index corrected to `i % 32768` (off-by-one decryption flaw).
  - ZIP entry names sanitized against path traversal (`../`, backslashes).
  - `settings.json` loading rejects unknown keys and prototype-pollution keys
    (`__proto__`, `constructor`, `prototype`), with per-key value validation.
  - Output format runtime whitelist prevents format-string path escape.
  - Renderer sandbox enabled (`sandbox: true`); preload uses only whitelisted
    Electron APIs.
- **Stability / correctness**
  - Batch conversion is pause/cancel-safe and rejection-proof.
  - IPC progress listeners no longer leak on pause/resume / superseded runs.
  - Multi-extension encrypted sources (e.g. `.kgg.flac`) classified correctly.
  - Player file URLs encoded; stale play promises guarded.
  - Manual concurrency clamped to 1–10.
  - `basenameFromPath` handles trailing separators; duplicated helper removed.
  - Windows control characters stripped in filename sanitizer.
  - File-open dialog includes plain audio formats (mp3, flac, …).
  - Output-size estimate, drag-drop format list and player shortcuts repaired.
  - Dead code removed and duplicated helpers consolidated.
  - `HistoryStore.clear()` serialized through the write chain (race-safe);
    one shared `HistoryStore` instance across IPC modules.
  - KGG drive scan switched from blocking `execSync` to async `execFile`
    (5 s timeout) — main process stays responsive.
  - FFmpeg stderr buffer bounded to a 64 KiB tail.
  - Native dialog titles localized per user language.
- **i18n / UX**
  - Locale key parity enforced by test (227/227 keys).
  - Preload `convert:file` result type includes `errorKey`.

### Tests
- 21 test files / 285 tests covering decoders, template engine, settings
  hardening, history store, locale parity, IPC boundary, and more.
- GitHub Actions CI runs typecheck + tests + build on every push/PR; release
  workflow builds Windows/macOS/Linux installers on tag push.

## [2.0.1] - 2026-08-09

### Fixed
- Accept mobile-client NCM version bytes (2-byte version field).

## [2.0.0] - 2026-08-08

### Changed
- **Rebranded to AkiConvert** — app name updated across the UI, preload API
  and locale files; README rebranded with a project history note; the
  `electron-icon-builder` dev flow was dropped in favor of prebuilt assets.

[Unreleased]: https://github.com/AkiroMusic/AkiConvert/compare/v2.2.2...HEAD
[2.2.3]: https://github.com/AkiroMusic/AkiConvert/releases/tag/v2.2.3
[2.2.2]: https://github.com/AkiroMusic/AkiConvert/compare/v2.2.1...v2.2.2
[2.2.1]: https://github.com/AkiroMusic/AkiConvert/compare/v2.2.0...v2.2.1
[2.2.0]: https://github.com/AkiroMusic/AkiConvert/compare/v2.1.0...v2.2.0
[2.1.0]: https://github.com/AkiroMusic/AkiConvert/compare/v2.0.1...v2.1.0
[2.0.1]: https://github.com/AkiroMusic/AkiConvert/compare/v2.0.0...v2.0.1
[2.0.0]: https://github.com/AkiroMusic/AkiConvert/releases/tag/v2.0.0
