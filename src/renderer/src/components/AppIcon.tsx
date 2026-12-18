/**
 * AkiConvert
 * Copyright (c) 2026 Akiro
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * Application icon component. Uses single transparent icon.
 */

import iconSrc from '../assets/icon.png'

interface AppIconProps {
  size?: number
}

function AppIcon({ size = 22 }: AppIconProps): JSX.Element {
  return (
    <img
      src={iconSrc}
      alt=""
      width={size}
      height={size}
      style={{
        borderRadius: 'var(--radius-sm)',
        flexShrink: 0,
        display: 'block'
      }}
    />
  )
}

export default AppIcon
