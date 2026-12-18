/**
 * AkiConvert
 * Copyright (c) 2026 Akiro
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAppStore } from '../store/useAppStore'
import { FileEntry } from '../store/useAppStore'
import { formatTime, formatVolume, toFileUrl } from '../utils/player'

function PlayerBar(): JSX.Element {
  const { t } = useTranslation()
  const currentPreviewId = useAppStore((s) => s.currentPreviewId)
  const setCurrentPreview = useAppStore((s) => s.setCurrentPreview)
  const files = useAppStore((s) => s.files)
  const volume = useAppStore((s) => s.volume)
  const setVolume = useAppStore((s) => s.setVolume)

  const audioRef = useRef<HTMLAudioElement | null>(null)
  const playGenRef = useRef(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)

  const currentFile = files.find((f) => f.id === currentPreviewId)

  const getPlaylist = useCallback((): FileEntry[] => {
    return files.filter((f) => f.status === 'success' && f.outputPath)
  }, [files])

  const playNext = useCallback((): void => {
    const playlist = getPlaylist()
    if (playlist.length === 0 || !currentPreviewId) return
    const currentIndex = playlist.findIndex((f) => f.id === currentPreviewId)
    const nextIndex = (currentIndex + 1) % playlist.length
    setCurrentPreview(playlist[nextIndex].id)
  }, [getPlaylist, currentPreviewId, setCurrentPreview])

  const playPrev = useCallback((): void => {
    const playlist = getPlaylist()
    if (playlist.length === 0 || !currentPreviewId) return
    const currentIndex = playlist.findIndex((f) => f.id === currentPreviewId)
    const prevIndex = (currentIndex - 1 + playlist.length) % playlist.length
    setCurrentPreview(playlist[prevIndex].id)
  }, [getPlaylist, currentPreviewId, setCurrentPreview])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause()
        audioRef.current = null
      }
    }
  }, [])

  // Load audio when file changes
  useEffect(() => {
    if (!currentFile?.outputPath) {
      if (audioRef.current) {
        audioRef.current.pause()
        audioRef.current = null
      }
      setIsPlaying(false)
      setCurrentTime(0)
      setDuration(0)
      return
    }

    // 使用 file:// 协议时必须对路径做 URL 编码（空格/中文/特殊字符），
    // 否则 Chromium 可能无法解析含特殊字符的本地路径。
    const audio = new Audio(toFileUrl(currentFile.outputPath))
    playGenRef.current += 1
    const gen = playGenRef.current
    audio.volume = volume
    audioRef.current = audio

    audio.addEventListener('loadedmetadata', () => {
      if (gen === playGenRef.current) {
        setDuration(audio.duration)
      }
    })

    audio.addEventListener('timeupdate', () => {
      if (gen === playGenRef.current) {
        setCurrentTime(audio.currentTime)
      }
    })

    audio.addEventListener('ended', () => {
      if (gen === playGenRef.current) {
        playNext()
      }
    })

    audio.play().then(() => {
      if (gen === playGenRef.current) {
        setIsPlaying(true)
      }
    }).catch(() => {
      if (gen === playGenRef.current) {
        setIsPlaying(false)
      }
    })

    return () => {
      audio.pause()
      if (audioRef.current === audio) {
        audioRef.current = null
      }
    }
  }, [currentPreviewId, currentFile?.outputPath])

  // Sync volume changes to audio element
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume
    }
  }, [volume])

  const togglePlay = useCallback(() => {
    if (!audioRef.current) return
    if (audioRef.current.paused) {
      audioRef.current.play().then(() => setIsPlaying(true)).catch(() => {})
    } else {
      audioRef.current.pause()
      setIsPlaying(false)
    }
  }, [])

  const handleSeek = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!audioRef.current || !duration) return
    const rect = e.currentTarget.getBoundingClientRect()
    const percent = (e.clientX - rect.left) / rect.width
    const newTime = percent * duration
    audioRef.current.currentTime = newTime
    setCurrentTime(newTime)
  }, [duration])

  const handleClose = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current = null
    }
    setCurrentPreview(null)
    setIsPlaying(false)
    setCurrentTime(0)
    setDuration(0)
  }, [setCurrentPreview])

  const handleVolumeChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const newVolume = parseFloat(e.target.value)
      setVolume(newVolume)
    },
    [setVolume]
  )

  const toggleMute = useCallback(() => {
    setVolume(volume === 0 ? 0.7 : 0)
  }, [volume, setVolume])

  // Keyboard shortcut: Space to toggle play
  useEffect(() => {
    const handler = (e: KeyboardEvent): void => {
      // 仅在未聚焦输入/文本域时响应，避免与文本框空格输入冲突
      const target = e.target as HTMLElement | null
      const isTyping =
        target !== null &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      if (e.code === 'Space' && currentPreviewId && !isTyping) {
        e.preventDefault()
        togglePlay()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [currentPreviewId, togglePlay])

  if (!currentFile) return <div />

  const coverSrc = currentFile.coverImageBase64
    ? `data:image/jpeg;base64,${currentFile.coverImageBase64}`
    : undefined

  return (
    <div
      className="material-frosted"
      style={{
        padding: 'var(--space-3) var(--space-6)',
        flexShrink: 0
      }}
    >
      <div
        className="flex items-center"
        style={{ width: '100%', maxWidth: '960px', margin: '0 auto', gap: 'var(--space-2)' }}
      >
        {/* Cover */}
        {coverSrc ? (
          <img
            src={coverSrc}
            alt={currentFile.songName || ''}
            style={{
              width: '48px',
              height: '48px',
              borderRadius: 'var(--radius-sm)',
              objectFit: 'cover',
              backgroundColor: 'var(--surface-2)',
              flexShrink: 0
            }}
          />
        ) : (
          <div
            style={{
              width: '48px',
              height: '48px',
              borderRadius: 'var(--radius-sm)',
              backgroundColor: 'var(--surface-2)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--text-tertiary)',
              flexShrink: 0
            }}
            aria-hidden
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 18V5l12-2v13" />
              <circle cx="6" cy="18" r="3" />
              <circle cx="18" cy="16" r="3" />
            </svg>
          </div>
        )}

        {/* Info + Progress */}
        <div className="flex-1" style={{ minWidth: 0 }}>
          <div
            style={{
              fontSize: '14px',
              fontWeight: 500,
              color: 'var(--text-primary)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis'
            }}
          >
            {currentFile.songName || currentFile.fileName || t('player.noAudio')}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
            {currentFile.artist || t('player.placeholder')}
          </div>

          {/* Progress bar row with inline time display */}
          <div
            className="flex items-center"
            style={{ gap: 'var(--space-2)', marginTop: 'var(--space-2)' }}
          >
            <span style={{ fontSize: '12px', color: 'var(--text-secondary)', minWidth: '35px', textAlign: 'right', fontFamily: 'var(--font-mono)' }}>
              {formatTime(currentTime)}
            </span>
            <div
              onClick={handleSeek}
              style={{
                flex: 1,
                height: '6px',
                backgroundColor: 'color-mix(in srgb, var(--text-primary) 8%, transparent)',
                borderRadius: 'var(--radius-full)',
                cursor: 'pointer',
                position: 'relative',
                overflow: 'hidden'
              }}
            >
              <div
                style={{
                  width: `${duration > 0 ? (currentTime / duration) * 100 : 0}%`,
                  height: '100%',
                  background: 'linear-gradient(90deg, var(--grad-a), var(--grad-b))',
                  borderRadius: 'var(--radius-full)',
                  transition: 'width var(--duration-spring) var(--ease-spring)'
                }}
              />
            </div>
            <span style={{ fontSize: '12px', color: 'var(--text-secondary)', minWidth: '35px', fontFamily: 'var(--font-mono)' }}>
              {formatTime(duration)}
            </span>
          </div>
        </div>

        {/* Previous track */}
        <button
          onClick={playPrev}
          style={{
            width: '32px',
            height: '32px',
            border: 'none',
            borderRadius: 'var(--radius-full)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: 'transparent',
            color: 'var(--text-secondary)',
            flexShrink: 0,
            transition: 'background-color var(--duration-hover) var(--ease-default), color var(--duration-hover) var(--ease-default)'
          }}
          onMouseEnter={(e: React.MouseEvent<HTMLButtonElement>) => {
            e.currentTarget.style.backgroundColor = 'color-mix(in srgb, var(--text-primary) 6%, transparent)'
            e.currentTarget.style.color = 'var(--text-primary)'
          }}
          onMouseLeave={(e: React.MouseEvent<HTMLButtonElement>) => {
            e.currentTarget.style.backgroundColor = 'transparent'
            e.currentTarget.style.color = 'var(--text-secondary)'
          }}
          title={t('player.previous')}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
            <polygon points="19 20 9 12 19 4 19 20" />
            <line x1="5" y1="4" x2="5" y2="20" stroke="currentColor" strokeWidth="2" />
          </svg>
        </button>

        {/* Play/Pause button — 播放中随曲目呼吸（§13.5，无 BPM 数据时按 1s 默认） */}
        <button
          onClick={togglePlay}
          className={isPlaying ? 'pulse' : undefined}
          style={{
            width: '40px',
            height: '40px',
            border: 'none',
            borderRadius: 'var(--radius-full)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: 'var(--accent)',
            color: 'var(--bg-base)',
            flexShrink: 0,
            boxShadow: 'var(--shadow-accent)',
            transition: 'background-color var(--duration-hover) var(--ease-default), color var(--duration-hover) var(--ease-default)'
          }}
          onMouseEnter={(e: React.MouseEvent<HTMLButtonElement>) => {
            e.currentTarget.style.backgroundColor = 'var(--accent-hover)'
          }}
          onMouseLeave={(e: React.MouseEvent<HTMLButtonElement>) => {
            e.currentTarget.style.backgroundColor = 'var(--accent)'
          }}
          title={isPlaying ? t('player.pause') : t('player.play')}
        >
          {isPlaying ? (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
              <rect x="6" y="4" width="4" height="16" />
              <rect x="14" y="4" width="4" height="16" />
            </svg>
          ) : (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
              <polygon points="5 3 19 12 5 21 5 3" />
            </svg>
          )}
        </button>

        {/* Next track */}
        <button
          onClick={playNext}
          style={{
            width: '32px',
            height: '32px',
            border: 'none',
            borderRadius: 'var(--radius-full)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: 'transparent',
            color: 'var(--text-secondary)',
            flexShrink: 0,
            transition: 'background-color var(--duration-hover) var(--ease-default), color var(--duration-hover) var(--ease-default)'
          }}
          onMouseEnter={(e: React.MouseEvent<HTMLButtonElement>) => {
            e.currentTarget.style.backgroundColor = 'color-mix(in srgb, var(--text-primary) 6%, transparent)'
            e.currentTarget.style.color = 'var(--text-primary)'
          }}
          onMouseLeave={(e: React.MouseEvent<HTMLButtonElement>) => {
            e.currentTarget.style.backgroundColor = 'transparent'
            e.currentTarget.style.color = 'var(--text-secondary)'
          }}
          title={t('player.next')}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
            <polygon points="5 4 15 12 5 20 5 4" />
            <line x1="19" y1="4" x2="19" y2="20" stroke="currentColor" strokeWidth="2" />
          </svg>
        </button>

        {/* Volume control */}
        <div
          className="flex items-center"
          style={{ gap: 'var(--space-2)', flexShrink: 0 }}
        >
          <button
            onClick={toggleMute}
            style={{
              width: '28px',
              height: '28px',
              border: 'none',
              borderRadius: 'var(--radius-full)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: 'transparent',
              color: 'var(--text-secondary)',
              flexShrink: 0,
              transition: 'background-color var(--duration-hover) var(--ease-default), color var(--duration-hover) var(--ease-default)'
            }}
            onMouseEnter={(e: React.MouseEvent<HTMLButtonElement>) => {
              e.currentTarget.style.backgroundColor = 'color-mix(in srgb, var(--text-primary) 6%, transparent)'
              e.currentTarget.style.color = 'var(--text-primary)'
            }}
            onMouseLeave={(e: React.MouseEvent<HTMLButtonElement>) => {
              e.currentTarget.style.backgroundColor = 'transparent'
              e.currentTarget.style.color = 'var(--text-secondary)'
            }}
            title={t('player.volume')}
          >
            {volume === 0 ? (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <line x1="23" y1="9" x2="17" y2="15" />
                <line x1="17" y1="9" x2="23" y2="15" />
              </svg>
            ) : volume < 0.5 ? (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
              </svg>
            ) : (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07" />
              </svg>
            )}
          </button>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={volume}
            onChange={handleVolumeChange}
            style={{
              width: '80px',
              height: '4px',
              cursor: 'pointer',
              accentColor: 'var(--accent)'
            }}
            title={t('player.volume')}
          />
          <span style={{ fontSize: '12px', color: 'var(--text-secondary)', minWidth: '32px', textAlign: 'right', fontFamily: 'var(--font-mono)' }}>
            {formatVolume(volume)}
          </span>
        </div>

        {/* Close button */}
        <button
          onClick={handleClose}
          style={{
            width: '32px',
            height: '32px',
            border: 'none',
            borderRadius: 'var(--radius-full)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: 'transparent',
            color: 'var(--text-tertiary)',
            flexShrink: 0,
            transition: 'background-color var(--duration-hover) var(--ease-default), color var(--duration-hover) var(--ease-default)'
          }}
          onMouseEnter={(e: React.MouseEvent<HTMLButtonElement>) => {
            e.currentTarget.style.backgroundColor = 'color-mix(in srgb, var(--error) 10%, transparent)'
            e.currentTarget.style.color = 'var(--error)'
          }}
          onMouseLeave={(e: React.MouseEvent<HTMLButtonElement>) => {
            e.currentTarget.style.backgroundColor = 'transparent'
            e.currentTarget.style.color = 'var(--text-tertiary)'
          }}
          title={t('player.close')}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>
    </div>
  )
}

export default PlayerBar
