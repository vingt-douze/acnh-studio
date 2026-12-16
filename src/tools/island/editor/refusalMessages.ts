import i18n from '@/i18n/i18n'
import { BUILDING_TYPES, type BuildingRefusal, type BuildingType, groupOf } from '@/tools/island/terrain/buildings'
import { INFRA_MAX } from '@/tools/island/terrain/infrastructure'
import type { FenceRefusal } from '@/tools/island/terrain/fences'
import type { InfraRefusal } from '@/tools/island/terrain/infraPlacement'
import type { PieceRefusal } from '@/tools/island/terrain/coastPieces'
import { MAX_ROCKS, type TreeRefusal } from '@/tools/island/terrain/trees'

export function treeRefusalMessage(refusal: TreeRefusal): string {
  if (refusal === 'limit') return i18n.t('refusals.limits.rock', { count: MAX_ROCKS })
  return i18n.t(`refusals.tree.${refusal}`)
}

export function fenceRefusalMessage(refusal: FenceRefusal): string {
  return i18n.t(`refusals.fence.${refusal}`)
}

export function buildingRefusalMessage(refusal: BuildingRefusal, type: BuildingType): string {
  if (refusal !== 'limit') return i18n.t(`refusals.building.${refusal}`)
  const { max, nameKey } = BUILDING_TYPES[type]
  const group = groupOf(type)
  if (group === 'playerHouse' || group === 'villagerHouse') return i18n.t(`refusals.limits.${group}`, { count: max })
  return i18n.t('refusals.limits.building', { count: max, name: i18n.t(nameKey) })
}

export function infraRefusalMessage(refusal: InfraRefusal, kind: 'bridge' | 'incline'): string {
  if (refusal !== 'limit') return i18n.t(`refusals.infra.${refusal}`)
  return i18n.t(`refusals.limits.${kind}`, { count: INFRA_MAX })
}

export function pieceRefusalMessage(refusal: PieceRefusal): string {
  return i18n.t(`refusals.piece.${refusal}`)
}
