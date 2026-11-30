import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { COAST_FILTERS, type CoastFilter, inFilter, isAirport, TEMPLATE_FAMILIES } from '@/tools/island/terrain/coastTemplates'
import { familyLabel } from '@/tools/island/palettes/coast/coastTemplateLabels'
import { CoastTemplateTile } from '@/tools/island/palettes/coast/CoastTemplateTile'
import './CoastGallery.css'

type Props = { selected: string; filter: CoastFilter; onFilter: (filter: CoastFilter) => void; onChange: (name: string) => void }

export function CoastGallery({ selected, filter, onFilter, onChange }: Props) {
  const { t } = useTranslation()
  const gallery = useRef<HTMLDivElement>(null)
  const families = TEMPLATE_FAMILIES.filter((family) => inFilter(family, filter))
  useEffect(() => {
    gallery.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [selected, filter])
  return (
    <div className="coast-gallery-section">
      <div className="coast-filter" role="group" aria-label={t('coast.filter')}>
        {COAST_FILTERS.map((value) => (
          <button key={value} type="button" className="coast-chip" aria-pressed={filter === value} onClick={() => onFilter(value)}>
            {value === 'all' ? t('coast.all') : value === 'corners' ? t('coast.corners') : t(`coast.sides.${value}`)}
          </button>
        ))}
      </div>
      <div className="coast-gallery" ref={gallery}>
        {families.map((family) => (
          <section className="menu-section coast-gallery-group" key={`${family.side}${family.kind}`} aria-label={familyLabel(family)}>
            <h2 className="menu-label">{t(`coast.kinds.${family.kind}`)} <span>· {t(`coast.sides.${family.side}`)}</span></h2>
            <div className="coast-template-grid">
              {family.pieces.map((piece, i) => (
                <button key={piece.name} type="button" className={isAirport(piece) ? 'coast-template coast-template-wide' : 'coast-template'}
                  data-piece={piece.name} aria-pressed={selected === piece.name}
                  aria-label={t('coast.variant', { family: familyLabel(family), shape: t('pieces.shape', { number: i + 1 }) })} onClick={() => onChange(piece.name)}>
                  <CoastTemplateTile piece={piece} />
                  <span>{t('pieces.shape', { number: i + 1 })}</span>
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}
