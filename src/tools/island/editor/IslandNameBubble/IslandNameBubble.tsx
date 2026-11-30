import { useEffect, useRef, useState } from 'react'
import { BubbleDrops } from '@/shared/BubbleDrops/BubbleDrops'
import { useCloseAfterAnimations } from '@/tools/island/ui/useCloseAfterAnimations'
import './IslandNameBubble.css'

const SHOWN_MS = 1600

// The name of the island just opened with ⌥↑ / ⌥↓, in a bubble over the switch button, with the game's droplets.
// It fades out alone. In the top layer, over the minimap.
export function IslandNameBubble({ name }: { name: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [closing, setClosing] = useState(false)

  useEffect(() => {
    ref.current?.showPopover()
    const timer = setTimeout(() => setClosing(true), SHOWN_MS)
    return () => clearTimeout(timer)
  }, [])
  useCloseAfterAnimations(ref, closing)

  return (
    <div
      ref={ref}
      popover="manual"
      role="status"
      className={closing ? 'island-name-bubble closing' : 'island-name-bubble'}
    >
      <span className="island-name-text">{name}</span>
      <BubbleDrops />
    </div>
  )
}
