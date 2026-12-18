/**
 * AkiConvert
 * Copyright (c) 2026 Akiro
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * 路径工具函数。
 */

/**
 * 从路径中提取文件名（同时兼容正斜杠与反斜杠）。
 * 空串输入返回空串。
 * @example basenameFromPath('C:\\Users\\x\\song.flac') → 'song.flac'
 */
export function basenameFromPath(p: string): string {
  return p.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || ''
}
