import type { ChangeEvent, ReactElement } from 'react'
import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet'
import {
  Button,
  Card,
  CardActionArea,
  CardContent,
  Grid,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography
} from '@material-ui/core'
import CheckCircle from '@material-ui/icons/CheckCircle'
import RadioButtonUnchecked from '@material-ui/icons/RadioButtonUnchecked'
import { usePager } from 'ustaxes/components/pager'
import { Currency } from 'ustaxes/components/input'
import { useYearDispatch, useYearSelector } from 'ustaxes/redux/yearDispatch'
import type { Form8606Info, Ira, IraConversionLink } from 'ustaxes/core/data'
import {
  createIraId,
  FilingStatus,
  IraPlanType,
  IraPlanTypeTexts,
  PersonRole
} from 'ustaxes/core/data'
import type { TaxesState } from 'ustaxes/redux'
import { editIRA, saveForm8606Info } from 'ustaxes/redux/actions'
import {
  linkedIraAmounts,
  synchronizeLinkedIraAmounts
} from 'ustaxes/forms/Y2025/irsForms/iraConversion'

const emptyInfo = (personRole: Form8606Info['personRole']): Form8606Info => ({
  personRole,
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
})

type IraAccountKind = 'traditional' | 'roth'

interface PendingSelection {
  traditionalIraIds: string[]
  rothIraId?: string
}

interface IraAccountCardProps {
  ira: Ira
  kind: IraAccountKind
  recipient: string
  selected: boolean
  disabled: boolean
  linked: boolean
  onSelect: () => void
}

const IraAccountCard = ({
  ira,
  kind,
  recipient,
  selected,
  disabled,
  linked,
  onSelect
}: IraAccountCardProps): ReactElement => (
  <Card
    variant="outlined"
    style={{
      borderColor: selected ? '#3f51b5' : undefined,
      borderWidth: selected ? 2 : 1,
      opacity: disabled ? 0.55 : 1
    }}
  >
    <CardActionArea disabled={disabled} onClick={onSelect}>
      <CardContent style={{ padding: 12 }}>
        <Grid container justifyContent="space-between" alignItems="flex-start">
          <Grid item xs>
            <Typography variant="subtitle2">{ira.payer}</Typography>
            <Typography variant="caption" color="textSecondary">
              {recipient} - {IraPlanTypeTexts[ira.planType]}
            </Typography>
          </Grid>
          {linked ? (
            <Typography variant="caption" color="textSecondary">
              Linked
            </Typography>
          ) : selected ? (
            <CheckCircle color="primary" fontSize="small" />
          ) : (
            <RadioButtonUnchecked color="action" fontSize="small" />
          )}
        </Grid>
        <Grid container spacing={1}>
          <Grid item xs={6}>
            <Typography variant="caption" color="textSecondary">
              {kind === 'traditional'
                ? '5498 contributions'
                : '5498 conversion'}
            </Typography>
            <Typography variant="body2">
              <Currency
                value={
                  kind === 'traditional'
                    ? ira.contributions
                    : ira.rothIraConversion
                }
              />
            </Typography>
          </Grid>
          <Grid item xs={6}>
            <Typography variant="caption" color="textSecondary">
              {kind === 'traditional'
                ? '1099-R distribution'
                : '5498 contributions'}
            </Typography>
            <Typography variant="body2">
              <Currency
                value={
                  kind === 'traditional'
                    ? ira.grossDistribution
                    : ira.contributions
                }
              />
            </Typography>
          </Grid>
        </Grid>
      </CardContent>
    </CardActionArea>
  </Card>
)

const createLinkId = (): string =>
  `ira-link-${Date.now()}-${Math.random().toString(36).slice(2)}`

export default function RothConversions(): ReactElement {
  const dispatch = useYearDispatch()
  const { navButtons, onAdvance } = usePager()
  const information = useYearSelector((state: TaxesState) => state.information)
  const { individualRetirementArrangements: iras } = information
  const [pendingSelections, setPendingSelections] = useState<
    Partial<Record<Form8606Info['personRole'], PendingSelection>>
  >({})
  const roles: Form8606Info['personRole'][] = [PersonRole.PRIMARY]
  if (
    information.taxPayer.filingStatus === FilingStatus.MFJ &&
    information.taxPayer.spouse
  ) {
    roles.push(PersonRole.SPOUSE)
  }

  useEffect(() => {
    iras.forEach((ira, index) => {
      if (ira.id === undefined) {
        dispatch(
          editIRA({
            index,
            value: { ...ira, id: createIraId() }
          })
        )
      }
    })
  }, [dispatch, iras])

  useEffect(() => {
    information.form8606Info?.forEach((info) => {
      const synchronizedInfo = synchronizeLinkedIraAmounts(info, iras)
      if (
        synchronizedInfo.nondeductibleContributions !==
          info.nondeductibleContributions ||
        synchronizedInfo.traditionalIraDistributions !==
          info.traditionalIraDistributions
      ) {
        dispatch(saveForm8606Info(synchronizedInfo))
      }
    })
  }, [dispatch, information.form8606Info, iras])

  const getInfo = (role: Form8606Info['personRole']): Form8606Info => {
    const defaults = emptyInfo(role)
    const savedInfo = information.form8606Info?.find(
      (info) => info.personRole === role
    )
    return savedInfo === undefined ? defaults : { ...defaults, ...savedInfo }
  }

  const updateInfo = (
    role: Form8606Info['personRole'],
    changes: Partial<Form8606Info>
  ): void => {
    dispatch(saveForm8606Info({ ...getInfo(role), ...changes }))
  }

  const updateAmount =
    (
      role: Form8606Info['personRole'],
      field: Exclude<keyof Form8606Info, 'personRole' | 'iraLinks'>
    ) =>
    (event: ChangeEvent<HTMLInputElement>): void => {
      const amount = event.target.value === '' ? 0 : Number(event.target.value)
      const changes: Partial<Form8606Info> = { [field]: amount }
      if (field === 'nondeductibleContributions') {
        changes.nondeductibleContributionsManuallyEdited = true
      } else if (field === 'traditionalIraDistributions') {
        changes.traditionalIraDistributionsManuallyEdited = true
      }
      updateInfo(role, changes)
    }

  const selectionFor = (role: Form8606Info['personRole']): PendingSelection =>
    pendingSelections[role] ?? { traditionalIraIds: [] }

  const setSelection = (
    role: Form8606Info['personRole'],
    selection: PendingSelection
  ): void =>
    setPendingSelections((current) => ({ ...current, [role]: selection }))

  const updateLinkedAmounts = (
    role: Form8606Info['personRole'],
    links: IraConversionLink[]
  ): void => {
    const amounts = linkedIraAmounts(iras, links)
    updateInfo(role, {
      iraLinks: links,
      nondeductibleContributions: amounts.nondeductibleContributions,
      nondeductibleContributionsManuallyEdited: false,
      traditionalIraDistributions: amounts.traditionalIraDistributions,
      traditionalIraDistributionsManuallyEdited: false
    })
  }

  const linkSelection = (role: Form8606Info['personRole']): void => {
    const selection = selectionFor(role)
    if (selection.traditionalIraIds.length === 0 || !selection.rothIraId) return

    const info = getInfo(role)
    const nextLinks = [
      ...info.iraLinks,
      {
        id: createLinkId(),
        traditionalIraIds: selection.traditionalIraIds,
        rothIraId: selection.rothIraId
      }
    ]
    updateLinkedAmounts(role, nextLinks)
    setSelection(role, { traditionalIraIds: [] })
  }

  const unlink = (role: Form8606Info['personRole'], linkId: string): void => {
    updateLinkedAmounts(
      role,
      getInfo(role).iraLinks.filter((link) => link.id !== linkId)
    )
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        onAdvance()
      }}
    >
      <Helmet>
        <title>Roth Conversions | Savings Accounts | UsTaxes.org</title>
      </Helmet>
      <h2>Roth Conversions (Backdoor Roth IRA)</h2>
      <p>
        Select one or more Traditional IRA accounts and one Roth IRA account,
        then link them. Linked account contributions and conversions update Form
        8606 amounts automatically.
      </p>
      {roles.map((role) => {
        const info = getInfo(role)
        const selection = selectionFor(role)
        const person =
          role === PersonRole.PRIMARY
            ? information.taxPayer.primaryPerson
            : information.taxPayer.spouse
        const roleIras = iras.filter((ira) => ira.personRole === role)
        const traditionalIras = roleIras.filter(
          (ira) => ira.planType !== IraPlanType.RothIRA
        )
        const rothIras = roleIras.filter(
          (ira) => ira.planType === IraPlanType.RothIRA
        )
        const linkedTraditionalIds = new Set(
          info.iraLinks.flatMap((link) => link.traditionalIraIds)
        )
        const linkedRothIds = new Set(
          info.iraLinks.map((link) => link.rothIraId)
        )
        const roleLinkTotals = linkedIraAmounts(iras, info.iraLinks)

        const recipientName =
          person === undefined ? role : `${person.firstName} ${person.lastName}`

        const toggleTraditional = (iraId: string): void => {
          const current = selection.traditionalIraIds
          setSelection(role, {
            ...selection,
            traditionalIraIds: current.includes(iraId)
              ? current.filter((id) => id !== iraId)
              : [...current, iraId]
          })
        }

        return (
          <section key={role}>
            <h3>{person ? `${person.firstName} ${person.lastName}` : role}</h3>
            {roleIras.length === 0 ? (
              <p>Add the person&apos;s IRA accounts on the IRA page first.</p>
            ) : (
              <>
                <Grid container spacing={2}>
                  <Grid item xs={12} md={6}>
                    <Typography variant="subtitle1">
                      Traditional IRA accounts
                    </Typography>
                    <Typography variant="caption" color="textSecondary">
                      Select one or more source accounts.
                    </Typography>
                    <Grid container spacing={1}>
                      {traditionalIras.map((ira, index) => {
                        const iraId = ira.id
                        const linked =
                          iraId !== undefined && linkedTraditionalIds.has(iraId)
                        const selected =
                          iraId !== undefined &&
                          selection.traditionalIraIds.includes(iraId)
                        return (
                          <Grid item xs={12} key={iraId ?? index}>
                            <IraAccountCard
                              ira={ira}
                              kind="traditional"
                              recipient={recipientName}
                              selected={selected}
                              linked={linked}
                              disabled={linked || iraId === undefined}
                              onSelect={() => iraId && toggleTraditional(iraId)}
                            />
                          </Grid>
                        )
                      })}
                      {traditionalIras.length === 0 && (
                        <Grid item xs={12}>
                          <Typography variant="body2" color="textSecondary">
                            No Traditional IRA accounts have been entered.
                          </Typography>
                        </Grid>
                      )}
                    </Grid>
                  </Grid>
                  <Grid item xs={12} md={6}>
                    <Typography variant="subtitle1">
                      Roth IRA accounts
                    </Typography>
                    <Typography variant="caption" color="textSecondary">
                      Select one destination account.
                    </Typography>
                    <Grid container spacing={1}>
                      {rothIras.map((ira, index) => {
                        const iraId = ira.id
                        const linked =
                          iraId !== undefined && linkedRothIds.has(iraId)
                        const selected = selection.rothIraId === iraId
                        return (
                          <Grid item xs={12} key={iraId ?? index}>
                            <IraAccountCard
                              ira={ira}
                              kind="roth"
                              recipient={recipientName}
                              selected={selected}
                              linked={linked}
                              disabled={linked || iraId === undefined}
                              onSelect={() =>
                                iraId &&
                                setSelection(role, {
                                  ...selection,
                                  rothIraId: selected ? undefined : iraId
                                })
                              }
                            />
                          </Grid>
                        )
                      })}
                      {rothIras.length === 0 && (
                        <Grid item xs={12}>
                          <Typography variant="body2" color="textSecondary">
                            No Roth IRA accounts have been entered.
                          </Typography>
                        </Grid>
                      )}
                    </Grid>
                  </Grid>
                </Grid>

                {selection.traditionalIraIds.length > 0 &&
                  selection.rothIraId !== undefined && (
                    <Grid
                      container
                      alignItems="center"
                      spacing={2}
                      style={{ marginTop: 8, marginBottom: 16 }}
                    >
                      <Grid item>
                        <Button
                          color="primary"
                          variant="contained"
                          onClick={() => linkSelection(role)}
                        >
                          Link {selection.traditionalIraIds.length} Traditional
                          IRA
                          {selection.traditionalIraIds.length === 1
                            ? ''
                            : 's'}{' '}
                          to Roth IRA
                        </Button>
                      </Grid>
                      <Grid item>
                        <Typography variant="body2" color="textSecondary">
                          Selected traditional contributions:{' '}
                          <Currency
                            value={
                              linkedIraAmounts(iras, [
                                {
                                  id: 'selection-preview',
                                  traditionalIraIds:
                                    selection.traditionalIraIds,
                                  rothIraId: selection.rothIraId
                                }
                              ]).nondeductibleContributions
                            }
                          />
                        </Typography>
                      </Grid>
                    </Grid>
                  )}

                {info.iraLinks.length > 0 && (
                  <>
                    <Typography variant="subtitle1">Linked accounts</Typography>
                    <TableContainer component={Paper} variant="outlined">
                      <Table size="small">
                        <TableHead>
                          <TableRow>
                            <TableCell>Traditional IRA source(s)</TableCell>
                            <TableCell>Roth IRA destination</TableCell>
                            <TableCell align="right">Contributions</TableCell>
                            <TableCell align="right">Distributions</TableCell>
                            <TableCell />
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {info.iraLinks.map((link) => {
                            const linkTotals = linkedIraAmounts(iras, [link])
                            const traditionalNames = link.traditionalIraIds
                              .map(
                                (id) =>
                                  iras.find((ira) => ira.id === id)?.payer ??
                                  'Removed IRA account'
                              )
                              .join(', ')
                            const rothName =
                              iras.find((ira) => ira.id === link.rothIraId)
                                ?.payer ?? 'Removed IRA account'
                            return (
                              <TableRow key={link.id}>
                                <TableCell>{traditionalNames}</TableCell>
                                <TableCell>{rothName}</TableCell>
                                <TableCell align="right">
                                  <Currency
                                    value={
                                      linkTotals.nondeductibleContributions
                                    }
                                  />
                                </TableCell>
                                <TableCell align="right">
                                  <Currency
                                    value={
                                      roleLinkTotals.traditionalIraGrossDistributions
                                    }
                                  />
                                </TableCell>
                                <TableCell align="right">
                                  <Button
                                    size="small"
                                    color="secondary"
                                    onClick={() => unlink(role, link.id)}
                                  >
                                    Unlink
                                  </Button>
                                </TableCell>
                              </TableRow>
                            )
                          })}
                          <TableRow>
                            <TableCell colSpan={2}>
                              Form 8606 linked totals
                            </TableCell>
                            <TableCell align="right">
                              <Currency
                                value={
                                  roleLinkTotals.nondeductibleContributions
                                }
                              />
                            </TableCell>
                            <TableCell align="right">
                              <Currency
                                value={
                                  roleLinkTotals.traditionalIraGrossDistributions
                                }
                              />
                            </TableCell>

                            <TableCell />
                          </TableRow>
                        </TableBody>
                      </Table>
                    </TableContainer>
                  </>
                )}
              </>
            )}
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <TextField
                  type="number"
                  inputProps={{ min: 0, step: 'any' }}
                  label="Nondeductible traditional IRA contributions"
                  value={info.nondeductibleContributions || ''}
                  onChange={updateAmount(role, 'nondeductibleContributions')}
                  helperText="Auto-filled from linked Traditional IRA contributions; adjust if only part is nondeductible."
                  fullWidth
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  type="number"
                  inputProps={{ min: 0, step: 'any' }}
                  label="Qualified disaster distributions (traditional IRA)"
                  value={info.traditionalIraQualifiedDisasterDistribution || ''}
                  onChange={updateAmount(
                    role,
                    'traditionalIraQualifiedDisasterDistribution'
                  )}
                  fullWidth
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  type="number"
                  inputProps={{ min: 0, step: 'any' }}
                  label="Traditional IRA basis from prior years"
                  value={info.priorYearBasis || ''}
                  onChange={updateAmount(role, 'priorYearBasis')}
                  fullWidth
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  type="number"
                  inputProps={{ min: 0, step: 'any' }}
                  label="Contributions made Jan. 1-Apr. 15 next year"
                  value={info.contributionsMadeNextYear || ''}
                  onChange={updateAmount(role, 'contributionsMadeNextYear')}
                  fullWidth
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  type="number"
                  inputProps={{ min: 0, step: 'any' }}
                  label="Total traditional IRA value on Dec. 31"
                  value={info.traditionalIraValue || ''}
                  onChange={updateAmount(role, 'traditionalIraValue')}
                  fullWidth
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  type="number"
                  inputProps={{ min: 0, step: 'any' }}
                  label="Traditional IRA distributions excluding conversions"
                  value={info.traditionalIraDistributions || ''}
                  onChange={updateAmount(role, 'traditionalIraDistributions')}
                  helperText="Auto-filled from linked distributions less conversions. Adjust for other distributions; exclude rollovers, QCDs, HSA funding, returns, and recharacterizations."
                  fullWidth
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  type="number"
                  inputProps={{ min: 0, step: 'any' }}
                  label="Roth IRA contribution basis"
                  value={info.rothIraBasis || ''}
                  onChange={updateAmount(role, 'rothIraBasis')}
                  fullWidth
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  type="number"
                  inputProps={{ min: 0, step: 'any' }}
                  label="Nonqualified Roth IRA distributions"
                  value={info.rothIraNonqualifiedDistribution || ''}
                  onChange={updateAmount(
                    role,
                    'rothIraNonqualifiedDistribution'
                  )}
                  fullWidth
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  type="number"
                  inputProps={{ min: 0, step: 'any' }}
                  label="Qualified first-time homebuyer expenses"
                  value={info.rothIraFirstHomeExpenses || ''}
                  onChange={updateAmount(role, 'rothIraFirstHomeExpenses')}
                  fullWidth
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  type="number"
                  inputProps={{ min: 0, step: 'any' }}
                  label="Basis in Roth conversion/rollover amounts"
                  value={info.rothIraConversionBasis || ''}
                  onChange={updateAmount(role, 'rothIraConversionBasis')}
                  fullWidth
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  type="number"
                  inputProps={{ min: 0, step: 'any' }}
                  label="Qualified disaster distributions"
                  value={info.rothIraQualifiedDisasterDistribution || ''}
                  onChange={updateAmount(
                    role,
                    'rothIraQualifiedDisasterDistribution'
                  )}
                  fullWidth
                />
              </Grid>
            </Grid>
          </section>
        )
      })}
      {navButtons}
    </form>
  )
}
