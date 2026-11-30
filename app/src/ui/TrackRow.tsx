import type { CSSProperties } from 'react'
import { useLibrary } from '../lib/library'
import { usePlayer } from '../lib/player'
import type { Track } from '../lib/types'
import { artistText } from '../lib/types'
import { Cover } from './Cover'
import { DownloadButton } from './DownloadButton'
import { Close, Heart, More } from './icons'
import { openPlaylistPicker } from './Playlist'

export function TrackRow({ track, list, index, showHeart = true, onRemove }: { track: Track; list: Track[]; index: number; showHeart?: boolean; onRemove?: () => void }) {
  const active = usePlayer((s) => s.queue[s.index]?.id === track.id)
  const playing = usePlayer((s) => s.status === 'playing')
  const play = usePlayer((s) => s.play)
  const fav = useLibrary((s) => s.favorites.some((t) => t.id === track.id))
  const toggleFavorite = useLibrary((s) => s.toggleFavorite)
  return (
    <div className={`row spot rise ${active ? 'is-active' : ''}`} style={{ '--i': Math.min(index, 14) } as CSSProperties} onClick={() => play(list, index)} role="button">
      <div className="row-cover">
        <Cover track={track} />
        {active && <div className={`eq ${playing ? 'on' : ''}`}><i /><i /><i /></div>}
      </div>
      <div className="row-text">
        <div className="row-title">{track.title}</div>
        <div className="row-sub">{artistText(track)}{track.album ? ` · ${track.album}` : ''}</div>
      </div>
      <DownloadButton track={track} className="icon-btn row-btn" />
      <button className="icon-btn row-btn" aria-label="加入歌单" onClick={(e) => { e.stopPropagation(); openPlaylistPicker(track) }}><More size={18} /></button>
      {onRemove && <button className="icon-btn row-btn" aria-label="移除" onClick={(e) => { e.stopPropagation(); onRemove() }}><Close size={17} /></button>}
      {showHeart && (
        <button className={`icon-btn row-btn row-heart ${fav ? 'on' : ''}`} aria-label={fav ? '取消收藏' : '收藏'} onClick={(e) => { e.stopPropagation(); toggleFavorite(track) }}>
          <Heart size={20} filled={fav} />
        </button>
      )}
    </div>
  )
}
