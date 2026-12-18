/**
 * AkiConvert
 * Copyright (c) 2026 Akiro
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { describe, it, expect } from 'vitest'
import { formatTime, formatVolume, toFileUrl } from './player'

describe('formatTime', () => {
  it('formats 0 seconds as "0:00"', () => {
    expect(formatTime(0)).toBe('0:00')
  })

  it('formats 65 seconds as "1:05"', () => {
    expect(formatTime(65)).toBe('1:05')
  })

  it('formats 3661 seconds as "61:01"', () => {
    expect(formatTime(3661)).toBe('61:01')
  })

  it('formats negative seconds as "0:00"', () => {
    expect(formatTime(-1)).toBe('0:00')
  })
})

describe('formatVolume', () => {
  it('formats 0 as "0%"', () => {
    expect(formatVolume(0)).toBe('0%')
  })

  it('formats 0.7 as "70%"', () => {
    expect(formatVolume(0.7)).toBe('70%')
  })

  it('formats 1 as "100%"', () => {
    expect(formatVolume(1)).toBe('100%')
  })

  it('formats 0.05 as "5%"', () => {
    expect(formatVolume(0.05)).toBe('5%')
  })

  it('formats 0.345 as "35%"', () => {
    expect(formatVolume(0.345)).toBe('35%')
  })
})

describe('toFileUrl', () => {
  it('encodes # and ? which encodeURI leaves unsafe', () => {
    expect(toFileUrl('C:\\Music\\song#1?.flac')).toBe('file:///C:/Music/song%231%3F.flac')
  })

  it('preserves the drive colon and encodes unicode and spaces', () => {
    expect(toFileUrl('D:/音乐/我的 歌.mp3')).toBe(
      'file:///D:/%E9%9F%B3%E4%B9%90/%E6%88%91%E7%9A%84%20%E6%AD%8C.mp3'
    )
  })

  it('normalizes backslashes to forward slashes', () => {
    expect(toFileUrl('C:\\Users\\me\\Music\\a b\\c#d.flac')).toBe(
      'file:///C:/Users/me/Music/a%20b/c%23d.flac'
    )
  })

  it('percent-encodes a literal % ("100% Off") so the audio element decodes it back correctly', () => {
    // encodeURI 自带 % → %25：编码结果经 decode 还原为原文件名
    expect(toFileUrl('C:\\Music\\100% Off.flac')).toBe('file:///C:/Music/100%25%20Off.flac')
    expect(decodeURIComponent(toFileUrl('C:\\Music\\100% Off.flac'))).toBe(
      'file:///C:/Music/100% Off.flac'
    )
  })

  it('keeps a literal "%20" filename distinct from a space ("%20" must not decode to space)', () => {
    expect(toFileUrl('C:\\Music\\a%20b.flac')).toBe('file:///C:/Music/a%2520b.flac')
    expect(decodeURIComponent(toFileUrl('C:\\Music\\a%20b.flac'))).toBe('file:///C:/Music/a%20b.flac')
  })
})
