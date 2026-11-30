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
import { originRect } from './ui/glass'
import { NewPlaylistSheet, PlaylistPicker } from './ui/Playlist'
import { Dock } from './ui/Dock'
import { Home, Library, Plus, Search } from './ui/icons'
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
  // 外观是从账号面板里点进来的：记下那一行的位置当展开起点，关掉后回到账号面板
  const [lookFrom, setLookFrom] = useState<DOMRect | null>(null)
  const [backToAccount, setBackToAccount] = useState(false)
  const [making, setMaking] = useState(false)
  const hasTrack = usePlayer((s) => s.index >= 0)
  const signedIn = useAuth((s) => s.step === 'in')
  useEffect(() => { void loadLibrary(); void restore() }, [])
  // 渲染时就切好音源，子页面拿到的一定是当前的
  setSource(signedIn ? telegramSource : mockSource)
  useEffect(() => { if (signedIn) { void initStreaming(); warmUp() } }, [signedIn])

  const goSearch = (q?: string) => { setQuery(q ?? ''); setTab('search') }
  const pick = (id: string) => {
    if (id === 'new') return setMaking(true)
    if (id === 'look') return setLookOpen(true)
    setTab(id as Tab)
  }

  return (
    <div className={`app ${hasTrack ? 'has-mini' : ''}`}>
      <Ambient />
      <div className="layout">
        <main>
          <div hidden={tab !== 'home'}><HomePage demo={!signedIn} onSearch={goSearch} onAccount={() => setSheet(true)} /></div>
          <div hidden={tab !== 'search'}><SearchPage initial={query} sourceKey={signedIn ? 'tg' : 'demo'} onAccount={() => setSheet(true)} /></div>
          <div hidden={tab !== 'library'}><LibraryPage onAccount={() => setSheet(true)} /></div>
        </main>
        <SidePanel />
      </div>
      <div className="float">
        <MiniPlayer />
        <Dock active={tab} onPick={pick} items={[
          { id: 'home', label: '现在就听', icon: <Home size={24} /> },
          { id: 'new', label: '新建歌单', icon: <Plus size={24} /> },
          { id: 'library', label: '资料库', icon: <Library size={24} /> },
          { id: 'search', label: '搜索', icon: <Search size={24} /> },
        ]} />
      </div>
      <NowPlaying />
      <Toast />
      {look && <AppearanceSheet from={lookFrom} onClose={() => {
        setLookOpen(false); setLookFrom(null)
        if (backToAccount) { setBackToAccount(false); setSheet(true) }
      }} />}
      {sheet && <AccountSheet onClose={() => { setSheet(false); setBackToAccount(false) }} onAppearance={() => {
        // 账号面板先收起来，再让外观从那一行原位展开，两个面板不会同时挂在页面上
        setLookFrom(originRect('look-row'))
        setBackToAccount(true)
        setSheet(false)
        setLookOpen(true)
      }} />}
      {making && <NewPlaylistSheet onClose={() => setMaking(false)} onCreate={() => setTab('library')} />}
      <PlaylistPicker />
    </div>
  )
}
