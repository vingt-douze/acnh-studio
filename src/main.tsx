import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, type RouteObject } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { Analytics } from '@vercel/analytics/react'
import '@fontsource-variable/nunito'
import './styles/global.css'
import { Hub } from './hub/Hub/Hub'
import { launchDone } from './hub/hubLaunch'
import { initializeLanguage } from './i18n/language'

const routes: RouteObject[] = [
  // Each tool loads on its first visit, so the hub does not download them all. The loader and the editor download in parallel.
  {
    path: '/island',
    lazy: {
      loader: async () => {
        const { loadIslandStudio } = await import('./tools/island/loadIslandStudio')
        return async () => (await Promise.all([loadIslandStudio(), launchDone()]))[0]
      },
      Component: async () => (await import('./tools/island/IslandStudio')).IslandStudio,
      ErrorBoundary: async () => (await import('./tools/island/IslandStudio')).IslandLoadError,
    },
  },
  ...import.meta.env.DEV
    ? [
        { path: '/island/lab', lazy: async () => ({ Component: (await import('./tools/island/coastLab/CoastLab')).default }) },
        { path: '/thumbnail', lazy: async () => ({ Component: (await import('./hub/Thumbnail/Thumbnail')).default }) },
      ]
    : [],
  { path: '/', Component: Hub },
  { path: '*', element: <Hub notFound /> },
]

await initializeLanguage()
const router = createBrowserRouter(routes)
// The loader of index.html stays until the first render: a new loader would restart its delay.
if (!router.state.initialized) {
  await new Promise<void>((resolve) => {
    const stop = router.subscribe((state) => {
      if (state.initialized) {
        stop()
        resolve()
      }
    })
  })
}
createRoot(document.getElementById('root')!).render(<StrictMode><RouterProvider router={router} /><Analytics /></StrictMode>)
