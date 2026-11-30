const changes = typeof window !== 'undefined' && 'BroadcastChannel' in window
  ? new BroadcastChannel('island-studio') : undefined

export function announceIslandChange(id: string): void {
  changes?.postMessage(id)
}

export function onIslandChange(listener: (id: string) => void): () => void {
  const receive = (event: MessageEvent<unknown>) => {
    if (typeof event.data === 'string') listener(event.data)
  }
  changes?.addEventListener('message', receive)
  return () => changes?.removeEventListener('message', receive)
}
