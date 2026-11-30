import { useEffect, useState } from 'react'
import { Editor } from './Editor/Editor'
import { type OpenedIsland, rememberIsland } from '@/tools/island/storage/openIsland'
import type { View } from '@/tools/island/canvas/IslandCanvas/IslandCanvas'

// A new key for each island: the editor starts again, with its own history and saves.
// The next island opens on the view of the previous one, to compare the same place.
export function IslandHost({ initial }: { initial: OpenedIsland }) {
  const [shown, setShown] = useState<{ opened: OpenedIsland; view?: View; announce?: boolean; notice?: string }>({ opened: initial })
  const { opened, view, announce, notice } = shown
  useEffect(() => rememberIsland(initial.island.id), [initial])
  return (
    <Editor
      key={`${opened.island.id}:${opened.island.revision}`}
      island={opened.island}
      initialOverlay={opened.overlay}
      initialView={view}
      opening={opened === initial}
      announce={announce}
      initialNotice={notice}
      onOpen={(next, nextView, nextAnnounce, nextNotice) => {
        rememberIsland(next.island.id)
        setShown({ opened: next, view: nextView, announce: nextAnnounce, notice: nextNotice })
      }}
    />
  )
}
