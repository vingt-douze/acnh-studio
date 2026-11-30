import i18n from '@/i18n/i18n'
import type { TemplateFamily } from '@/tools/island/terrain/coastTemplates'

export function familyLabel(family: TemplateFamily): string {
  return `${i18n.t(`coast.kinds.${family.kind}`)} · ${i18n.t(`coast.sides.${family.side}`)}`
}
