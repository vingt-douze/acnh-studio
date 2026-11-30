import { type RefObject, useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { useCloseAfterAnimations } from './useCloseAfterAnimations'

// Like EditorDialog: `open` lives in React, the class `closing` comes from it, and the popover hides only when the
// closing animation ends. Only its button opens it, natively, for its anchor.
export function useAnimatedPopover(ref: RefObject<HTMLElement | null>): { open: boolean; close: () => void } {
  const [open, setOpen] = useState(false)
  useCloseAfterAnimations(ref, !open)

  useEffect(() => {
    const popover = ref.current
    if (!popover) return
    // Before it shows, so its first frame already has the opening animation.
    const onBeforeToggle = (e: Event) => {
      if ((e as ToggleEvent).newState === 'open') flushSync(() => setOpen(true))
    }
    const invokerSelector = `[popovertarget="${CSS.escape(popover.id)}"]`
    // The window edge can push the popover aside: the tail and the growth follow the middle of the button, kept off
    // the rounded corners. offsetLeft ignores the opening scale. The first frame is transparent, before this runs.
    const onToggle = (e: Event) => {
      const button = document.querySelector(invokerSelector)
      if ((e as ToggleEvent).newState !== 'open' || !button) return
      const { left, width } = button.getBoundingClientRect()
      const x = left + width / 2 - popover.offsetLeft
      popover.style.setProperty('--tail-x', `${Math.min(Math.max(x, 40), popover.offsetWidth - 40)}px`)
    }
    const isInvoker = (target: EventTarget | null) => target instanceof Element && target.closest(invokerSelector) !== null
    // In the capture phase, before the button's own toggle, which would hide the popover without its animation.
    const onClick = (e: MouseEvent) => {
      if (isInvoker(e.target) && popover.matches(':popover-open')) {
        e.preventDefault()
        setOpen(false)
      }
    }
    const onPointerDown = (e: PointerEvent) => {
      if (!popover.contains(e.target as Node) && !isInvoker(e.target)) setOpen(false)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    popover.addEventListener('beforetoggle', onBeforeToggle)
    popover.addEventListener('toggle', onToggle)
    document.addEventListener('click', onClick, true)
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      popover.removeEventListener('beforetoggle', onBeforeToggle)
      popover.removeEventListener('toggle', onToggle)
      document.removeEventListener('click', onClick, true)
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [ref])

  return { open, close: () => setOpen(false) }
}
