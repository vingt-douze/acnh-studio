import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { BUILDING_ART } from '@/tools/island/render/buildingArt'
import { BUILDING_TYPES, PLAYER_HOUSE_SIZES, PLAYER_HOUSES, type BuildingType, type PlayerHouseType, isPlayerHouse, mirrorOf, stepHouseSize } from '@/tools/island/terrain/buildings'
import { ChoicePopover } from '@/tools/island/ui/ChoicePopover'
import { Tip } from '@/tools/island/ui/Tip'

type Props = {
  building: BuildingType
  onRotate: (building: BuildingType) => void
  onHouseChange: (house: PlayerHouseType) => void
}

const HOUSE_SIZE_LABEL = 'buildingPicker.chooseSize'
const SIZE_STEPS = [
  { step: -1, label: 'buildingPicker.previous', shortcut: '^ / [', path: 'm15 18-6-6 6-6' },
  { step: 1, label: 'buildingPicker.next', shortcut: '$ / ]', path: 'm9 18 6-6-6-6' },
] as const

export function BuildingSide({ building, onRotate, onHouseChange }: Props) {
  const { t } = useTranslation()
  const popoverId = useId()
  const { nameKey, width, height } = BUILDING_TYPES[building]
  const name = t(nameKey)
  const art = BUILDING_ART[building]
  const mirror = mirrorOf(building)
  const isHouse = isPlayerHouse(building)
  const action = isHouse ? t(HOUSE_SIZE_LABEL) : mirror !== building ? t('common.rotate') : undefined
  const content = (
    <>
      {art && <img className="building-side-art" src={art} alt="" />}
      <span className="brush-dimensions">
        {width}×{height}
      </span>
    </>
  )
  const [previous, next] = SIZE_STEPS.map(({ step, label, shortcut, path }) => {
    if (!isHouse) return <span key={step} className="brush-size" aria-hidden="true" />
    return (
      <button key={step} type="button" className="shape brush-size" aria-label={t(label)} onClick={() => onHouseChange(stepHouseSize(building, step))}>
        <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d={path} />
        </svg>
        <Tip label={t(label)} shortcut={shortcut} />
      </button>
    )
  })
  return (
    <div className="brush-picker" role="group" aria-label={t('buildingPicker.selected')}>
      {previous}
      {action ? (
        <button
          type="button"
          className="shape brush-current building-side"
          aria-label={t('common.footprintAction', { name, width, height, action })}
          popoverTarget={isHouse ? popoverId : undefined}
          onClick={isHouse ? undefined : () => onRotate(mirror)}
        >
          {content}
          <Tip label={action} shortcut={isHouse ? undefined : 'R'} />
        </button>
      ) : (
        <span className="shape brush-current building-side" role="img" aria-label={t('common.footprint', { name, width, height })}>
          {content}
        </span>
      )}
      {next}
      {isHouse && (
        <ChoicePopover
          id={popoverId}
          label={t(HOUSE_SIZE_LABEL)}
          groups={[{
            choices: PLAYER_HOUSES.map((house) => ({
              key: house,
              label: t(PLAYER_HOUSE_SIZES[house]),
              art: <img className="choice-art" src={BUILDING_ART[house]} alt="" />,
              pressed: house === building,
              onSelect: () => onHouseChange(house),
            })),
          }]}
        />
      )}
    </div>
  )
}
