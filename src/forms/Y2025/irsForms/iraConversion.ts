import type { Form8606Info, Ira, IraConversionLink } from 'ustaxes/core/data'

export interface LinkedIraAmounts {
  nondeductibleContributions: number
  traditionalIraGrossDistributions: number
  traditionalIraDistributions: number
  rothConversions: number
}

export const linkedIraAmounts = (
  iras: Ira[],
  links: IraConversionLink[]
): LinkedIraAmounts => {
  const traditionalIds = new Set(
    links.flatMap((link) => link.traditionalIraIds)
  )
  const rothIds = new Set(links.map((link) => link.rothIraId))
  const traditionalIras = iras.filter(
    (ira) => ira.id !== undefined && traditionalIds.has(ira.id)
  )
  const rothIras = iras.filter(
    (ira) => ira.id !== undefined && rothIds.has(ira.id)
  )
  const rothConversions = rothIras.reduce(
    (sum, ira) => sum + ira.rothIraConversion,
    0
  )
  const traditionalIraGrossDistributions = traditionalIras.reduce(
    (sum, ira) => sum + ira.grossDistribution,
    0
  )

  return {
    nondeductibleContributions: traditionalIras.reduce(
      (sum, ira) => sum + ira.contributions,
      0
    ),
    traditionalIraGrossDistributions,
    traditionalIraDistributions: Math.max(
      0,
      traditionalIraGrossDistributions - rothConversions
    ),
    rothConversions
  }
}

export const synchronizeLinkedIraAmounts = (
  info: Form8606Info,
  iras: Ira[]
): Form8606Info => {
  if (info.iraLinks.length === 0) return info

  const amounts = linkedIraAmounts(iras, info.iraLinks)
  return {
    ...info,
    nondeductibleContributions: info.nondeductibleContributionsManuallyEdited
      ? info.nondeductibleContributions
      : amounts.nondeductibleContributions,
    traditionalIraDistributions: info.traditionalIraDistributionsManuallyEdited
      ? info.traditionalIraDistributions
      : amounts.traditionalIraDistributions
  }
}
