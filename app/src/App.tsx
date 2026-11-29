import { useEffect, useState } from 'react'
import { loadLibrary } from './lib/library'
import { Toast } from './ui/DownloadButton'
import { usePlayer } from './lib/player'
import { setSource } from './source'
import { gradientCover, mockSource } from './source/mock'
import { restore, useAuth } from './tg/client'
import { telegramSource, warmUp } from './tg/source'
import { initStreaming } from './tg/stream'
import { useLook } from './lib/theme'
import { AccountSheet } from './ui/Account'
import { AppearanceSheet, Backdrop } from './ui/Appearance'
import { Dock } from './ui/Dock'
import { Home, Library, Search, User } from './ui/icons'
import { MiniPlayer } from './ui/MiniPlayer'
import { NowPlaying, SidePanel } from './ui/NowPlaying'
import { HomePage, LibraryPage, SearchPage } from './ui/pages'

type Tab = 'home' | 'search' | 'library'

/** 整页的背景：样式和配色由用户在“外观”里选，播放时可以叠上当前封面的颜色 */
function Ambient() {
  const track = usePlayer((s) => s.queue[s.index])
  const kind = useLook((s) => s.backdrop)
  const tint = useLook((s) => s.coverTint)
  const src = tint && track ? track.cover || gradientCover(track.album || track.artists[0] || track.title) : null
  return <Backdrop kind={kind}>{src && <div key={src} className="ambient-cover" style={{ backgroundImage: `url("${src}")` }} />}</Backdrop>
}

export default function App() {
  const [tab, setTab] = useState<Tab>('home')
  const [query, setQuery] = useState('')
  const [sheet, setSheet] = useState(false)
  const [look, setLookOpen] = useState(false)
  const hasTrack = usePlayer((s) => s.index >= 0)
  const me = useAuth((s) => s.me)
  const signedIn = useAuth((s) => s.step === 'in')
  useEffect(() => { void loadLibrary(); void restore() }, [])
  // 渲染时就切好音源，子页面拿到的一定是当前的
  setSource(signedIn ? telegramSource : mockSource)
  useEffect(() => { if (signedIn) { void initStreaming(); warmUp() } }, [signedIn])

  const goSearch = (q?: string) => { setQuery(q ?? ''); setTab('search') }
  const pick = (id: string) => (id === 'account' ? setSheet(true) : setTab(id as Tab))

  return (
    <div className={`app ${hasTrack ? 'has-mini' : ''}`}>
      <Ambient />
      <div className="layout">
        <main>
          <div hidden={tab !== 'home'}><HomePage demo={!signedIn} onSearch={goSearch} onLook={() => setLookOpen(true)} /></div>
          <div hidden={tab !== 'search'}><SearchPage initial={query} sourceKey={signedIn ? 'tg' : 'demo'} /></div>
          <div hidden={tab !== 'library'}><LibraryPage /></div>
        </main>
        <SidePanel />
      </div>
      <div className="float">
        <MiniPlayer />
        <Dock active={tab} onPick={pick} items={[
          { id: 'home', label: '现在就听', icon: <Home size={24} /> },
          { id: 'search', label: '搜索', icon: <Search size={24} /> },
          { id: 'library', label: '资料库', icon: <Library size={24} /> },
          { id: 'account', label: me ? `账号：${me.name}` : '登录', icon: me ? <span className="dock-me">{me.name.slice(0, 1)}</span> : <User size={24} />, badge: !signedIn },
        ]} />
      </div>
      <NowPlaying />
      <Toast />
      {look && <AppearanceSheet onClose={() => setLookOpen(false)} />}
      {sheet && <AccountSheet onClose={() => setSheet(false)} />}
    </div>
  )
}
