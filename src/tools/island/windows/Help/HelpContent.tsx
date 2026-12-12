import { type ReactNode, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { WheelZoomModifier } from '@/tools/island/canvas/IslandCanvas/IslandCanvas'
import { shortcutKeys } from '@/tools/island/ui/shortcutKeys'

type Shortcut = { label: string; keys: ReactNode }

type Props = { wheelZoomModifier: WheelZoomModifier; free: boolean }

const VIEWS = {
  essentials: 'help.essentials',
  shortcuts: 'help.allShortcuts',
  storage: 'help.storageTab',
} as const

export function HelpContent({ wheelZoomModifier, free }: Props) {
  const { t } = useTranslation()
  const [view, setView] = useState<keyof typeof VIEWS>('essentials')
  const full = view === 'shortcuts'
  const contentId = useId()
  const content = useRef<HTMLDivElement>(null)
  const or = <span className="shortcut-or">{t('help.or')}</span>
  const wheel = <><kbd>{shortcutKeys(wheelZoomModifier === 'option' ? '⌥' : '⌘')}</kbd>{t('help.wheel')}</>
  const editing: Shortcut[] = [
    { label: t('help.brushBuild'), keys: <kbd>B</kbd> },
    { label: t('tools.eraser'), keys: <><kbd>E</kbd>{or}{t('help.rightClick')}</> },
    { label: t('help.selectMove'), keys: <kbd>V</kbd> },
    { label: t('help.straight'), keys: <><kbd>{shortcutKeys('⇧')}</kbd>{t('help.shiftClick')}</> },
    { label: t('common.undo'), keys: <kbd>{shortcutKeys('⌘Z')}</kbd> },
    { label: t('common.redo'), keys: <kbd>{shortcutKeys('⇧⌘Z')}</kbd> },
  ]
  const navigation: Shortcut[] = [
    { label: t('help.pan'), keys: <span className="shortcut-alternatives"><span>{t('help.scroll')}</span><span>{t('help.middleDrag')}</span><span>{[...t('help.panKeys')].map((k) => <kbd key={k}>{k}</kbd>)}</span></span> },
    { label: t('help.zoom'), keys: <span className="shortcut-alternatives"><span>{t('help.pinch')}</span><span>{wheel}</span></span> },
    { label: t('view.fit'), keys: <kbd>0</kbd> },
    ...(full ? [
      { label: t('help.zoomKeys'), keys: <><kbd>−</kbd><kbd>+</kbd></> },
    ] : [
      { label: t('view.map'), keys: <kbd>M</kbd> },
      { label: t('view.grid'), keys: <kbd>G</kbd> },
      { label: t('view.acres'), keys: <kbd>P</kbd> },
    ]),
  ]
  const groups: { title: string; rows: Shortcut[]; note?: string }[] = [
    { title: t('help.editIsland'), rows: full ? [
      ...editing,
      { label: t('help.cursorDeselect'), keys: <kbd>{t('help.escape')}</kbd> },
      { label: t('help.deleteSelection'), keys: <><kbd>{t('help.delete')}</kbd>{or}<kbd>⌫</kbd></> },
    ] : editing },
    { title: t('help.navigate'), rows: navigation },
    ...(full ? [
      { title: t('help.choose'), rows: [
        { label: t('help.terrain'), keys: <kbd>T</kbd> },
        { label: t('terrain.water'), keys: <kbd>H</kbd> },
        { label: t('tabs.floor'), keys: <kbd>F</kbd> },
        { label: t('tabs.infrastructure'), keys: <kbd>I</kbd> },
        { label: t('help.level'), keys: <><kbd>1</kbd>{t('help.to')}<kbd>3</kbd></> },
        { label: t('help.paletteChoice'), keys: <><kbd>1</kbd>{t('help.to')}<kbd>9</kbd></> },
        { label: t('help.sizeVariant'), keys: <span className="shortcut-alternatives"><span><kbd>^</kbd><kbd>$</kbd></span><span><kbd>[</kbd><kbd>]</kbd></span></span> },
        { label: t('help.rotate'), keys: <kbd>R</kbd> },
      ], note: t('help.choiceNote') },
      { title: t('help.display'), rows: [
        { label: t('view.grid'), keys: <kbd>G</kbd> },
        { label: t('view.acres'), keys: <kbd>P</kbd> },
        { label: t('view.map'), keys: <kbd>M</kbd> },
        { label: t('view.overlay'), keys: <kbd>O</kbd> },
        { label: t('help.otherIsland'), keys: <><kbd>{shortcutKeys('⌥')}</kbd><kbd>↑</kbd><kbd>↓</kbd></> },
        { label: t('common.settings'), keys: <kbd>{shortcutKeys('⌘,')}</kbd> },
        { label: t('common.help'), keys: <kbd>?</kbd> },
      ] },
    ] : []),
  ]

  return (
    <>
      <div className="help-switch" role="group" aria-label={t('common.help')}>
        {(Object.keys(VIEWS) as (keyof typeof VIEWS)[]).map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={view === name}
            aria-controls={contentId}
            onClick={() => {
              setView(name)
              if (content.current) content.current.scrollTop = 0
            }}
          >
            {t(VIEWS[name])}
          </button>
        ))}
      </div>
      <div id={contentId} ref={content} className={`help-content${full ? ' help-content-all' : ''}`} role="region" aria-label={t(VIEWS[view])} tabIndex={0}>
        {view === 'storage' ? (
          <article className="help-storage">
            <h3 className="menu-label">{t('help.storageTitle')}</h3>
            <p>{t('help.storageLocal')}</p>
            <section>
              <h4 className="menu-label">{t('help.storageCopyTitle')}</h4>
              <p>{t('help.storageTransfer')}</p>
            </section>
            <section>
              <h4 className="menu-label">{t('help.storageDeleteTitle')}</h4>
              <p>{t('help.storageDelete')}</p>
            </section>
            <section>
              <h4 className="menu-label">{t('help.storagePrivateTitle')}</h4>
              <p>{t('help.storagePrivate')}</p>
            </section>
            <section>
              <h4 className="menu-label">{t('help.storageSafariTitle')}</h4>
              <p>{t('help.storageSafari')}</p>
            </section>
          </article>
        ) : <>
          <div className="help-columns">
            {groups.map(({ title, rows, note }) => (
              <section key={title}>
                <h3 className="menu-label">{title}</h3>
                <dl className="shortcuts">
                  {rows.map(({ label, keys }) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{keys}</dd>
                    </div>
                  ))}
                </dl>
                {note && <p className="help-note">{note}</p>}
              </section>
            ))}
          </div>
          <section className="help-tips">
            <h3 className="menu-label">{t('help.tips')}</h3>
            <ul>
              <li>{t('help.tipSelect')}</li>
              <li>{t('help.tipGroup')}</li>
              <li>{t('help.tipText')}</li>
              {!free && <li>{t('help.tipPro')}</li>}
              {full && <>
                <li>{t('help.tipShape')}</li>
                <li>{t('help.tipAuto')}</li>
              </>}
            </ul>
          </section>
          <p className="help-save">{t('help.tipSave')}</p>
        </>}
      </div>
    </>
  )
}
