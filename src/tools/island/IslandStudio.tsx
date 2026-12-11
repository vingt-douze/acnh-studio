import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useLoaderData, useRouteError } from 'react-router'
import i18n from '@/i18n/i18n'
import type { OpenedIsland } from './storage/openIsland'
import './styles/menu.css'
import './styles/tiles.css'
import './styles/brush.css'
import './styles/pill.css'
import { IslandHost } from './editor/IslandHost'

// Without a server, the loader data is the value itself: typeof loadIslandStudio would give a serialized type.
export function IslandStudio() {
  const initial: OpenedIsland = useLoaderData()
  const { t } = useTranslation()
  useEffect(() => { document.title = t('islandPageTitle') }, [t])
  return <IslandHost initial={initial} />
}

export function IslandLoadError() {
  return <p className="message">{i18n.t('common.loadError', { error: String(useRouteError()) })}</p>
}
