import { type FormEvent, useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { SavedIsland } from '@/tools/island/storage/islandApi'
import type { Grid } from '@/tools/island/terrain/grid'
import { IslandThumbnail } from '@/tools/island/windows/IslandThumbnail'
import { Tip } from '@/tools/island/ui/Tip'
import { shortcutKeys } from '@/tools/island/ui/shortcutKeys'
import { useAnimatedPopover } from '@/tools/island/ui/useAnimatedPopover'
import { useBubbleChange } from '@/tools/island/ui/useBubbleChange'
import './IslandPicker.css'

type Props = {
  current: { id: string; name: string; grid: Grid; revision: number }
  onList: () => Promise<SavedIsland[]>
  onOpen: (id: string) => void
  onCreate: () => void
  onRename: (id: string, name: string) => Promise<void>
  onDuplicate: (id: string, grid: Grid, name: string) => Promise<void>
  onDelete: (id: string) => Promise<void>
}

type Row = { id: string; name: string; grid: Grid }
type Menu = { id: string; confirm: boolean }

const NAME_MAX = 40

// The button shows the open island. The list opens above it, like the brush's popover: no close button.
export function IslandPicker({ current, onList, onOpen, onCreate, onRename, onDuplicate, onDelete }: Props) {
  const { t } = useTranslation()
  const popoverId = useId()
  const popover = useRef<HTMLDivElement>(null)
  const { open, close } = useAnimatedPopover(popover)
  const menuId = useId()
  const menuPopover = useRef<HTMLDivElement>(null)
  const { open: menuOpen, close: closeMenu } = useAnimatedPopover(menuPopover)
  const [islands, setIslands] = useState<Row[] | null>(null)
  // Kept after closing, so the bubble keeps its content while it fades out.
  const [menu, setMenu] = useState<Menu | null>(null)
  useBubbleChange(menuPopover, menu?.confirm === true)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const name = current.name || t('islands.defaultName')

  async function refresh() {
    const list = await onList().catch(() => [])
    setIslands(list.some((island) => island.id === current.id) ? list : [...list, { ...current }])
  }

  // Also at mount: the editor remounts for each island, and a list loaded only on opening grows the open window.
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- once per island
  useEffect(() => void refresh(), [])

  useEffect(() => {
    if (!open) {
      setRenaming(null)
      return
    }
    void refresh()
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- once per opening
  }, [open])

  async function act(action: () => Promise<void>) {
    setBusy(true)
    try {
      await action()
      setRenaming(null)
      await refresh()
    } finally {
      setBusy(false)
    }
  }

  function rename(e: FormEvent<HTMLFormElement>, id: string) {
    e.preventDefault()
    const value = String(new FormData(e.currentTarget).get('name') ?? '').trim()
    if (!value) return setRenaming(null)
    void act(() => onRename(id, value))
  }

  const rows = islands?.map((island) => island.id === current.id ? { ...island, ...current, name } : island)
  const menuIsland = rows?.find((island) => island.id === menu?.id)
  const menuName = menuIsland ? menuIsland.name || t('islands.defaultName') : ''

  return (
    <>
      <button type="button" className="pill-button island-button" aria-label={t('islands.title')} popoverTarget={popoverId}>
        <IslandThumbnail grid={current.grid} width={30} revision={current.revision} />
        <Tip label={t('islands.switch')} shortcut={shortcutKeys('⌥↑↓')} />
      </button>
      <div ref={popover} id={popoverId} popover="manual" className={open ? 'island-list' : 'island-list closing'} aria-label={t('islands.title')}>
        <h3 className="island-list-title">{t('islands.title')}</h3>
        <ul aria-busy={!rows || busy}>
          {rows?.map((island) => {
            const active = island.id === current.id
            const shown = island.name || t('islands.defaultName')
            const editing = renaming === island.id
            return (
              <li key={island.id} className={`island-row${active ? ' active' : ''}${menu?.id === island.id ? ' menu-anchor' : ''}`}>
                {editing ? (
                  <form className="island-rename" onSubmit={(e) => rename(e, island.id)}>
                    <IslandThumbnail grid={island.grid} width={56} revision={active ? current.revision : undefined} />
                    <input
                      name="name"
                      defaultValue={island.name}
                      maxLength={NAME_MAX}
                      aria-label={t('islands.name')}
                      autoFocus
                      onFocus={(e) => e.currentTarget.select()}
                      onKeyDown={(e) => {
                        if (e.key !== 'Escape') return
                        e.stopPropagation()
                        setRenaming(null)
                      }}
                    />
                    <button type="submit" className="island-action" disabled={busy}>{t('islands.save')}</button>
                  </form>
                ) : (
                  <>
                    <button
                      type="button"
                      className="island-open"
                      aria-current={active}
                      onClick={() => {
                        close()
                        if (!active) onOpen(island.id)
                      }}
                    >
                      <IslandThumbnail grid={island.grid} width={56} revision={active ? current.revision : undefined} />
                      <span className="island-name">{shown}</span>
                      {active && (
                        <svg className="pill-icon island-check" viewBox="0 0 24 24" aria-hidden="true">
                          <path d="m5 12.5 4.5 4.5L19 7.5" />
                        </svg>
                      )}
                    </button>
                    {/* A click on another "…" only closes the bubble. */}
                    <button
                      type="button"
                      className="island-more"
                      aria-label={t('islands.more', { name: shown })}
                      aria-expanded={menuOpen && menu?.id === island.id}
                      popoverTarget={menuId}
                      onClick={() => {
                        if (!menuOpen) setMenu({ id: island.id, confirm: false })
                      }}
                    >
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <circle cx="6" cy="12" r="2" />
                        <circle cx="12" cy="12" r="2" />
                        <circle cx="18" cy="12" r="2" />
                      </svg>
                    </button>
                  </>
                )}
              </li>
            )
          })}
        </ul>
        <div ref={menuPopover} id={menuId} popover="manual" className={menuOpen ? 'island-menu' : 'island-menu closing'} aria-label={menuName}>
          {menu && menuIsland && (menu.confirm ? (
            <div className="island-confirm" role="alert">
              <p>{t('islands.deleteConfirm', { name: menuName })}</p>
              <div>
                <button type="button" className="island-action" autoFocus onClick={closeMenu}>{t('settings.cancel')}</button>
                <button
                  type="button"
                  className="island-action danger"
                  disabled={busy}
                  onClick={() => {
                    closeMenu()
                    if (menu.id === current.id) close()
                    void act(() => onDelete(menu.id))
                  }}
                >
                  {t('islands.delete')}
                </button>
              </div>
            </div>
          ) : (
            <>
              <button
                type="button"
                className="island-menu-item"
                onClick={() => {
                  closeMenu()
                  setRenaming(menu.id)
                }}
              >
                {t('islands.rename')}
              </button>
              <button
                type="button"
                className="island-menu-item"
                disabled={busy}
                onClick={() => {
                  closeMenu()
                  void act(() => onDuplicate(menu.id, menuIsland.grid, t('islands.copyName', { name: menuName })))
                }}
              >
                {t('islands.duplicate')}
              </button>
              <button type="button" className="island-menu-item danger" onClick={() => setMenu({ ...menu, confirm: true })}>
                {t('islands.delete')}
              </button>
            </>
          ))}
        </div>
        <button
          type="button"
          className="island-create"
          onClick={() => {
            close()
            onCreate()
          }}
        >
          <svg className="pill-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12h14M12 5v14" />
          </svg>
          {t('islands.create')}
        </button>
      </div>
    </>
  )
}
