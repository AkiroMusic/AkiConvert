/**
 * AkiConvert
 * Copyright (c) 2026 Akiro
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * Notification IPC handler.
 */

import { ipcMain, Notification } from 'electron'

export function registerNotificationHandlers(): void {
  ipcMain.handle('notification:show', async (_event, payload: { title: string; body: string }): Promise<void> => {
    const notification = new Notification({
      title: payload.title,
      body: payload.body
    })
    notification.show()
  })
}
