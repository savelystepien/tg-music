import { gradientCover } from '../source/mock'
import type { Track } from '../lib/types'
import { Note } from './icons'

/** 封面；没拿到真实封面时用按歌名生成的渐变占位 */
export function Cover({ track, className = '', large = false }: { track: Track; className?: string; large?: boolean }) {
  const placeholder = !track.cover
  return (
    <div className={`cover ${className}`}>
      <img src={(large && track.coverLarge) || track.cover || gradientCover(track.album || track.artists[0] || track.title)} alt="" draggable={false} loading="lazy" />
      {placeholder && <Note className="cover-note" />}
    </div>
  )
}
