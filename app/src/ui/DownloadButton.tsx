import { download, useDownloads } from '../lib/download'
import type { Track } from '../lib/types'
import { Check, Download, Share } from './icons'

const LABEL = { loading: '正在下载', ready: '保存到设备', done: '已保存，再点可重新保存', error: '下载失败，点按重试' }

/** 下载按钮：下载中是一圈进度环；iPhone 上下好后变成“保存”，再点一下交给系统存 */
export function DownloadButton({ track, className, size = 20 }: { track: Track; className: string; size?: number }) {
  const d = useDownloads((s) => s.items[track.id])
  const st = d?.state
  return (
    <button className={`${className} dl${st ? ` dl-${st}` : ''}`} aria-label={st ? LABEL[st] : '下载'} title={st ? LABEL[st] : '下载'} onClick={(e) => { e.stopPropagation(); void download(track) }}>
      {st === 'loading' ? (
        <svg className="dl-ring" width={size + 4} height={size + 4} viewBox="0 0 24 24" fill="none" strokeWidth="2.4" strokeLinecap="round">
          <circle cx="12" cy="12" r="9" stroke="currentColor" opacity="0.22" />
          <circle cx="12" cy="12" r="9" stroke="currentColor" pathLength="100" strokeDasharray={`${Math.max(4, Math.round(d!.ratio * 100))} 100`} transform="rotate(-90 12 12)" />
        </svg>
      ) : st === 'ready' ? <Share size={size} /> : st === 'done' ? <Check size={size} /> : <Download size={size} />}
    </button>
  )
}

export function Toast() {
  const text = useDownloads((s) => s.toast)
  return <div className={`toast glass${text ? ' show' : ''}`} role="status" aria-live="polite">{text}</div>
}
