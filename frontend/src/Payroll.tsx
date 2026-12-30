import { useState } from 'react'
import { PayrollCreate } from './PayrollCreate'
import { liveMode, downloadIssuedPayslip } from './liveApi'
import { Download, FileText } from 'lucide-react'
import {
  advanceSlip,
  canManage,
  money,
  monthLabel,
  visibleSlips,
  statementReady,
  statementDeductions,
} from './domain'
import { useDepartments } from './useDepartments'
import type { Person, Slip } from './domain'
import { ErrorLine, Grid, Heading, Identity, Modal, SearchBox, Status, Tabs, useApp } from './ui'

function breakdown(s: Slip): [string, number][] {
  if (s.breakdown === 'aggregate')
    return [
      ['Basic salary', s.basic],
      ['Total allowances', s.allowances],
      ['Gross earnings', s.gross],
      ['Total deductions', -s.deductions],
      ['Net pay', s.net],
    ]
  return [
    ['Basic salary', s.basic],
    ['Housing allowance', s.housing],
    ['Other allowances', s.allowance],
    ['Gross earnings', s.gross],
    ['Provident fund', -s.pension],
    ['Tax deduction', -s.tax],
    ['Net pay', s.net],
  ]
}
async function download(s: Slip, p: Pick<Person, 'id' | 'name' | 'dept' | 'title'>) {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib')
  const pdf = await PDFDocument.create()
  pdf.setTitle('Sample payslip ' + s.id)
  const page = pdf.addPage([595, 842])
  const normal = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const green = rgb(0.05, 0.36, 0.3)
  const dark = rgb(0.09, 0.18, 0.2)
  const text = (str: string, x: number, y: number, size = 13, strong = false, right = false) => {
    const font = strong ? bold : normal
    page.drawText(str, {
      x: right ? x - font.widthOfTextAtSize(str, size) : x,
      y,
      size,
      font,
      color: strong ? green : dark,
    })
  }
  text('WorkForce AI', 48, 773, 22, true)
  text('SAMPLE PAYSLIP', 547, 775, 12, true, true)
  text(monthLabel(s.month), 48, 698, 24, true)
  text(p.name + '  /  ' + p.id, 48, 661)
  text(p.dept + '  /  ' + p.title, 48, 638)
  text('Monthly statement', 48, 559, 14, true)
  text('Amount (INR)', 547, 559, 14, true, true)
  breakdown(s).forEach(([label, n], index) => {
    const y = 507 - index * 48
    page.drawLine({
      start: { x: 48, y: y + 29 },
      end: { x: 547, y: y + 29 },
      thickness: 0.7,
      color: rgb(0.82, 0.86, 0.85),
    })
    const highlight = label === 'Gross earnings' || label === 'Net pay'
    text(label, 48, y, 14, highlight)
    text(n.toLocaleString('en-IN', { minimumFractionDigits: 2 }), 547, y, 14, highlight, true)
  })
  text('Fictional demonstration data. This document is not proof of income.', 48, 74, 11)
  const url = URL.createObjectURL(
    new Blob([new Uint8Array(await pdf.save())], { type: 'application/pdf' }),
  )
  const a = document.createElement('a')
  a.href = url
  a.download = 'Sample-payslip-' + s.id + '.pdf'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
function payrollIdentity(s: Slip, current?: Person) {
  return {
    id: s.person,
    name: (s.breakdown === 'aggregate' ? s.issuedName : s.issuedTo?.name) ?? current?.name ?? s.person,
    dept: s.issuedTo?.dept ?? current?.dept ?? '',
    title: s.issuedTo?.title ?? current?.title ?? '',
  }
}
function Statement({ slip: s, close }: { slip: Slip; close: () => void }) {
  const { user, find, data, update } = useApp()
  const employee = payrollIdentity(s, find(s.person))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const ready = statementReady(s) && !!s.issuedTo
  const approved = s.status === 'Approved'
  const canAdvance =
    s.person !== user.id &&
    canManage(user) &&
    (s.status === 'Draft' || (s.status === 'Reviewed' && user.role === 'Admin'))
  return (
    <Modal title={monthLabel(s.month) + ' payslip'} close={close}>
      <div className="between">
        <Identity person={employee} />
        <Status value={s.status} />
      </div>
      <dl className="slip">
        {breakdown(s).map(([label, n]) => (
          <div key={label} className="between">
            <dt>{label}</dt>
            <dd>{money(n)}</dd>
          </div>
        ))}
      </dl>
      {s.breakdown === 'aggregate' && (
        <small>Combined allowances and deductions as supplied. No component split was provided.</small>
      )}
      <small>Fictional demo amounts in INR. No payment is issued.</small>
      {!s.issuedTo && (
        <p className="warning">
          Issued identity is missing. Available employee details are shown for reference.
        </p>
      )}
      {!statementReady(s) && (
        <p className="warning">
          Statement amounts do not reconcile with the supplied gross and net. Request a corrected
          statement.
        </p>
      )}
      <ErrorLine text={error} />
      <footer className="row">
        {!ready ? (
          <small>Review and download are unavailable until the statement is complete.</small>
        ) : approved ? (
          <button
            disabled={busy}
            className="primary"
            onClick={async () => {
              setBusy(true)
              try {
                if (liveMode) await downloadIssuedPayslip(s.id)
                else await download(s, employee)
              } catch {
                setError('PDF export failed. Please try again.')
              } finally {
                setBusy(false)
              }
            }}
          >
            <Download />
            {busy ? 'Preparing…' : 'Download PDF'}
          </button>
        ) : canAdvance ? (
          <button
            className="primary"
            onClick={() => {
              try {
                update(
                  advanceSlip(data, user, s.id),
                  s.status === 'Draft' ? 'Payslip reviewed' : 'Payslip approved',
                )
                close()
              } catch (e) {
                setError((e as Error).message)
              }
            }}
          >
            {s.status === 'Draft' ? 'Mark reviewed' : 'Approve payslip'}
          </button>
        ) : (
          <small>
            {s.person === user.id
              ? 'Another team member must review your payslip.'
              : 'Waiting for admin approval.'}
          </small>
        )}
      </footer>
    </Modal>
  )
}
export function Payroll() {
  const departments = useDepartments()
  const { user, data, find } = useApp()
  const [team, setTeam] = useState(canManage(user))
  const [month, setMonth] = useState('')
  const [status, setStatus] = useState('')
  const [query, setQuery] = useState('')
  const [department, setDepartment] = useState('')
  const [notice, setNotice] = useState('')
  const [creating, setCreating] = useState(false)
  const [slip, select] = useState<Slip | null>(null)
  const rows = visibleSlips(data, user).filter(
    (s) => team || (s.person === user.id && s.status === 'Approved'),
  )
  const filtered = rows.filter(
    (s) =>
      (!month || month === s.month) &&
      (!team ||
        ((!status || status === s.status) &&
          (!department || payrollIdentity(s, find(s.person)).dept === department) &&
          (payrollIdentity(s, find(s.person)).name + ' ' + s.person)
            .toLowerCase()
            .includes(query.trim().toLowerCase()))),
  )
  return (
    <>
      <Heading
        title="Payroll"
        detail={
          team
            ? 'Review sample monthly statements before approval.'
            : 'View and download your approved payslips.'
        }
      >
        {liveMode && canManage(user) && (
          <button className="primary" onClick={() => setCreating(true)}>
            Generate payroll
          </button>
        )}
      </Heading>
      {notice && <p role="status">{notice}</p>}
      {creating && (
        <PayrollCreate
          close={(created) => {
            setCreating(false)
            if (created) setNotice('Payroll generated as a draft.')
          }}
        />
      )}
      {canManage(user) && (
        <Tabs
          value={team ? 'Team payroll' : 'My payslips'}
          labels={['Team payroll', 'My payslips']}
          select={(v) => {
            setTeam(v === 'Team payroll')
            setMonth('')
            setStatus('')
            setQuery('')
            setDepartment('')
          }}
        />
      )}
      <section className="card">
        <div className="filters">
          {team ? (
            <SearchBox label="Search employees" value={query} onChange={setQuery} />
          ) : (
            <h2>My payslips</h2>
          )}
          <select value={month} aria-label="Payroll month" onChange={(e) => setMonth(e.target.value)}>
            <option value="">All months</option>
            {[...new Set(rows.map((s) => s.month))].map((m) => (
              <option key={m} value={m}>
                {monthLabel(m)}
              </option>
            ))}
          </select>
          {team && (
            <select
              aria-label="Payroll department"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
            >
              <option value="">All departments</option>
              {departments.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          )}
          {team && (
            <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">All statuses</option>
              <option>Draft</option>
              <option>Reviewed</option>
              <option>Approved</option>
            </select>
          )}
        </div>
        <Grid
          items={filtered}
          resetKey={query + month + team + status + department}
          id={(s) => s.id}
          headers={[
            ...(team ? ['Employee'] : []),
            'Pay period',
            'Gross pay',
            'Deductions',
            'Net pay',
            'Status',
            'Payslip',
          ]}
          render={(s) => [
            ...(team ? [<Identity person={payrollIdentity(s, find(s.person))} />] : []),
            monthLabel(s.month),
            money(s.gross),
            money(statementDeductions(s)),
            <strong>{money(s.net)}</strong>,
            <Status value={s.status} />,
            <button className="link" onClick={() => select(s)}>
              <FileText />
              View
            </button>,
          ]}
        />
      </section>
      {slip && <Statement slip={slip} close={() => select(null)} />}
    </>
  )
}
