/**
 * AkiConvert
 * Copyright (c) 2026 Akiro
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { describe, it, expect, beforeEach } from 'vitest'
import { useAppStore, AppSettings, FileEntry } from './useAppStore'

// Snapshot the pristine store once, then restore it before each test so
// mutations never leak between cases.
const initialState = useAppStore.getState()

beforeEach(() => {
  useAppStore.setState(initialState)
})

function persistedSettings(overrides: Partial<AppSettings>): AppSettings {
  return { ...useAppStore.getState().settings, ...overrides }
}

describe('applyPersistedSettings', () => {
  it('hydrates outputDir and merges persisted settings into state', () => {
    useAppStore.getState().applyPersistedSettings(
      persistedSettings({
        outputDir: 'D:\\out',
        language: 'zh-CN',
        theme: 'amber',
        outputFormat: 'flac',
        concurrentLimit: 5
      })
    )

    const state = useAppStore.getState()
    expect(state.outputDir).toBe('D:\\out')
    expect(state.settings.outputDir).toBe('D:\\out')
    expect(state.settings.language).toBe('zh-CN')
    expect(state.settings.theme).toBe('amber')
    expect(state.settings.outputFormat).toBe('flac')
    expect(state.settings.concurrentLimit).toBe(5)
  })

  it('normalizes an empty persisted outputDir to null', () => {
    useAppStore.getState().applyPersistedSettings(persistedSettings({ outputDir: '' }))

    const state = useAppStore.getState()
    expect(state.outputDir).toBeNull()
    expect(state.settings.outputDir).toBe('')
  })
})

describe('addFiles', () => {
  const entry = (filePath: string): FileEntry => ({
    id: filePath,
    filePath,
    fileName: filePath.replace(/^.*[\\/]/, ''),
    fileSize: 0,
    status: 'pending',
    progress: 0
  })

  it('adds new files and counts them in stats.total', () => {
    useAppStore.getState().addFiles([entry('C:\\m\\a.flac'), entry('C:\\m\\b.flac')])

    const state = useAppStore.getState()
    expect(state.files.map((f) => f.filePath)).toEqual(['C:\\m\\a.flac', 'C:\\m\\b.flac'])
    expect(state.stats.total).toBe(2)
  })

  it('dedupes by filePath — re-adding the same file must not create a duplicate row', () => {
    useAppStore.getState().addFiles([entry('C:\\m\\a.flac')])
    useAppStore.getState().addFiles([entry('C:\\m\\a.flac'), entry('C:\\m\\b.flac')])

    const state = useAppStore.getState()
    expect(state.files.map((f) => f.filePath)).toEqual(['C:\\m\\a.flac', 'C:\\m\\b.flac'])
    // total 只统计实际新增的条目（1），而不是本次调用传入的数量（2）
    expect(state.stats.total).toBe(2)
  })
})
