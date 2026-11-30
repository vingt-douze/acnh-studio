import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { ParseKeysWithoutVariables } from 'i18next'
import i18n from '@/i18n/i18n'
import {
  BRIDGE_SIZES,
  BRIDGE_TYPES,
  type BridgeAxis,
  type BridgeType,
  INCLINE_TYPES,
  INFRA_MAX,
  type InclineSide,
  type InclineType,
  type InfraKind,
  type InfraOptions,
  rotateInfra,
  stepBridgeSize,
} from '@/tools/island/terrain/infrastructure'
import { BridgeTile } from './BridgeTile'
import { InclineTile } from './InclineTile'
import { Tip } from '@/tools/island/ui/Tip'

const KINDS: { kind: InfraKind; label: ParseKeysWithoutVariables }[] = [
  { kind: 'bridge', label: 'infraPicker.bridge' },
  { kind: 'incline', label: 'infraPicker.incline' },
]

const AXIS_ANGLES: Record<BridgeAxis, number> = { ns: 0, nesw: 45, ew: 90, nwse: 135 }
const SIDE_ANGLES: Record<InclineSide, number> = { n: 0, e: 90, s: 180, w: 270 }

type Props = {
  options: InfraOptions
  placed: number
  tools: ReactNode
  onChange: (options: InfraOptions) => void
  onPick: (index: number) => void
}

function OrientationIcon({ options }: { options: InfraOptions }) {
  const bridge = options.kind === 'bridge'
  const angle = bridge ? AXIS_ANGLES[options.axis] : SIDE_ANGLES[options.side]
  return (
    <svg className="icon orientation-icon" viewBox="0 0 24 24" aria-hidden="true">
      <g transform={`rotate(${angle} 12 12)`}>
        {bridge ? (
          <path d="M8 3h8v18H8zM8 6.5h8M8 17.5h8" />
        ) : (
          <path d="M7 3h10v18H7zM7 7.5h10M12 18v-7M9.5 13.5 12 11l2.5 2.5" />
        )}
      </g>
    </svg>
  )
}

function sizeLabel(options: InfraOptions): string {
  if (options.kind === 'incline') return '2×4'
  return options.size === 'auto' ? i18n.t('infraPicker.auto') : `${options.size}`
}

function orientationLabel(options: InfraOptions): string {
  return options.kind === 'bridge' ? i18n.t('infraPicker.bridgeOrientation', { axis: i18n.t(`axes.${options.axis}`) }) : i18n.t('infraPicker.inclineOrientation', { side: i18n.t(`inclineSides.${options.side}`) })
}

export function InfraPicker({ options, placed, tools, onChange, onPick }: Props) {
  const { t } = useTranslation()
  const bridge = options.kind === 'bridge'
  const sizeIndex = BRIDGE_SIZES.indexOf(options.size)
  const types = bridge ? BRIDGE_TYPES : INCLINE_TYPES
  const selected = bridge ? options.bridge : options.incline
  return (
    <>
      <section className="tool-section" aria-label={t('tools.infrastructure')}>
        {tools}
        <span className="tool-divider" aria-hidden="true" />
        <div className="brush-picker" role="group" aria-label={t('infraPicker.sizeOrientation')}>
          <button
            type="button"
            className="shape brush-size"
            aria-label={t('infraPicker.shorter')}
            disabled={!bridge || sizeIndex === 0}
            onClick={() => onChange(stepBridgeSize(options, -1))}
          >
            <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 12h14" />
            </svg>
            <Tip label={t('infraPicker.shorter')} shortcut="^ / [" />
          </button>
          <button
            type="button"
            className="shape brush-current"
            aria-label={t('infraPicker.orientationAction', { orientation: orientationLabel(options), size: sizeLabel(options) })}
            onClick={() => onChange(rotateInfra(options))}
          >
            <OrientationIcon options={options} />
            <span className="brush-dimensions">{sizeLabel(options)}</span>
            <Tip label={t('common.rotate')} shortcut="R" />
          </button>
          <button
            type="button"
            className="shape brush-size"
            aria-label={t('infraPicker.longer')}
            disabled={!bridge || sizeIndex === BRIDGE_SIZES.length - 1}
            onClick={() => onChange(stepBridgeSize(options, 1))}
          >
            <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 12h14M12 5v14" />
            </svg>
            <Tip label={t('infraPicker.longer')} shortcut="$ / ]" />
          </button>
        </div>
      </section>
      <div className="sub-tabs" role="tablist" aria-label={t('tabs.infrastructure')}>
        {KINDS.map(({ kind, label }) => (
          <button
            key={kind}
            type="button"
            role="tab"
            className="sub-tab"
            aria-selected={options.kind === kind}
            onClick={() => onChange({ ...options, kind })}
          >
            {t(label)}
          </button>
        ))}
      </div>
      <section className="menu-section">
        <h2 className="menu-label">
          {t(bridge ? 'infraPicker.bridge' : 'infraPicker.incline')}
          <span className="section-count">{`${INFRA_MAX - placed}/${INFRA_MAX}`}</span>
        </h2>
        <div className="levels tile-grid floors">
          {Object.entries(types).map(([type, spec], i) => (
            <button
              key={type}
              type="button"
              className="level"
              aria-pressed={type === selected}
              aria-label={t(spec.nameKey)}
              onClick={() => onPick(i)}
            >
              <span className="level-tile bridge-art-tile">
                {bridge ? (
                  <BridgeTile type={type as BridgeType} />
                ) : (
                  <InclineTile type={type as InclineType} />
                )}
              </span>
              <span className="level-label">{t(spec.shortKey)}</span>
              <Tip label={t(spec.nameKey)} shortcut={String(i + 1)} />
            </button>
          ))}
        </div>
      </section>
    </>
  )
}
