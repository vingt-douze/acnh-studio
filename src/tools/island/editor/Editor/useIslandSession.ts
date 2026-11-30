import { type RefObject, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import i18n from '@/i18n/i18n'
import type { CanvasHandle, View } from '@/tools/island/canvas/IslandCanvas/IslandCanvas'
import { type IslandInfo, type SavedIsland, createIsland, deleteIsland, duplicateIsland, islandRevision, listIslands, loadIsland, loadStartIsland, renameIsland, saveIsland } from '@/tools/island/storage/islandApi'
import { type OpenedIsland, openIsland } from '@/tools/island/storage/openIsland'
import { onIslandChange } from '@/tools/island/storage/islandChanges'
import { RevisionConflictError } from '@/tools/island/storage/store'
import { resetData } from '@/tools/island/storage/resetData'
import type { Grid } from '@/tools/island/terrain/grid'
import type { Snapshot } from '@/tools/island/terrain/history'

type SaveStatus = 'saved' | 'saving' | 'error'

type Options = {
  island: SavedIsland
  info: RefObject<IslandInfo>
  setName: (name: string) => void
  beforeStroke: RefObject<Snapshot | null>
  namingOpen: RefObject<boolean>
  canvas: RefObject<CanvasHandle | null>
  showNotice: (text: string) => void
  onOpen: (opened: OpenedIsland, view?: View, announce?: boolean, notice?: string) => void
}

export function useIslandSession({ island, info, setName, beforeStroke, namingOpen, canvas, showNotice, onOpen }: Options) {
  const { id, grid } = island
  const { t } = useTranslation()
  // Counts the saves: the thumbnails of the open island draw again.
  const [revision, setRevision] = useState(0)
  const [status, setStatus] = useState<SaveStatus>('saved')
  const saveQueue = useRef(Promise.resolve())
  const storedRevision = useRef(island.revision)
  const obsolete = useRef<false | 'refresh' | 'conflict'>(false)
  const disposed = useRef(false)
  const refreshPending = useRef(false)
  const refreshing = useRef(false)
  const pendingImports = useRef(new Set<Promise<void>>())
  // Set while the editor resets or opens another island: no import, stroke, undo or shortcut starts.
  const leaving = useRef(false)
  const [switching, setSwitching] = useState(false)
  // The last save failed: the editor keeps this island open until a save works.
  const saveFailed = useRef(false)

  // A remount gets a fresh revision and queue. Conflicting or unmounted sessions never run their remaining writes.
  function save(grid: Grid, overlay?: Blob | null): Promise<void> {
    if (obsolete.current || disposed.current) return Promise.resolve()
    setStatus('saving')
    setRevision((current) => current + 1)
    saveQueue.current = saveQueue.current
      .then(async () => {
        if (obsolete.current || disposed.current) return
        storedRevision.current = await saveIsland(id, grid, info.current, storedRevision.current, overlay)
        saveFailed.current = false
        setStatus('saved')
      })
      .catch((error) => {
        if (error instanceof RevisionConflictError) {
          obsolete.current = 'conflict'
          requestRefresh()
        } else {
          saveFailed.current = true
          setStatus('error')
        }
      })
      .finally(() => { if (refreshPending.current) requestRefresh() })
    return saveQueue.current
  }

  function requestRefresh() {
    if (disposed.current) return
    refreshPending.current = true
    if (refreshing.current || beforeStroke.current || namingOpen.current || pendingImports.current.size || leaving.current) return
    void refreshIsland()
  }

  async function refreshIsland() {
    refreshing.current = true
    refreshPending.current = false
    let replacing = false
    try {
      const writes = saveQueue.current
      await writes
      const latest = await islandRevision(id)
      if (disposed.current) return
      if (writes !== saveQueue.current || beforeStroke.current || namingOpen.current || pendingImports.current.size || leaving.current) {
        refreshPending.current = true
        return
      }
      if (!obsolete.current && latest === storedRevision.current) return
      replacing = true
      obsolete.current ||= 'refresh'
      leaving.current = true
      setSwitching(true)
      const target = await loadIsland(id) ?? await loadStartIsland() ?? await createIsland(i18n.t('islands.defaultName'))
      const opened = await openIsland(target)
      if (!disposed.current) onOpen(opened, canvas.current?.viewport(), undefined,
        obsolete.current === 'conflict' ? i18n.t('notices.conflict') : undefined)
    } catch {
      if (!disposed.current && replacing) {
        leaving.current = false
        setSwitching(false)
        setStatus('error')
      }
      refreshPending.current = false
    } finally {
      refreshing.current = false
      if (refreshPending.current) requestRefresh()
    }
  }

  // Focus also catches notifications missed while a tab was asleep or restored from the back/forward cache.
  useEffect(() => {
    disposed.current = false
    const check = () => { if (document.visibilityState !== 'hidden') requestRefresh() }
    const unsubscribe = onIslandChange((changed) => { if (changed === id) requestRefresh() })
    window.addEventListener('focus', check)
    window.addEventListener('pageshow', check)
    document.addEventListener('visibilitychange', check)
    check()
    return () => {
      disposed.current = true
      unsubscribe()
      window.removeEventListener('focus', check)
      window.removeEventListener('pageshow', check)
      document.removeEventListener('visibilitychange', check)
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- one session per mount; mutable state is held in refs
  }, [])

  // In the same queue as the saves, so a save never brings back a deleted island.
  function queue(task: () => Promise<void>): Promise<void> {
    const run = saveQueue.current.then(() => {
      if (obsolete.current || disposed.current) throw new Error('Editor session ended')
      return task()
    })
    saveQueue.current = run.catch(() => {})
    return run
  }

  async function reset() {
    leaving.current = true
    try {
      await Promise.all(pendingImports.current)
      await saveQueue.current
      await resetData(id, info.current, storedRevision.current)
      window.location.reload()
    } catch (error) {
      leaving.current = false
      if (error instanceof RevisionConflictError) {
        obsolete.current = 'conflict'
        requestRefresh()
        return
      }
      throw error
    }
  }

  // Imports and saves end before switching islands or returning to the hub. Without a destination, this island stays open.
  // `after` runs in the save queue, before the editor of the next island mounts.
  async function leave(next: () => Promise<SavedIsland | 'hub' | undefined>, after?: () => Promise<void>, byShortcut?: boolean): Promise<boolean> {
    if (leaving.current || beforeStroke.current) return false
    leaving.current = true
    setSwitching(true)
    try {
      await Promise.all(pendingImports.current)
      await saveQueue.current
      if (disposed.current) return false
      if (!obsolete.current && saveFailed.current && grid) {
        try {
          await queue(async () => { storedRevision.current = await saveIsland(id, grid, info.current, storedRevision.current) })
        } catch (error) {
          leaving.current = false
          setSwitching(false)
          if (error instanceof RevisionConflictError) {
            obsolete.current = 'conflict'
            requestRefresh()
            return false
          }
          showNotice(t('islands.saveError'))
          return false
        }
        saveFailed.current = false
        setStatus('saved')
      }
      const island = await next()
      if (disposed.current) return false
      if (!island) {
        leaving.current = false
        setSwitching(false)
        return false
      }
      if (island === 'hub') {
        if (after) await queue(after)
        if (disposed.current) return false
        window.location.assign('/')
        return true
      }
      const opened = await openIsland(island)
      if (disposed.current) return false
      if (after) await queue(after)
      if (disposed.current) return false
      onOpen(opened, canvas.current?.viewport(), byShortcut,
        obsolete.current === 'conflict' ? i18n.t('notices.conflict') : undefined)
      return true
    } catch (error) {
      if (disposed.current) return false
      leaving.current = false
      setSwitching(false)
      if (error instanceof RevisionConflictError) {
        obsolete.current = 'conflict'
        requestRefresh()
      }
      else showNotice(t('islands.error'))
      return false
    } finally {
      if (refreshPending.current) requestRefresh()
    }
  }

  function stepIsland(step: number) {
    void leave(async () => {
      const islands = await listIslands()
      const index = islands.findIndex((other) => other.id === id)
      return index === -1 || islands.length < 2 ? undefined : islands[(index + step + islands.length) % islands.length]
    }, undefined, true)
  }

  async function renameOne(target: string, name: string) {
    if (target !== id) return queue(() => renameIsland(target, name)).catch(() => showNotice(t('islands.error')))
    info.current = { ...info.current, name }
    setName(name)
    save(grid)
    await saveQueue.current
  }

  function duplicate(target: string, copy: Grid, name: string) {
    return queue(() => duplicateIsland(target, copy, name)).catch(() => showNotice(t('islands.error')))
  }

  // The open island goes last: the editor first opens the next island, or a new one when it was the only one.
  async function deleteOne(target: string) {
    if (target !== id) return queue(() => deleteIsland(target)).catch(() => showNotice(t('islands.error')))
    await leave(async () => {
      const others = (await listIslands()).filter((other) => other.id !== id)
      const index = others.findIndex((other) => other.createdAt > info.current.createdAt)
      return others[index === -1 ? others.length - 1 : index] ?? await createIsland(t('islands.defaultName'))
    }, () => deleteIsland(id, storedRevision.current))
  }

  async function cancelCreation() {
    if (!info.current.welcome) return
    await leave(async () => {
      if (!info.current.welcome) return
      const others = (await listIslands()).filter((other) => other.id !== id)
      return others.at(-1) ?? 'hub'
    }, () => deleteIsland(id, storedRevision.current))
  }

  // An island switch waits for it.
  function track(promise: Promise<void>) {
    const task = promise.catch(() => showNotice(t('notices.unreadableImage')))
    pendingImports.current.add(task)
    void task.finally(() => {
      pendingImports.current.delete(task)
      if (refreshPending.current) requestRefresh()
    })
  }

  return {
    revision, status, switching, saveQueue, obsolete, leaving, refreshPending,
    save, requestRefresh, reset, leave, stepIsland, renameOne, duplicate, deleteOne, cancelCreation, track,
  }
}
