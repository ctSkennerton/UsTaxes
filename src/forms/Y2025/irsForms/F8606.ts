import F1040Attachment from './F1040Attachment'
import { IraPlanType, PersonRole } from 'ustaxes/core/data'
import type { Form8606Info } from 'ustaxes/core/data'
import type { Person } from 'ustaxes/core/data'
import type F1040 from './F1040'
import type { FormTag } from 'ustaxes/core/irsForms/Form'
import type { Field, FillInstructions } from 'ustaxes/core/pdfFiller'
import { text } from 'ustaxes/core/pdfFiller'

/**
 * Form 8606 - Nondeductible IRAs.
 *
 * This implementation supports traditional IRA basis, Roth conversions, and
 * nondeductible traditional IRA contributions, including the backdoor Roth
 * IRA workflow.
 */
export default class F8606 extends F1040Attachment {
  tag: FormTag = 'f8606'
  sequenceIndex = 48
  person: Person

  constructor(f1040: F1040, person: Person) {
    super(f1040)
    this.person = person
  }

  private personRole = (): Form8606Info['personRole'] =>
    this.person.role === PersonRole.SPOUSE
      ? PersonRole.SPOUSE
      : PersonRole.PRIMARY

  private iras = () =>
    this.f1040.info.individualRetirementArrangements.filter(
      (ira) =>
        ira.personRole === this.personRole() &&
        this.linkedIraIds().includes(ira.id ?? '')
    )

  private info = (): Form8606Info => {
    const defaults: Form8606Info = {
      personRole: this.personRole(),
      iraLinks: [],
      nondeductibleContributions: 0,
      priorYearBasis: 0,
      contributionsMadeNextYear: 0,
      traditionalIraValue: 0,
      traditionalIraDistributions: 0,
      rothIraBasis: 0,
      rothIraNonqualifiedDistribution: 0,
      rothIraFirstHomeExpenses: 0,
      rothIraConversionBasis: 0,
      rothIraQualifiedDisasterDistribution: 0,
      traditionalIraQualifiedDisasterDistribution: 0
    }
    const savedInfo = this.f1040.info.form8606Info?.find(
      (info) => info.personRole === this.personRole()
    )
    return savedInfo === undefined ? defaults : { ...defaults, ...savedInfo }
  }

  l1 = (): number => this.info().nondeductibleContributions

  l2 = (): number => this.info().priorYearBasis

  l3 = (): number => this.l1() + this.l2()

  l4 = (): number => this.info().contributionsMadeNextYear

  l5 = (): number => Math.max(0, this.l3() - this.l4())

  l6 = (): number => this.info().traditionalIraValue

  l7 = (): number => this.info().traditionalIraDistributions

  l8 = (): number =>
    this.iras()
      .filter((ira) => ira.planType === IraPlanType.RothIRA)
      .reduce((sum, ira) => sum + ira.rothIraConversion, 0)

  l9 = (): number => this.l6() + this.l7() + this.l8()

  l10 = (): number =>
    this.l9() > 0
      ? Math.min(1, Math.round((this.l5() / this.l9()) * 1000) / 1000)
      : 0

  l11 = (): number => Math.round(this.l8() * this.l10())

  l12 = (): number => Math.round(this.l7() * this.l10())

  l13 = (): number => this.l11() + this.l12()

  l14 = (): number => Math.max(0, this.l3() - this.l13())

  l15a = (): number => Math.max(0, this.l7() - this.l12())

  l15b = (): number => this.info().traditionalIraQualifiedDisasterDistribution

  l15c = (): number => Math.max(0, this.l15a() - this.l15b())

  l16 = (): number => this.l8()

  l17 = (): number => (this.l3() > 0 && this.l8() > 0 ? this.l11() : 0)

  l18 = (): number => Math.max(0, this.l16() - this.l17())

  l19 = (): number => this.info().rothIraNonqualifiedDistribution

  l20 = (): number => this.info().rothIraFirstHomeExpenses

  l21 = (): number => Math.max(0, this.l19() - this.l20())

  l22 = (): number => this.info().rothIraBasis

  l23 = (): number => Math.max(0, this.l21() - this.l22())

  l24 = (): number => this.info().rothIraConversionBasis

  l25a = (): number => Math.max(0, this.l23() - this.l24())

  l25b = (): number => this.info().rothIraQualifiedDisasterDistribution

  l25c = (): number => Math.max(0, this.l25a() - this.l25b())

  isNeeded = (): boolean =>
    this.l1() > 0 ||
    (this.l2() > 0 && (this.l7() > 0 || this.l8() > 0)) ||
    this.l8() > 0 ||
    this.l19() > 0

  taxableRothConversion = (): number | undefined =>
    this.l18() > 0 ? this.l18() : undefined

  taxableTraditionalDistribution = (): number | undefined =>
    this.l15c() > 0 ? this.l15c() : undefined

  taxableRothDistribution = (): number | undefined =>
    this.l25c() > 0 ? this.l25c() : undefined

  linkedIraIds = (): string[] =>
    Array.from(
      new Set([
        ...this.info().iraLinks.flatMap((link) => link.traditionalIraIds),
        ...this.info().iraLinks.map((link) => link.rothIraId)
      ])
    )

  fields = (): Field[] => [
    `${this.person.firstName} ${this.person.lastName}`,
    this.person.ssid,
    // The PDF has separate address fields before line 1.
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    this.l1(),
    this.l2(),
    this.l3(),
    this.l4(),
    this.l5(),
    this.l6(),
    this.l7(),
    this.l8(),
    this.l9(),
    0,
    Math.round(this.l10() * 1000)
      .toString()
      .padStart(3, '0'),
    this.l11(),
    this.l12(),
    this.l13(),
    this.l14(),
    this.l15a(),
    this.l15b(),
    this.l15c(),
    this.l16(),
    this.l17(),
    this.l18(),
    this.l19(),
    this.l20(),
    this.l21(),
    this.l22(),
    this.l23(),
    this.l24(),
    this.l25a(),
    this.l25b(),
    this.l25c(),
    undefined,
    false,
    ...new Array<Field>(5).fill(undefined)
  ]

  fillInstructions = (): FillInstructions => [
    text('topmostSubform[0].Page1[0].f1_01[0]', `${this.person.firstName} ${this.person.lastName}`),
    text('topmostSubform[0].Page1[0].f1_02[0]', this.person.ssid),
    text('topmostSubform[0].Page1[0].f1_09[0]', this.l1()),
    text('topmostSubform[0].Page1[0].f1_10[0]', this.l2()),
    text('topmostSubform[0].Page1[0].f1_11[0]', this.l3()),
    text('topmostSubform[0].Page1[0].f1_12[0]', this.l4()),
    text('topmostSubform[0].Page1[0].f1_13[0]', this.l5()),
    text('topmostSubform[0].Page1[0].f1_14[0]', this.l6()),
    text('topmostSubform[0].Page1[0].f1_15[0]', this.l7()),
    text('topmostSubform[0].Page1[0].f1_16[0]', this.l8()),
    text('topmostSubform[0].Page1[0].f1_17[0]', this.l9()),
    text('topmostSubform[0].Page1[0].f1_18[0]', 0),
    text(
      'topmostSubform[0].Page1[0].f1_19[0]',
      Math.round(this.l10() * 1000)
        .toString()
        .padStart(3, '0')
    ),
    text('topmostSubform[0].Page1[0].f1_20[0]', this.l11()),
    text('topmostSubform[0].Page1[0].f1_21[0]', this.l12()),
    text('topmostSubform[0].Page1[0].f1_22[0]', this.l13()),
    text('topmostSubform[0].Page1[0].f1_23[0]', this.l14()),
    text('topmostSubform[0].Page2[0].f2_01[0]', this.l15a()),
    text('topmostSubform[0].Page2[0].f2_02[0]', this.l15b()),
    text('topmostSubform[0].Page2[0].f2_03[0]', this.l15c()),
    text('topmostSubform[0].Page2[0].f2_04[0]', this.l16()),
    text('topmostSubform[0].Page2[0].f2_05[0]', this.l17()),
    text('topmostSubform[0].Page2[0].f2_06[0]', this.l18()),
    text('topmostSubform[0].Page2[0].f2_07[0]', this.l19()),
    text('topmostSubform[0].Page2[0].f2_08[0]', this.l20()),
    text('topmostSubform[0].Page2[0].f2_09[0]', this.l21()),
    text('topmostSubform[0].Page2[0].f2_10[0]', this.l22()),
    text('topmostSubform[0].Page2[0].f2_11[0]', this.l23()),
    text('topmostSubform[0].Page2[0].f2_12[0]', this.l24()),
    text('topmostSubform[0].Page2[0].f2_13[0]', this.l25a()),
    text('topmostSubform[0].Page2[0].f2_14[0]', this.l25b()),
    text('topmostSubform[0].Page2[0].f2_15[0]', this.l25c())
  ]
}
