/**
 * AkiConvert
 * Copyright (c) 2026 Akiro
 * SPDX-License-Identifier: GPL-3.0-only
 */

/**
 * 测试 ZIP 条目名消毒函数 sanitizeZipEntryName：JSZip 会按原样保存条目名，
 * `../evil.txt` 之类的名字在解压时可能写出目标目录（zip-slip），绝对路径
 * 与 NUL/控制字符同样危险。该函数为纯函数（不依赖 electron 运行时），
 * mock electron 仅为了让模块在 vitest node 环境下可加载。
 */

import { describe, it, expect, vi, beforeAll } from 'vitest'

vi.mock('electron', () => ({
  ipcMain: { handle: vi.fn() },
  dialog: { showOpenDialog: vi.fn(), showSaveDialog: vi.fn() }
}))

let sanitizeZipEntryName: (name: string) => string
let dedupeZipEntryName: (name: string, used: Set<string>) => string

beforeAll(async () => {
  const mod = await import('./zip')
  sanitizeZipEntryName = mod.sanitizeZipEntryName
  dedupeZipEntryName = mod.dedupeZipEntryName
})

describe('sanitizeZipEntryName', () => {
  it('collapses Windows backslash traversal', () => {
    expect(sanitizeZipEntryName('..\\..\\evil.txt')).toBe('evil.txt')
  })

  it('collapses forward-slash traversal', () => {
    expect(sanitizeZipEntryName('../../evil.txt')).toBe('evil.txt')
  })

  it('strips leading slash from absolute paths', () => {
    expect(sanitizeZipEntryName('/abs/name.txt')).toBe('abs/name.txt')
  })

  it('removes intermediate parent-directory segments', () => {
    expect(sanitizeZipEntryName('a/../../b.txt')).toBe('b.txt')
  })

  it('replaces NUL and control characters with underscore', () => {
    expect(sanitizeZipEntryName('nul\u0000char.txt')).toBe('nul_char.txt')
  })

  it('keeps normal relative paths unchanged', () => {
    expect(sanitizeZipEntryName('normal/file.txt')).toBe('normal/file.txt')
  })

  it('normalizes backslashes to forward slashes throughout', () => {
    expect(sanitizeZipEntryName('dir\\sub\\file.txt')).toBe('dir/sub/file.txt')
  })

  it('falls back to a safe name when nothing remains', () => {
    expect(sanitizeZipEntryName('../../')).toBe('file')
    expect(sanitizeZipEntryName('..')).toBe('file')
  })
})

describe('dedupeZipEntryName', () => {
  it('returns the base name when it is unused', () => {
    expect(dedupeZipEntryName('song.flac', new Set())).toBe('song.flac')
  })

  it('appends (2) before the extension on first conflict', () => {
    expect(dedupeZipEntryName('song.flac', new Set(['song.flac']))).toBe('song (2).flac')
  })

  it('skips to the next free number when several names conflict', () => {
    expect(dedupeZipEntryName('song.flac', new Set(['song.flac', 'song (2).flac']))).toBe('song (3).flac')
  })

  it('handles extensionless names', () => {
    expect(dedupeZipEntryName('song', new Set(['song']))).toBe('song (2)')
  })

  it('treats leading-dot hidden file names as extensionless', () => {
    expect(dedupeZipEntryName('.hidden', new Set(['.hidden']))).toBe('.hidden (2)')
  })

  it('makes a fully duplicate batch unique (two sessions, same output name)', () => {
    const used = new Set<string>()
    const names = ['song.flac', 'song.flac', 'song.flac'].map((n) => {
      const entry = dedupeZipEntryName(n, used)
      used.add(entry)
      return entry
    })
    expect(names).toEqual(['song.flac', 'song (2).flac', 'song (3).flac'])
  })

  it('assembles a real ZIP where a duplicate output name keeps both entries (two sessions)', async () => {
    // 复现 ZIP handler 的组装路径：sanitize → dedupe → zip.file → generateAsync。
    // JSZip 对重复条目名静默替换，不加序号时两个会话的同名输出会丢失一个。
    const JSZip = (await import('jszip')).default
    const used = new Set<string>()
    const names = ['song.flac', 'song.flac'].map((n) => {
      const entry = dedupeZipEntryName(sanitizeZipEntryName(n), used)
      used.add(entry)
      return entry
    })
    const zip = new JSZip()
    names.forEach((n, i) => zip.file(n, Buffer.from(`data-${i}`)))
    const buf = await zip.generateAsync({ type: 'nodebuffer' })

    const loaded = await JSZip.loadAsync(buf)
    expect(Object.keys(loaded.files)).toEqual(['song.flac', 'song (2).flac'])
    expect(await loaded.file('song.flac')!.async('string')).toBe('data-0')
    expect(await loaded.file('song (2).flac')!.async('string')).toBe('data-1')
  })
})
