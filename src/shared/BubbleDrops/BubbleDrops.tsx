import { useState } from 'react'
import './BubbleDrops.css'

// They play once when they mount: a new `key` plays them again.
export function BubbleDrops() {
  const [appearance] = useState(() => ({
    mirrored: Math.random() < 0.5,
    small: [Math.random() < 0.5 ? 0 : 1, Math.random() < 0.5 ? 2 : 3],
  }))
  return (
    <span className={appearance.mirrored ? 'bubble-drops mirrored' : 'bubble-drops'} aria-hidden="true">
      {[0, 1, 2, 3].map((drop) => <span key={drop} className={appearance.small.includes(drop) ? 'bubble-drop small' : 'bubble-drop'} />)}
    </span>
  )
}
