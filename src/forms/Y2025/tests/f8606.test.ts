import { readFileSync } from 'fs'
import { PDFDocument } from 'pdf-lib'
import { FilingStatus, IraPlanType, PersonRole } from 'ustaxes/core/data'
import type { Form8606Info } from 'ustaxes/core/data'
import type { Ira } from 'ustaxes/core/data'
import { blankState } from 'ustaxes/redux/reducer'
import F1040 from '../irsForms/F1040'
import type { ValidatedInformation } from 'ustaxes/forms/F1040Base'
import { fillPdfFromFill } from 'ustaxes/core/pdfFiller/fillPdf'
import { editIRA } from 'ustaxes/redux/actions'
import {
  linkedIraAmounts,
  synchronizeLinkedIraAmounts
} from '../irsForms/iraConversion'

const ira = (extra: Partial<Ira> = {}): Ira => ({
  id: 'traditional',
  payer: 'Roth IRA custodian',
  personRole: PersonRole.PRIMARY,
  grossDistribution: 0,
  taxableAmount: 0,
  taxableAmountNotDetermined: false,
  totalDistribution: false,
  federalIncomeTaxWithheld: 0,
  planType: IraPlanType.IRA,
  contributions: 7000,
  rolloverContributions: 0,
  rothIraConversion: 0,
  recharacterizedContributions: 0,
  requiredMinimumDistributions: 0,
  lateContributions: 0,
  repayments: 0,
  ...extra
})

const makeReturn = (iras: Ira[]): F1040 =>
  new F1040(
    {
      ...blankState,
      individualRetirementArrangements: iras,
      taxPayer: {
        filingStatus: FilingStatus.S,
        primaryPerson: {
          firstName: 'Pat',
          lastName: 'Payer',
          ssid: '111111111',
          role: PersonRole.PRIMARY,
          isTaxpayerDependent: false,
          isBlind: false,
          dateOfBirth: new Date(1985, 5, 1),
          address: { address: '1 Main St', city: 'City', state: 'AL' }
        },
        dependents: []
      }
    } as ValidatedInformation,
    []
  )

describe('Form 8606', () => {
  it('supports a backdoor Roth IRA conversion with no taxable conversion', () => {
    const f1040 = makeReturn([
      ira({
        grossDistribution: 7000,
        taxableAmount: 7000
      }),
      ira({
        id: 'roth',
        planType: IraPlanType.RothIRA,
        grossDistribution: 0,
        rothIraConversion: 7000
      })
    ])
    f1040.info.form8606Info = [
      {
        personRole: PersonRole.PRIMARY,
        iraLinks: [
          {
            id: 'backdoor-2025',
            traditionalIraIds: ['traditional'],
            rothIraId: 'roth'
          }
        ],
        nondeductibleContributions: 7000,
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
    ]

    expect(f1040.f8606.l1()).toBe(7000)
    expect(f1040.f8606.l8()).toBe(7000)
    expect(f1040.f8606.l11()).toBe(7000)
    expect(f1040.f8606.l14()).toBe(0)
    expect(f1040.f8606.l18()).toBe(0)
    expect(f1040.l4b()).toBe(0)
    expect(f1040.f8606.fields()).toHaveLength(45)
  })

  it('uses the linked traditional IRA balance for the pro-rata calculation', () => {
    const f1040 = makeReturn([
      ira({
        grossDistribution: 7000,
        taxableAmount: 7000,
        rothIraConversion: 0
      }),
      ira({
        id: 'roth',
        planType: IraPlanType.RothIRA,
        grossDistribution: 0,
        rothIraConversion: 7000
      })
    ])
    f1040.info.form8606Info = [
      {
        personRole: PersonRole.PRIMARY,
        iraLinks: [
          {
            id: 'backdoor-2025',
            traditionalIraIds: ['traditional'],
            rothIraId: 'roth'
          }
        ],
        nondeductibleContributions: 7000,
        priorYearBasis: 0,
        contributionsMadeNextYear: 0,
        traditionalIraValue: 93000,
        traditionalIraDistributions: 0,
        rothIraBasis: 0,
        rothIraNonqualifiedDistribution: 0,
        rothIraFirstHomeExpenses: 0,
        rothIraConversionBasis: 0,
        rothIraQualifiedDisasterDistribution: 0,
        traditionalIraQualifiedDisasterDistribution: 0
      }
    ]

    expect(f1040.f8606.l10()).toBeCloseTo(0.07)
    expect(f1040.f8606.l11()).toBeCloseTo(490)
    expect(f1040.f8606.l18()).toBeCloseTo(6510)
    expect(f1040.l4b()).toBeCloseTo(6510)
  })

  it('aggregates multiple Traditional IRAs linked to one Roth IRA', () => {
    const accounts = [
      ira({
        contributions: 3500,
        grossDistribution: 3500
      }),
      ira({
        id: 'traditional-two',
        contributions: 3500,
        grossDistribution: 3600
      }),
      ira({
        id: 'roth',
        planType: IraPlanType.RothIRA,
        rothIraConversion: 7000
      })
    ]

    expect(
      linkedIraAmounts(accounts, [
        {
          id: 'link-1',
          traditionalIraIds: ['traditional', 'traditional-two'],
          rothIraId: 'roth'
        }
      ])
    ).toEqual({
      nondeductibleContributions: 7000,
      traditionalIraGrossDistributions: 7100,
      traditionalIraDistributions: 100,
      rothConversions: 7000
    })
  })

  it('refreshes linked amounts when IRA data changes but keeps manual adjustments', () => {
    const info: Form8606Info = {
      personRole: PersonRole.PRIMARY,
      iraLinks: [
        {
          id: 'backdoor-2025',
          traditionalIraIds: ['traditional'],
          rothIraId: 'roth'
        }
      ],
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
    const changedIras = [
      ira({ grossDistribution: 7000 }),
      ira({
        id: 'roth',
        planType: IraPlanType.RothIRA,
        rothIraConversion: 6800
      })
    ]

    const synchronizedInfo = synchronizeLinkedIraAmounts(info, changedIras)
    expect(synchronizedInfo.nondeductibleContributions).toBe(7000)
    expect(synchronizedInfo.traditionalIraDistributions).toBe(200)

    const manuallyAdjustedInfo = synchronizeLinkedIraAmounts(
      {
        ...synchronizedInfo,
        nondeductibleContributions: 5000,
        nondeductibleContributionsManuallyEdited: true,
        traditionalIraDistributions: 100,
        traditionalIraDistributionsManuallyEdited: true
      },
      [
        ira({ contributions: 8000, grossDistribution: 8000 }),
        ira({
          id: 'roth',
          planType: IraPlanType.RothIRA,
          rothIraConversion: 7500
        })
      ]
    )
    expect(manuallyAdjustedInfo.nondeductibleContributions).toBe(5000)
    expect(manuallyAdjustedInfo.traditionalIraDistributions).toBe(100)
  })

  it('calculates taxable Roth IRA distributions from basis inputs', () => {
    const f1040 = makeReturn([
      ira({
        planType: IraPlanType.RothIRA,
        grossDistribution: 10000,
        taxableAmount: 3000
      })
    ])
    f1040.info.form8606Info = [
      {
        personRole: PersonRole.PRIMARY,
        iraLinks: [
          {
            id: 'roth-distribution',
            traditionalIraIds: [],
            rothIraId: 'traditional'
          }
        ],
        nondeductibleContributions: 0,
        priorYearBasis: 0,
        contributionsMadeNextYear: 0,
        traditionalIraValue: 0,
        traditionalIraDistributions: 0,
        rothIraBasis: 4000,
        rothIraNonqualifiedDistribution: 10000,
        rothIraFirstHomeExpenses: 0,
        rothIraConversionBasis: 3000,
        rothIraQualifiedDisasterDistribution: 0,
        traditionalIraQualifiedDisasterDistribution: 0
      }
    ]

    expect(f1040.f8606.l23()).toBe(6000)
    expect(f1040.f8606.l25c()).toBe(3000)
    expect(f1040.l4b()).toBe(3000)
  })

  it('fills the official 2025 PDF fields by name', async () => {
    const f1040 = makeReturn([
      ira({
        grossDistribution: 7000,
        taxableAmount: 7000
      }),
      ira({
        id: 'roth',
        planType: IraPlanType.RothIRA,
        grossDistribution: 0,
        rothIraConversion: 7000
      })
    ])
    f1040.info.form8606Info = [
      {
        personRole: PersonRole.PRIMARY,
        iraLinks: [
          {
            id: 'backdoor-2025',
            traditionalIraIds: ['traditional'],
            rothIraId: 'roth'
          }
        ],
        nondeductibleContributions: 7000,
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
    ]
    const pdf = await PDFDocument.load(
      new Uint8Array(readFileSync('public/forms/Y2025/irs/f8606.pdf'))
    )

    expect(
      fillPdfFromFill(pdf, 'f8606', f1040.f8606, f1040.f8606.renderedFields())
        .warnings
    ).toEqual([])
    expect(
      pdf
        .getForm()
        .getTextField('topmostSubform[0].Page1[0].f1_09[0]')
        .getText()
    ).toBe('7000')
    expect(
      pdf
        .getForm()
        .getTextField('topmostSubform[0].Page2[0].f2_06[0]')
        .getText()
    ).toBe('0')
  })

  it('is not included when no 8606 activity exists', () => {
    const f1040 = makeReturn([])
    expect(f1040.schedules().some((form) => form.tag === 'f8606')).toBe(false)
  })

  it('accepts stable IRA ids for account links', () => {
    expect(() =>
      editIRA({ index: 0, value: ira({ id: 'linked-ira' }) })('Y2025')
    ).not.toThrow()
  })
})
