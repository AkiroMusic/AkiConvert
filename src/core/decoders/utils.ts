/**
 * AkiConvert
 * Copyright (c) 2026 Akiro
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * Shared utilities for decoders.
 */

/**
 * Read a 32-bit unsigned little-endian integer from a Uint8Array.
 */
export function readUint32LE(data: Uint8Array, offset: number): number {
  return (
    (data[offset] |
      (data[offset + 1] << 8) |
      (data[offset + 2] << 16) |
      (data[offset + 3] << 24)) >>> 0
  )
}

/**
 * Read a 32-bit unsigned big-endian integer from a Uint8Array.
 */
export function readUint32BE(data: Uint8Array, offset: number): number {
  return (
    ((data[offset] << 24) |
      (data[offset + 1] << 16) |
      (data[offset + 2] << 8) |
      data[offset + 3]) >>> 0
  )
}

/**
 * Compare two Uint8Arrays for byte-for-byte equality.
 */
export function buffersEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false
  }
  return true
}

/**
 * Sniff the audio container format from the header bytes.
 * Returns an extension string like "mp3", "flac", "ogg", "wav", "m4a",
 * or null when no known signature matches.
 */
export function sniffAudioExt(data: Uint8Array): string | null {
  if (data.length < 4) return null
  // ID3 (MP3 with metadata)
  if (data[0] === 0x49 && data[1] === 0x44 && data[2] === 0x33) return 'mp3'
  // fLaC
  if (data[0] === 0x66 && data[1] === 0x4c && data[2] === 0x61 && data[3] === 0x43) return 'flac'
  // OggS
  if (data[0] === 0x4f && data[1] === 0x67 && data[2] === 0x67 && data[3] === 0x53) return 'ogg'
  // RIFF (WAV)
  if (data[0] === 0x52 && data[1] === 0x49 && data[2] === 0x46 && data[3] === 0x46) return 'wav'
  // MP3 frame sync (0xFF + 3 bits of ID)
  if (data[0] === 0xff && (data[1] & 0xe0) === 0xe0) return 'mp3'
  // ftyp at offset 4 (M4A/MP4)
  if (data.length >= 8 && data[4] === 0x66 && data[5] === 0x74 && data[6] === 0x79 && data[7] === 0x70) return 'm4a'
  return null
}

/**
 * Detect audio format by sniffing the header bytes.
 * Returns extension string like "mp3", "flac", "ogg", "wav", "m4a".
 */
export function detectAudioFormat(data: Uint8Array): string {
  return sniffAudioExt(data) ?? 'mp3'
}
