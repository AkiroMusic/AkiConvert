/**
 * AkiConvert
 * Copyright (c) 2026 Akiro
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * JSONL-based conversion history store.
 * Persists to a JSONL file in the user's application data directory.
 * Keeps a maximum of 500 records, newest first on retrieval.
 */

import { appendFile, readFile, unlink, writeFile } from 'fs/promises'
import { existsSync } from 'fs'
import { join } from 'path'
import type { HistoryRecord } from '../shared/types'

export type { HistoryRecord }

export class HistoryStore {
  private readonly filePath: string
  private readonly maxEntries: number
  // 串行写链：保证 append + trimIfNeeded 整体顺序执行，避免并发批量转换时
  // read-modify-write 竞态导致丢行（readAll 时读到半截/被覆盖的数据）
  private writeChain: Promise<void> = Promise.resolve()

  constructor(userDataDir: string, maxEntries: number = 500) {
    this.filePath = join(userDataDir, 'history.jsonl')
    this.maxEntries = maxEntries
  }

  /**
   * Append a record to the history file, then trim if needed.
   */
  async append(record: HistoryRecord): Promise<void> {
    try {
      const line = JSON.stringify(record) + '\n'
      // 将本次写入挂到链尾，返回整条链；链内 catch 吞掉错误，
      // 避免某次写失败让 writeChain 变成 rejected 导致后续写入被永久跳过
      this.writeChain = this.writeChain
        .then(async () => {
          await appendFile(this.filePath, line, 'utf-8')
          await this.trimIfNeeded()
        })
        .catch((err) => {
          console.error('HistoryStore.append failed:', err)
        })
      return this.writeChain
    } catch (err) {
      console.error('HistoryStore.append failed:', err)
    }
  }

  /**
   * Read all history records, newest first.
   */
  async readAll(): Promise<HistoryRecord[]> {
    try {
      if (!existsSync(this.filePath)) {
        return []
      }

      const raw = await readFile(this.filePath, 'utf-8')
      const lines = raw.split('\n').filter((l) => l.trim().length > 0)

      const records: HistoryRecord[] = []
      for (const line of lines) {
        try {
          records.push(JSON.parse(line) as HistoryRecord)
        } catch {
          // Skip malformed lines
        }
      }

      return records.reverse()
    } catch (err) {
      console.error('HistoryStore.readAll failed:', err)
      return []
    }
  }

  /**
   * Clear all history by deleting the file.
   * 与 append 共享同一条 writeChain：保证 clear 不会与在途的 append
   * 交错（否则可能 clear 删文件后 append 又把记录写回，或 trim 读到
   * 半截数据），串行执行后 clear 语义确定。
   */
  async clear(): Promise<void> {
    try {
      this.writeChain = this.writeChain
        .then(async () => {
          if (existsSync(this.filePath)) {
            await unlink(this.filePath)
          }
        })
        .catch((err) => {
          console.error('HistoryStore.clear failed:', err)
        })
      return this.writeChain
    } catch (err) {
      console.error('HistoryStore.clear failed:', err)
    }
  }

  /**
   * Trim the file to keep only the last `maxEntries` lines.
   * Called automatically after append if file exceeds maxEntries.
   */
  private async trimIfNeeded(): Promise<void> {
    try {
      if (!existsSync(this.filePath)) {
        return
      }

      const raw = await readFile(this.filePath, 'utf-8')
      const lines = raw.split('\n').filter((l) => l.trim().length > 0)

      if (lines.length <= this.maxEntries) {
        return
      }

      const trimmed = lines.slice(lines.length - this.maxEntries)
      const content = trimmed.join('\n') + '\n'
      await writeFile(this.filePath, content, 'utf-8')
    } catch (err) {
      console.error('HistoryStore.trimIfNeeded failed:', err)
    }
  }
}
