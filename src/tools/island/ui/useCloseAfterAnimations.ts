import { type RefObject, useEffect } from 'react'

// A dialog or a popover stays shown while `closing` fades it out, and hides when its own animations end, its
// ::backdrop included. Not its content's, which can loop. A reopen cancels the close. allSettled: an animation
// canceled during the fade, such as a hover transition, must not keep it shown.
export function useCloseAfterAnimations(ref: RefObject<HTMLElement | null>, closing: boolean) {
  useEffect(() => {
    const element = ref.current
    if (!closing || !element?.matches('dialog[open], :popover-open')) return

    let current = true
    const own = element.getAnimations({ subtree: true }).filter((a) => a.effect instanceof KeyframeEffect && a.effect.target === element)
    void Promise.allSettled(own.map((a) => a.finished)).then(() => {
      if (!current) return
      if (element instanceof HTMLDialogElement) element.close()
      else if (element.matches(':popover-open')) element.hidePopover()
    })
    return () => {
      current = false
    }
  }, [ref, closing])
}
