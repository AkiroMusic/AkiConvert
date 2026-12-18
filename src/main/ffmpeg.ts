/**
 * AkiConvert
 * Copyright (c) 2026 Akiro
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * FFmpeg subprocess wrapper with progress parsing, cancellation support,
 * and professional-grade audio encoding parameters.
 *
 * Pure Node.js — no Electron APIs. Intended for use in the main process.
 */

import { spawn } from 'child_process'
import { resolveFfmpegPath, resolveFfprobePath } from './ffmpeg-path'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface FfmpegOptions {
  format?: 'mp3' | 'flac' | 'wav' | 'm4a' | 'aac' | 'ogg' | 'opus' | 'aiff' | 'alac'
  /** CBR bitrate string, e.g. "320k", "192k", "128k" */
  bitrate?: string
  /** VBR quality:
   *  - MP3: 0-9 (0=best, 9=worst)
   *  - AAC: 0-3 (higher = better)
   *  - Opus: 0 or 1 (off/on) */
  vbr?: number | null
  /** FLAC compression level 0-8 (default 5) */
  compressionLevel?: number | null
  /** Sample rate in Hz: 44100, 48000, 96000, 192000 */
  sampleRate?: number | null
  /** Bit depth for PCM codecs: 16, 24, 32 (WAV/AIFF/ALAC) */
  bitDepth?: number | null
  /** MP3 joint stereo mode */
  jointStereo?: boolean | null
  /** Progress callback, receives 0-100 percent */
  onProgress?: (percent: number) => void
  /** AbortSignal for cancellation */
  signal?: AbortSignal
  /** Explicit ffmpeg binary path (overrides resolver) */
  ffmpegBin?: string
  /** Explicit ffprobe binary path (overrides resolver) */
  ffprobeBin?: string
  /** Metadata to embed into output (overrides -map_metadata -1) */
  metadata?: Record<string, string>
  /** Path to a cover image file to embed */
  coverImagePath?: string
  /** Lyrics text to embed (FLAC Vorbis comment / MP3 ID3 USLT) */
  lyrics?: string
  /** Apply EBU R128 loudness normalization */
  loudnormEnabled?: boolean
  /** Target loudness in LUFS (-23 to -6, default -14) */
  loudnormTarget?: number
}

export interface FfmpegResult {
  outputPath: string
}

// ---------------------------------------------------------------------------
// Low-level: runFfmpeg
// ---------------------------------------------------------------------------

/**
 * Spawn `ffmpeg` with the given arguments and return its stderr output.
 *
 * - Parses `time=HH:MM:SS.MS` from stderr for progress reporting when
 *   `totalDurationSec` is provided.
 * - Throttles `onProgress` callbacks to ~200 ms.
 * - On `signal.abort`: kills the subprocess and rejects.
 * - On non-zero exit: rejects with a cleaned, human-readable error
 *   extracted from stderr (see `formatFfmpegError`).
 */
export async function runFfmpeg(
  args: string[],
  opts: {
    onProgress?: (percent: number) => void
    signal?: AbortSignal
    totalDurationSec?: number
    ffmpegBin?: string
  } = {}
): Promise<{ stderr: string }> {
  const bin = opts.ffmpegBin ?? 'ffmpeg'

  return new Promise<{ stderr: string }>((resolve, reject) => {
    const proc = spawn(bin, args, {
      stdio: ['ignore', 'pipe', 'pipe']
    })

    let stderr = ''
    let lastUpdate = 0
    let lastPct = -1
    // stderr 缓冲上限：长音频转换会持续输出进度行，若全部累积可能
    // 无界增长。错误/摘要信息总在尾部，只保留末尾 64 KiB 足够。
    const MAX_STDERR = 64 * 1024

    // --- abort handling ---
    const onAbort = (): void => {
      try {
        proc.kill('SIGTERM')
      } catch {
        // subprocess may already have exited
      }
    }

    if (opts.signal) {
      if (opts.signal.aborted) {
        onAbort()
        reject(new Error('aborted'))
        return
      }
      opts.signal.addEventListener('abort', onAbort, { once: true })
    }

    // --- stderr parsing & progress ---
    proc.stderr.on('data', (chunk: Buffer) => {
      const s = chunk.toString()
      stderr = (stderr + s).slice(-MAX_STDERR)

      const { onProgress, totalDurationSec, signal } = opts
      if (onProgress && totalDurationSec && totalDurationSec > 0 && !signal?.aborted) {
        const m = s.match(/time=(\d+):(\d+):(\d+\.\d+)/)
        if (m) {
          const cur = +m[1] * 3600 + +m[2] * 60 + +m[3]
          const pct = Math.min(100, (cur / totalDurationSec) * 100)
          const now = Date.now()
          if (now - lastUpdate >= 200 && Math.abs(pct - lastPct) >= 0.5) {
            lastUpdate = now
            lastPct = pct
            onProgress(pct)
          }
        }
      }
    })

    // --- lifetime events ---
    proc.on('error', (err: Error) => {
      // ENOENT means the binary could not be spawned (not installed / not
      // found) — surface a friendly message instead of the raw error so the
      // user knows to install FFmpeg or point Settings at its path.
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        reject(new Error('FFmpeg binary not found. Please install FFmpeg or select its path in Settings.'))
        return
      }
      reject(err)
    })

    proc.on('close', (code: number | null) => {
      // Clean up abort listener
      if (opts.signal) {
        opts.signal.removeEventListener('abort', onAbort)
      }

      if (opts.signal?.aborted) {
        reject(new Error('aborted'))
        return
      }

      if (code === 0) {
        resolve({ stderr })
      } else {
        reject(new Error(`ffmpeg exited ${code}: ${formatFfmpegError(stderr)}`))
      }
    })
  })
}

/**
 * Extract a concise, human-readable error message from raw ffmpeg stderr.
 *
 * ffmpeg writes progress updates (carriage returns), overwrite markers
 * (backspaces) and ANSI color codes to stderr, so the raw tail is garbled
 * and full of noise when shown to users (e.g. "tream #0:0:Audio:fac").
 * This function:
 *   1. Strips ANSI escape sequences.
 *   2. Resolves backspace characters (`\b` deletes the preceding char).
 *   3. Splits progress-update lines on `\r`.
 *   4. Prefers the first line that actually looks like an error, falling
 *      back to the last meaningful line when nothing error-like is found.
 */
export function formatFfmpegError(stderr: string): string {
  // 1. Strip ANSI escape sequences (colors, cursor moves)
  let clean = stderr.replace(/\u001b\[[0-9;]*[a-zA-Z]/g, '')

  // 2. Resolve backspaces: \b deletes the preceding character
  const resolved: string[] = []
  for (const ch of clean) {
    if (ch === '\b') {
      resolved.pop()
    } else {
      resolved.push(ch)
    }
  }
  clean = resolved.join('')

  // 3. Split into logical lines (ffmpeg uses \r to overwrite progress)
  const lines = clean
    .split(/\r\n|\r|\n/)
    .map((l) => l.trim())
    .filter(Boolean)

  // 4. Drop noise/progress lines and the generic "Conversion failed!" trailer
  const informative = lines.filter(
    (l) =>
      !/^(size=|time=|bitrate=|speed=|frame=|fps=|stream mapping|press \[q\]|configuration:|built with|ffmpeg version|  --)/i.test(l) &&
      !/^conversion failed!?$/i.test(l)
  )

  // 5. Prefer the first line that looks like a real error (root cause
  //    usually appears before the cascade of follow-up failures)
  const errorLines = informative.filter((l) =>
    /error|invalid|cannot|unable|could not|failed|no such|not found|unknown|corrupt|does not contain|no streams|no packets|nothing was written|permission|denied/i.test(
      l
    )
  )
  const picked = errorLines.length > 0 ? errorLines[0] : informative[informative.length - 1]
  const message = picked || 'unknown ffmpeg error'
  return message.length > 300 ? message.slice(0, 300) + '…' : message
}

// ---------------------------------------------------------------------------
// probeDuration
// ---------------------------------------------------------------------------

/**
 * Probe the duration (in seconds) of an audio file using ffprobe.
 *
 * Returns `0` on any error (file not found, not a valid media, ffprobe
 * not installed, etc.).
 */
export async function probeDuration(
  filePath: string,
  opts: { ffprobeBin?: string } = {}
): Promise<number> {
  const bin = opts.ffprobeBin ?? 'ffprobe'

  return new Promise<number>((resolve) => {
    const proc = spawn(bin, [
      '-v', 'error',
      '-show_entries', 'format=duration',
      '-of', 'default=noprint_wrappers=1:nokey=1',
      filePath
    ], {
      stdio: ['ignore', 'pipe', 'pipe']
    })

    let out = ''
    proc.stdout.on('data', (chunk: Buffer) => {
      out += chunk.toString()
    })

    proc.on('close', () => {
      resolve(parseFloat(out) || 0)
    })

    proc.on('error', () => {
      resolve(0)
    })
  })
}

// ---------------------------------------------------------------------------
// extractLyrics: pull lyrics tag from an audio file via ffprobe
// ---------------------------------------------------------------------------

/**
 * Extract the `lyrics` tag from an audio file using ffprobe.
 * Returns the lyrics text, or null if no lyrics tag is present.
 */
export async function extractLyrics(
  filePath: string,
  opts: { ffprobeBin?: string } = {}
): Promise<string | null> {
  const bin = opts.ffprobeBin ?? 'ffprobe'

  return new Promise<string | null>((resolve) => {
    const proc = spawn(bin, [
      '-v', 'error',
      '-show_entries', 'format_tags=lyrics',
      '-of', 'default=noprint_wrappers=1:nokey=1',
      filePath
    ], {
      stdio: ['ignore', 'pipe', 'pipe']
    })

    let out = ''
    proc.stdout.on('data', (chunk: Buffer) => {
      out += chunk.toString()
    })

    proc.on('close', () => {
      const trimmed = out.trim()
      resolve(trimmed || null)
    })

    proc.on('error', () => {
      resolve(null)
    })
  })
}

// ---------------------------------------------------------------------------
// High-level: run
// ---------------------------------------------------------------------------

/**
 * Full conversion pipeline: build ffmpeg arguments from options, probe
 * source duration for progress, execute the conversion.
 *
 * @param inputPath  Absolute path to the source audio file.
 * @param outputPath Absolute path for the converted output file.
 * @param options    Encoding options.
 */
export async function run(
  inputPath: string,
  outputPath: string,
  options: FfmpegOptions = {}
): Promise<FfmpegResult> {
  const {
    format = 'mp3',
    bitrate,
    vbr,
    compressionLevel,
    sampleRate,
    bitDepth,
    jointStereo,
    onProgress,
    signal,
    ffmpegBin,
    ffprobeBin,
    metadata,
    coverImagePath,
    lyrics,
    loudnormEnabled,
    loudnormTarget
  } = options

  // Resolve binary paths
  const resolvedFfmpegBin = ffmpegBin ?? resolveFfmpegPath({ platform: process.platform })
  const resolvedFfprobeBin = ffprobeBin ?? resolveFfprobePath({ platform: process.platform })

  // --- Build ffmpeg argument list ---
  const args: string[] = ['-y']

  // ---- ALL input files declared first (FFmpeg requirement) ----
  args.push('-i', inputPath)
  if (coverImagePath) {
    // Cover image as second input stream
    args.push('-i', coverImagePath)
  }

  // ---- Output options follow AFTER all input declarations ----
  if (coverImagePath) {
    // Explicit stream mapping: audio from first input, cover from second
    args.push('-map', '0:a', '-map', '1:0', '-disposition:v', 'attached_pic')
  } else {
    args.push('-vn')
  }
  args.push('-map_metadata', '-1')

  // Write ID3v2 tags for MP3/M4A output (needed even with metadata flag)
  if (format === 'mp3' || format === 'm4a' || format === 'aac') {
    args.push('-write_id3v2', '1')
  }

  // Apply metadata tags
  if (metadata) {
    for (const [key, value] of Object.entries(metadata)) {
      if (value) args.push('-metadata', `${key}=${value}`)
    }
  }

  // Embed lyrics if provided
  if (lyrics) {
    args.push('-metadata', `lyrics=${lyrics}`)
  }

  // Apply loudness normalization filter (EBU R128)
  if (options.loudnormEnabled && options.loudnormTarget != null) {
    args.push('-af', `loudnorm=I=${options.loudnormTarget}:LRA=7:TP=-1`)
  }

  switch (format) {
    case 'mp3': {
      args.push('-codec:a', 'libmp3lame', '-b:a', bitrate ?? '320k')
      if (vbr != null) {
        args.push('-q:a', String(vbr))
      }
      if (jointStereo != null) {
        args.push('-joint_stereo', jointStereo ? '1' : '0')
      }
      if (sampleRate != null) {
        args.push('-ar', String(sampleRate))
      }
      break
    }

    case 'flac': {
      args.push('-codec:a', 'flac')
      if (compressionLevel != null) {
        args.push('-compression_level', String(compressionLevel))
      }
      if (bitDepth != null) {
        if (bitDepth === 16) args.push('-sample_fmt', 's16')
        else if (bitDepth === 24) args.push('-sample_fmt', 's32')  // FLAC stores 24-bit in s32
        else if (bitDepth === 32) args.push('-sample_fmt', 's32')
      }
      if (sampleRate != null) {
        args.push('-ar', String(sampleRate))
      }
      break
    }

    case 'wav': {
      if (bitDepth === 24) {
        args.push('-codec:a', 'pcm_s24le')
      } else if (bitDepth === 32) {
        args.push('-codec:a', 'pcm_f32le')
      } else {
        args.push('-codec:a', 'pcm_s16le')
      }
      if (sampleRate != null) {
        args.push('-ar', String(sampleRate))
      }
      break
    }

    case 'm4a':
    case 'aac': {
      args.push('-codec:a', 'aac', '-b:a', bitrate ?? '320k')
      if (vbr != null) {
        args.push('-q:a', String(vbr))
      }
      if (sampleRate != null) {
        args.push('-ar', String(sampleRate))
      }
      break
    }

    case 'ogg':
    case 'opus': {
      args.push('-codec:a', 'libopus', '-b:a', bitrate ?? '192k')
      if (vbr != null) {
        args.push('-vbr', vbr ? '1' : '0')
      }
      if (sampleRate != null) {
        args.push('-ar', String(sampleRate))
      }
      break
    }

    case 'aiff': {
      if (bitDepth === 24) {
        args.push('-codec:a', 'pcm_s24be')
      } else if (bitDepth === 32) {
        args.push('-codec:a', 'pcm_f32be')
      } else {
        args.push('-codec:a', 'pcm_s16be')
      }
      if (sampleRate != null) {
        args.push('-ar', String(sampleRate))
      }
      break
    }

    case 'alac': {
      args.push('-codec:a', 'alac')
      if (bitDepth != null) {
        if (bitDepth === 16) args.push('-sample_fmt', 's16')
        else if (bitDepth === 24 || bitDepth === 32) args.push('-sample_fmt', 's32')
      }
      if (sampleRate != null) {
        args.push('-ar', String(sampleRate))
      }
      break
    }

    default: {
      // Exhaustiveness guard — the union type should make this unreachable
      const _exhaustive: never = format
      throw new Error(`Unsupported output format: ${_exhaustive}`)
    }
  }

  args.push(outputPath)

  // --- Execute ---
  const totalDuration = await probeDuration(inputPath, { ffprobeBin: resolvedFfprobeBin })

  await runFfmpeg(args, {
    onProgress,
    signal,
    totalDurationSec: totalDuration,
    ffmpegBin: resolvedFfmpegBin
  })

  return { outputPath }
}
