import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useLibrary } from '../lib/library'
import { usePlayer } from '../lib/player'
import type { Track } from '../lib/types'
import { artistText } from '../lib/types'
import { getSource } from '../source'
import { gradientCover } from '../source/mock'
import { dropCached } from '../tg/stream'
import { demoTracks } from '../source/mock'
import { Cover } from './Cover'
import { GlassTabs } from './glass'
import { Chevron, Close, Play, Plus, Search as SearchIcon, Shuffle, User } from './icons'
import { useAuth } from '../tg/client'
import type { Playlist } from '../lib/library'

/** 右上角的账号头像：登录后是名字的第一个字，没登录是人像加一个小红点 */
function AccountButton({ onClick }: { onClick: () => void }) {
  const me = useAuth((s) => s.me)
  const signedIn = useAuth((s) => s.step === 'in')
  return (
    <button className={`head-me${me ? ' in' : ''}`} data-origin="account" aria-label={me ? `账号：${me.name}` : '登录'} onClick={onClick}>
      <span>{me ? me.name.slice(0, 1) : <User size={22} />}</span>
      {!signedIn && <i className="dock-badge" />}
    </button>
  )
}

/** 点第一下变成确认，三秒内再点才执行，免得手滑清空 */
function ConfirmLink({ label, onConfirm }: { label: string; onConfirm: () => void }) {
  const [armed, setArmed] = useState(false)
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 3000); return () => clearTimeout(t) }, [armed])
  return <button className={`link${armed ? ' armed' : ''}`} onClick={() => { if (armed) { setArmed(false); onConfirm() } else setArmed(true) }}>{armed ? '确认清空？' : label}</button>
}
import { TrackRow } from './TrackRow'
import { NewPlaylistSheet } from './Playlist'

function Shelf({ title, tracks, onRemove, onClear }: { title: string; tracks: Track[]; onRemove?: (t: Track) => void; onClear?: () => void }) {
  const play = usePlayer((s) => s.play)
  const [editing, setEditing] = useState(false)
  if (!tracks.length) return null
  return (
    <section className={`shelf${editing ? ' editing' : ''}`}>
      <div className="shelf-head">
        <h2>{title}</h2>
        {onRemove && (
          <div className="shelf-tools">
            {editing && onClear && <ConfirmLink label="全部清空" onConfirm={() => { onClear(); setEditing(false) }} />}
            <button className="link" onClick={() => setEditing(!editing)}>{editing ? '完成' : '管理'}</button>
          </div>
        )}
      </div>
      <div className="cards">
        {tracks.map((t, i) => (
          <div key={t.id} className="card-wrap rise" style={{ '--i': Math.min(i, 12) } as CSSProperties}>
            <button className="card glass spot tilt" onClick={() => (editing ? onRemove?.(t) : play(tracks, i))} aria-label={editing ? `移除 ${t.title}` : undefined}>
              <div className="card-art"><Cover track={t} /><span className="card-play"><Play size={20} /></span></div>
              <div className="card-title">{t.title}</div>
              <div className="card-sub">{artistText(t)}</div>
            </button>
            {editing && <span className="card-x" aria-hidden><Close size={13} /></span>}
          </div>
        ))}
      </div>
    </section>
  )
}

const hello = () => { const h = new Date().getHours(); return h < 5 ? '夜深了' : h < 11 ? '早上好' : h < 14 ? '中午好' : h < 18 ? '下午好' : '晚上好' }

/** 最近搜索的胶囊：点文字去搜，右边的 × 只删这一条 */
function SearchChips({ items, limit, onPick }: { items: string[]; limit?: number; onPick: (q: string) => void }) {
  const remove = useLibrary((s) => s.removeSearch)
  return (
    <div className="chips">
      {items.slice(0, limit ?? items.length).map((q) => (
        <div key={q} className="chip search-chip glass spot">
          <button className="q" onClick={() => onPick(q)}>{q}</button>
          <button className="x" aria-label={`删除“${q}”`} title="删除这条搜索" onClick={() => remove(q)}><Close size={11} /></button>
        </div>
      ))}
    </div>
  )
}

export function HomePage({ demo, onSearch, onAccount }: { demo: boolean; onSearch: (q?: string) => void; onAccount: () => void }) {
  const recents = useLibrary((s) => s.recents)
  const favorites = useLibrary((s) => s.favorites)
  const searches = useLibrary((s) => s.searches)
  const empty = !recents.length && !favorites.length
  return (
    <div className="page">
      <header className="page-head"><div><div className="eyebrow">{hello()}</div><h1>现在就听</h1></div><AccountButton onClick={onAccount} /></header>
      {(empty || demo) && (
        <div className="hero glass spot">
          <div className="hero-title">{demo ? '欢迎来到音乐小屋' : '想听什么？'}</div>
          <div className="hero-sub">{demo ? '现在是演示模式，曲目由浏览器合成。点右上角的头像登录 Telegram，就能搜索十二个平台的歌。' : '搜索歌名或歌手，点一下就播放。'}</div>
          <button className="pill primary spot" onClick={() => onSearch()}><SearchIcon size={18} />去搜索</button>
        </div>
      )}
      <Shelf title="最近播放" tracks={recents.slice(0, 12)} onRemove={(t) => useLibrary.getState().removeRecent(t.id)} onClear={() => useLibrary.getState().clearRecents()} />
      <Shelf title="我的收藏" tracks={favorites.slice(0, 12)} />
      {!!searches.length && (
        <section className="shelf">
          <h2>最近搜索</h2>
          <SearchChips items={searches} limit={8} onPick={(q) => onSearch(q)} />
        </section>
      )}
      {demo && <Shelf title="演示曲目" tracks={demoTracks} />}
    </div>
  )
}

function Skeletons({ count, leaving }: { count: number; leaving?: boolean }) {
  return (
    <div className={`skeletons ${leaving ? 'leaving' : ''}`} aria-hidden>
      {Array.from({ length: count }, (_, i) => <div key={i} className="skeleton"><i className="sk sk-art" /><b className="sk sk-a" /><b className="sk sk-b" /></div>)}
    </div>
  )
}

export function SearchPage({ initial, sourceKey, onAccount }: { initial: string; sourceKey: string; onAccount: () => void }) {
  const platforms = getSource().platforms
  const [text, setText] = useState(initial)
  const [query, setQuery] = useState(initial)
  const [platform, setPlatform] = useState(platforms[0].id)
  const [tracks, setTracks] = useState<Track[]>([])
  const [busy, setBusy] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [error, setError] = useState('')
  const searches = useLibrary((s) => s.searches)
  const pushSearch = useLibrary((s) => s.pushSearch)
  const clearSearches = useLibrary((s) => s.clearSearches)
  const seq = useRef(0)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => { setText(initial); setQuery(initial) }, [initial])
  useEffect(() => { setPlatform(getSource().platforms[0].id) }, [sourceKey])

  useEffect(() => {
    if (!query.trim()) { seq.current++; setTracks([]); setError(''); setBusy(false); return }
    const my = ++seq.current
    setBusy(true); setError(''); setTracks([])
    const pid = getSource().platforms.some((p) => p.id === platform) ? platform : getSource().platforms[0].id
    getSource().search(query, 1, pid).then((r) => {
      if (my !== seq.current) return
      setTracks(r.tracks); setBusy(false)
      // 骨架屏和结果交叠一小会儿：骨架淡出，结果错开浮现，页面不跳
      setLeaving(true); setTimeout(() => my === seq.current && setLeaving(false), 320)
      if (r.tracks.length) pushSearch(query)
    }).catch((e) => { if (my === seq.current) { setBusy(false); setError(e?.message || '搜索失败') } })
  }, [query, platform, sourceKey, pushSearch])

  const name = platforms.find((p) => p.id === platform)?.name ?? ''
  return (
    <div className="page">
      <header className="page-head"><h1>搜索</h1><AccountButton onClick={onAccount} /></header>
      <form className="search-box glass" onSubmit={(e) => { e.preventDefault(); setQuery(text); input.current?.blur() }}>
        <SearchIcon size={18} />
        <input ref={input} value={text} onChange={(e) => setText(e.target.value)} placeholder="歌名、歌手" enterKeyHint="search" autoCapitalize="off" autoCorrect="off" />
        {text && <button type="button" className="clear" aria-label="清空" onClick={() => { setText(''); setQuery(''); input.current?.focus() }}><Close size={12} /></button>}
      </form>
      {platforms.length > 1 && <GlassTabs className="platforms glass" label="音乐平台" items={platforms.map((p) => ({ id: p.id, label: p.name }))} value={platform} onChange={setPlatform} />}
      {!query && !!searches.length && (
        <section className="shelf">
          <div className="shelf-head"><h2>最近搜索</h2><button className="link" onClick={clearSearches}>清除</button></div>
          <SearchChips items={searches} onPick={(q) => { setText(q); setQuery(q) }} />
        </section>
      )}
      {!query && !searches.length && <div className="empty">输入歌名或歌手开始搜索</div>}
      {error && <div className="empty error">{error}</div>}
      <div className="results">
        {(busy || leaving) && <Skeletons count={8} leaving={!busy} />}
        {!busy && <div className="list">{tracks.map((t, i) => <TrackRow key={t.id} track={t} list={tracks} index={i} />)}</div>}
      </div>
      {!busy && query && !error && !tracks.length && <div className="empty">在{name}没有找到“{query}”，换个平台试试</div>}
    </div>
  )
}

export function LibraryPage({ onAccount }: { onAccount: () => void }) {
  const favorites = useLibrary((s) => s.favorites)
  const recents = useLibrary((s) => s.recents)
  const downloads = useLibrary((s) => s.downloads)
  const playlists = useLibrary((s) => s.playlists)
  const [tab, setTab] = useState<'fav' | 'dl' | 'list' | 'recent'>('fav')
  const [open, setOpen] = useState<string | null>(null)
  const [making, setMaking] = useState(false)
  const play = usePlayer((s) => s.play)
  const setShuffle = usePlayer((s) => s.setShuffle)
  const list = tab === 'fav' ? favorites : tab === 'dl' ? downloads : recents
  const remove = (t: Track) => {
    if (tab === 'recent') return useLibrary.getState().removeRecent(t.id)
    useLibrary.getState().removeDownload(t.id)
    void dropCached(t.id)
  }
  const current = playlists.find((p) => p.id === open)
  if (current) return <PlaylistView key={current.id} list={current} onBack={() => setOpen(null)} />
  return (
    <div className="page">
      <header className="page-head"><h1>资料库</h1><AccountButton onClick={onAccount} /></header>
      <div className="lib-bar">
        <GlassTabs className="glass" label="资料库分类" items={[{ id: 'fav', label: `收藏${favorites.length ? ` ${favorites.length}` : ''}` }, { id: 'dl', label: `已下载${downloads.length ? ` ${downloads.length}` : ''}` }, { id: 'list', label: `歌单${playlists.length ? ` ${playlists.length}` : ''}` }, { id: 'recent', label: '最近播放' }]} value={tab} onChange={setTab} />
        {!!list.length && tab !== 'list' && (
          <div className="actions">
            <button className="pill glass spot" onClick={() => { setShuffle(false); play(list, 0) }}><Play size={16} />播放</button>
            <button className="pill glass spot" onClick={() => { setShuffle(true); play(list, Math.floor(Math.random() * list.length)) }}><Shuffle size={16} />随机</button>
            {tab === 'recent' && <ConfirmLink label="清空" onConfirm={() => useLibrary.getState().clearRecents()} />}
          </div>
        )}
      </div>
      {tab === 'list' ? (
        <>
          <div className="mixes">
            <button className="mix new glass spot" onClick={() => setMaking(true)}><span className="mix-in"><span className="mix-art"><Plus size={26} /></span><b>新建歌单</b><small>挑喜欢的歌放进来</small></span></button>
            {playlists.map((p) => (
              <button key={p.id} className="mix glass spot tilt" onClick={() => setOpen(p.id)}>
                <span className="mix-in">
                  <span className="mix-art" style={{ backgroundImage: `url("${gradientCover(p.name)}")` }} />
                  <b>{p.name}</b><small>{p.tracks.length} 首</small>
                </span>
              </button>
            ))}
          </div>
          {!playlists.length && <div className="empty">还没有歌单。点上面的“新建歌单”，或者用底栏的加号。</div>}
        </>
      ) : (
        <>
          <div className="list" key={tab}>{list.map((t, i) => <TrackRow key={t.id} track={t} list={list} index={i} showHeart={tab === 'fav'} onRemove={tab === 'fav' ? undefined : () => remove(t)} />)}</div>
          {!list.length && <div className="empty">{tab === 'fav' ? '点歌曲右侧的心形，把喜欢的歌收进这里' : tab === 'dl' ? '点歌曲右侧的下载按钮，下好的歌会出现在这里' : '还没有播放记录'}</div>}
        </>
      )}
      <p className="hint foot">{tab === 'dl' && list.length ? '这些歌已存在本机，再听不用重新下载。导出的文件在你保存时选的位置：iPhone 在“文件”App，电脑和安卓在“下载”文件夹。点下载按钮可以再导出一次。' : '资料库只保存在这台设备上。'}</p>
      {making && <NewPlaylistSheet onClose={() => setMaking(false)} onCreate={(id) => setOpen(id)} />}
    </div>
  )
}

/** 一个歌单的详情：播放、随机、改名、删歌单，每首歌可以移除 */
function PlaylistView({ list, onBack }: { list: Playlist; onBack: () => void }) {
  const play = usePlayer((s) => s.play)
  const setShuffle = usePlayer((s) => s.setShuffle)
  const [renaming, setRenaming] = useState(false)
  const [name, setName] = useState(list.name)
  const [confirm, setConfirm] = useState(false)
  const tracks = list.tracks
  const save = () => { useLibrary.getState().renamePlaylist(list.id, name); setRenaming(false) }
  return (
    <div className="page playlist-page">
      <header className="page-head">
        <button className="round" aria-label="返回" onClick={onBack}><Chevron size={18} style={{ transform: 'rotate(180deg)' }} /></button>
        {renaming ? (
          <form className="rename" onSubmit={(e) => { e.preventDefault(); save() }}>
            <input autoFocus value={name} maxLength={40} onChange={(e) => setName(e.target.value)} onBlur={save} aria-label="歌单名称" />
          </form>
        ) : (
          <h1 className="pl-title" onClick={() => { setName(list.name); setRenaming(true) }}>{list.name}</h1>
        )}
      </header>
      <div className="lib-bar">
        <span className="hint">{tracks.length} 首</span>
        <div className="actions">
          {!!tracks.length && <>
            <button className="pill glass spot" onClick={() => { setShuffle(false); play(tracks, 0) }}><Play size={16} />播放</button>
            <button className="pill glass spot" onClick={() => { setShuffle(true); play(tracks, Math.floor(Math.random() * tracks.length)) }}><Shuffle size={16} />随机</button>
          </>}
          <button className={`link${confirm ? ' armed' : ''}`} onClick={() => { if (confirm) { useLibrary.getState().deletePlaylist(list.id); onBack() } else { setConfirm(true); setTimeout(() => setConfirm(false), 3000) } }}>{confirm ? '确认删除？' : '删除'}</button>
        </div>
      </div>
      <div className="list">{tracks.map((t, i) => <TrackRow key={t.id} track={t} list={tracks} index={i} onRemove={() => useLibrary.getState().removeFromPlaylist(list.id, t.id)} />)}</div>
      {!tracks.length && <div className="empty">歌单是空的。在搜索或资料库里，点歌曲右侧的“…”就能把它加进来。</div>}
      <p className="hint foot">点标题可以改名字。</p>
    </div>
  )
}
