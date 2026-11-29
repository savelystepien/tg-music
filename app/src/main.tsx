import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'
import App from './App.tsx'
import { initSpotlight } from './ui/glass'

initSpotlight()

// iPhone 主屏幕模式下，系统报给网页的高度有时比屏幕短一截（底部露出一条黑边）。这时按真实屏幕高度铺满。
const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
if (standalone && /iP(hone|od)/.test(navigator.userAgent)) {
  const fit = () => {
    const full = matchMedia('(orientation: portrait)').matches ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height)
    const gap = full - innerHeight
    document.documentElement.style.setProperty('--app-h', gap > 0 && gap < 140 ? `${full}px` : '')
  }
  fit()
  addEventListener('resize', fit)
  addEventListener('orientationchange', () => setTimeout(fit, 300))
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
