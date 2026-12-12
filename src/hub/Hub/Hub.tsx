import { type CSSProperties, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigation } from 'react-router'
import { BubbleDrops } from '@/shared/BubbleDrops/BubbleDrops'
import { ProjectLinks } from '@/shared/ProjectLinks/ProjectLinks'
import { randomHubBackground } from '@/hub/hubBackgrounds'
import { startLaunch } from '@/hub/hubLaunch'
import { IslandStudioIcon } from '@/hub/IslandStudioIcon/IslandStudioIcon'
import './Hub.css'

// Measured on game videos: radii in video pixels on rays every 5° around (385, 195), clockwise from the right. The
// bubble breathes on a 4 s loop as a wave: the top moves first, the bottom half a loop later. Left and right mirror
// each other. Radius = RADIUS + SWING × breath(t − DELAY).
const RADIUS = [
  372.4, 355.3, 353.5, 364.5, 368.1, 359.1, 338.8, 313.1, 288.4, 264.8, 249.2, 234.8, 223.1, 213.9, 206.7, 201.4, 197.6,
  195.4, 194.7, 195.4, 197.6, 201.4, 206.7, 213.9, 223.1, 234.8, 249.2, 264.8, 288.4, 313.1, 338.8, 359.1, 368.1, 364.5,
  353.5, 355.3, 372.4, 385.3, 391.5, 390.7, 380.8, 361.9, 336.1, 309, 284.4, 264, 247.1, 233.4, 222.3, 213.4, 206.6,
  201.4, 197.9, 195.8, 195.1, 195.8, 197.9, 201.4, 206.6, 213.4, 222.3, 233.4, 247.1, 264, 284.4, 309, 336.1, 361.9,
  380.8, 390.7, 391.5, 385.3,
]
const SWING = [
  1.71, 1.14, 0.78, 1, 1.47, 1.52, 1.45, 1.46, 1.48, 1.35, 1.21, 1.13, 1.02, 0.9, 0.84, 0.82, 0.79, 0.77, 0.74, 0.77,
  0.79, 0.82, 0.84, 0.9, 1.02, 1.13, 1.21, 1.35, 1.48, 1.46, 1.45, 1.52, 1.47, 1, 0.78, 1.14, 1.71, 1.67, 1.61, 1.66,
  1.47, 1.45, 1.45, 1.43, 1.31, 1.25, 1.21, 1.19, 1.17, 1.14, 1.1, 1.09, 1.09, 1.07, 1.04, 1.07, 1.09, 1.09, 1.1, 1.14,
  1.17, 1.19, 1.21, 1.25, 1.31, 1.43, 1.45, 1.45, 1.47, 1.66, 1.61, 1.67,
]
const DELAY = [
  3.02, 2.87, 2.72, 2.55, 2.39, 2.26, 2.17, 2.12, 2.09, 2.07, 2.07, 2.05, 2.05, 2.05, 2.05, 2.05, 2.05, 2.05, 2.05, 2.05,
  2.05, 2.05, 2.05, 2.05, 2.05, 2.05, 2.07, 2.07, 2.09, 2.12, 2.17, 2.26, 2.39, 2.55, 2.72, 2.87, 3.02, 3.19, 3.37, 3.53,
  3.67, 3.79, 3.86, 3.91, 3.94, 3.96, 3.97, 3.98, 3.98, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3.98, 3.98, 3.97, 3.96, 3.94,
  3.91, 3.86, 3.79, 3.67, 3.53, 3.37, 3.19,
]
// The breath of the top middle in pixels, as a Fourier series over the loop: [cos, sin] per harmonic.
const BREATH = [
  [0.88, -0.57],
  [-0.88, 1.83],
  [-0.06, -0.31],
  [-0.24, -0.35],
  [0.13, 0.05],
  [0.15, -0.01],
]
const LOOP = 4

function breath(t: number) {
  return BREATH.reduce((sum, [c, s], k) => {
    const w = (2 * Math.PI * (k + 1) * t) / LOOP
    return sum + c * Math.cos(w) + s * Math.sin(w)
  }, 0)
}

// A closed Catmull-Rom curve through the ends of the rays.
function bubblePath(t: number) {
  const n = RADIUS.length
  const points = RADIUS.map((r, i) => {
    const radius = r + SWING[i] * breath(t - DELAY[i])
    const angle = (i * 2 * Math.PI) / n
    return [385 + radius * Math.cos(angle), 195 + radius * Math.sin(angle)]
  })
  const at = (i: number) => points[(i + n) % n]
  const xy = (x: number, y: number) => `${x.toFixed(1)} ${y.toFixed(1)}`
  let d = `M${xy(at(0)[0], at(0)[1])}`
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    d += `C${xy(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)} ${xy(p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)} ${xy(p2[0], p2[1])}`
  }
  return `${d}Z`
}

// Measured on a game recording: the app color takes the place of the icon at once, then grows to the middle of the
// window. Its straight edges end past every corner of the window.
function launchFrom(icon: HTMLElement) {
  const { left, top, width, height } = icon.getBoundingClientRect()
  const sea = {
    left,
    top,
    width,
    height,
    '--dx': `${innerWidth / 2 - left - width / 2}px`,
    '--dy': `${innerHeight / 2 - top - height / 2}px`,
    '--scale': Math.hypot(innerWidth, innerHeight) / width,
  } as CSSProperties
  return { sea, logo: { width: icon.offsetWidth } }
}

export function Hub({ notFound = false }: { notFound?: boolean }) {
  const { t } = useTranslation()
  const bubble = useRef<SVGPathElement>(null)
  const [background] = useState(randomHubBackground)
  const opening = useNavigation().location?.pathname
  const [launch, setLaunch] = useState<ReturnType<typeof launchFrom>>()
  useEffect(() => { document.title = 'ACNH Studio' }, [])
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let frame = requestAnimationFrame(function draw(now) {
      bubble.current?.setAttribute('d', bubblePath(now / 1000))
      frame = requestAnimationFrame(draw)
    })
    return () => cancelAnimationFrame(frame)
  }, [])
  return (
    <main className="hub" data-background={background}>
      <h1 className="hub-name">
        <svg viewBox="-39 -75.5 78 78" aria-hidden="true">
          <path d="M-1.2 -46.1A12 12 0 1 1 -25 -44A25 25 0 1 1 21.02 -30.45L4 -4L-8.06 -16.4" />
        </svg>
        ACNH Studio
      </h1>
      <section className="hub-window">
        <svg className="hub-bubble" viewBox="0 0 770 390" preserveAspectRatio="none" aria-hidden="true">
          <path ref={bubble} d={bubblePath(0)} />
        </svg>
        <h2 className="hub-text">{t(notFound ? 'hub.notFound' : 'hub.message')}</h2>
        <nav className="hub-apps" aria-label={t('hub.apps')}>
          <Link
            className="hub-app"
            to="/island"
            onClick={(e) => {
              startLaunch()
              setLaunch(launchFrom(e.currentTarget.querySelector<HTMLElement>('.hub-app-icon')!))
            }}
          >
            <IslandStudioIcon />
            <span className="hub-app-name">
              Island Studio
              <span className="hub-app-description">{t('hub.islandPlanner')}</span>
            </span>
          </Link>
        </nav>
        <BubbleDrops />
      </section>
      <footer className="hub-footer">
        <ProjectLinks />
        <p>{t('common.fanNotice')}</p>
      </footer>
      {/* A click that opens a new tab starts no navigation, so the sea waits for it. */}
      {launch && opening === '/island' && (
        <div className="hub-launch" role="status" aria-label={t('common.loading')}>
          <span className="hub-launch-sea" style={launch.sea} />
          <span className="hub-launch-logo" style={launch.logo}>
            <IslandStudioIcon />
          </span>
        </div>
      )}
    </main>
  )
}
