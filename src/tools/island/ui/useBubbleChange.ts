import { type RefObject, useLayoutEffect, useRef, useState } from 'react'

// The settle of `bubble-in`, without its fade. On `scale`, so it keeps the bubble's own `transform`.
const BOUNCE: Keyframe[] = [
  { scale: '0.968', easing: 'cubic-bezier(0.33, 0.6, 0.4, 1)' },
  { scale: '1.018', offset: 0.42, easing: 'cubic-bezier(0.45, 0, 0.4, 1)' },
  { scale: '1' },
]

// A bubble that changes state bounces again and lets out its droplets, as when it opens.
// Not while it opens or closes: its own animation already plays. `drops` is the key of its `BubbleDrops`.
export function useBubbleChange(ref: RefObject<HTMLElement | null>, state: unknown) {
  const last = useRef(state)
  const [drops, setDrops] = useState(0)

  useLayoutEffect(() => {
    if (Object.is(last.current, state)) return
    last.current = state
    const bubble = ref.current
    if (!bubble?.checkVisibility() || bubble.getAnimations().some((animation) => animation instanceof CSSAnimation && animation.playState === 'running')) return
    setDrops((n) => n + 1)
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) bubble.animate(BOUNCE, { duration: 380 })
  }, [ref, state])

  return drops
}
