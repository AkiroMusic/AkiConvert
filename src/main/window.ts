/**
 * AkiConvert
 * Copyright (c) 2026 Akiro
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { BrowserWindow, shell } from 'electron'
import { join } from 'path'
import { is } from '@electron-toolkit/utils'
import { isSafeExternalUrl } from './ipc/url-safety'

export function createWindow(): BrowserWindow {
  const mainWindow = new BrowserWindow({
    width: 1120,
    height: 800,
    minWidth: 1000,
    minHeight: 700,
    backgroundColor: '#0C1220',
    show: false,
    frame: false,
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'hidden',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      // 安全加固：preload 仅使用 contextBridge/ipcRenderer/webUtils，
      // 全部属于 sandbox 白名单 API，开启 sandbox 不破坏现有功能，
      // 同时限制渲染进程逃逸面（Electron 安全最佳实践）。
      sandbox: true
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    // 新窗口一律 deny，仅对白名单协议的外部链接调用系统浏览器打开
    if (isSafeExternalUrl(details.url)) {
      shell.openExternal(details.url)
    }
    return { action: 'deny' }
  })

  mainWindow.webContents.on('will-navigate', (event, url) => {
    // setWindowOpenHandler 的另一半防护：不带 target=_blank 的外部链接
    // （如页脚 mailto:）不触发新窗口事件，而是尝试在主框架内导航 ——
    // mailto: 这类 unknown scheme 会被 Electron 直接拒绝，链接因此失效。
    // 这里统一 preventDefault 阻止主框架实际导航，白名单协议（http/https/
    // mailto，见 url-safety.ts）转交系统处理，其余一律不放行。应用自身是
    // SPA 无内部导航流程；reload/loadURL 等程序化导航不会触发本事件。
    event.preventDefault()
    if (isSafeExternalUrl(url)) {
      shell.openExternal(url)
    }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return mainWindow
}
