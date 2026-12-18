# Security Policy

## Supported Versions

AkiConvert has reached its **final release** (v2.2.3, released 2026-12-19).
No further security updates
will be published by the original author.

| Version | Supported          |
| ------- | ------------------ |
| 2.2.3   | :white_check_mark: final release (no further patches) |
| < 2.2.3 | :x: not supported — please upgrade to 2.2.3 or a community fork |

## Reporting a Vulnerability

Please **do not open a GitHub issue** for security problems — issues are
reserved for the fork/continuation registry, and the project is no longer
maintained.

Instead:

1. **Fork and patch it yourself.** AkiConvert is licensed under
   [GPL-3.0-only](../LICENSE), which explicitly permits you to fork the
   project, fix the vulnerability, and publish your own patched release.
   Please share the fix so other users can benefit.
2. **Optionally notify the original author** at
   [akiromusic@qq.com](mailto:akiromusic@qq.com) so the finding can be
   acknowledged and referenced here for future forks.

## Notes for Fork Maintainers

- The bundled FFmpeg binaries are pinned to 6.1.1 (see
  `scripts/download-ffmpeg.mjs`); when forking, review and update them as
  part of your own maintenance.
- The renderer runs with `sandbox: true` and a strict IPC allowlist; keep
  these properties intact when changing preload/main-process code.
- See the "Fork / Continuation" issue template to register your fork.
