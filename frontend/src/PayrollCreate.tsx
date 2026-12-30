import { useEffect, useState } from 'react'
import { api } from './liveApi'
import { money } from './domain'
import { ErrorLine, Modal, useApp } from './ui'

export function PayrollCreate({ close }: { close: (created?: boolean) => void }) {
  const { data, today, refresh } = useApp()
  const [person, setPerson] = useState('')
  const [month, setMonth] = useState(today.slice(0, 7))
  const [salary, setSalary] = useState({
    basic: '',
    housing: '0',
    allowance: '0',
    pension: '0',
    tax: '0',
  })
  const [preview, setPreview] = useState<{ gross: number; net: number } | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let active = true
    setPreview(null)
    setError('')
    const timer = setTimeout(() => {
      if (!salary.basic) return
      api<{ gross: number; net: number }>('/payroll/preview', 'POST', salary)
        .then((r) => {
          if (active) setPreview(r)
        })
        .catch((e) => {
          if (active) setError(e.message)
        })
    }, 300)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [salary])
  return (
    <Modal title="Generate payroll" close={close}>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          setError('')
          try {
            await api('/payroll', 'POST', { person, month, ...salary })
            await refresh?.()
            close(true)
          } catch (e) {
            setError((e as Error).message)
          } finally {
            setBusy(false)
          }
        }}
      >
        <label>
          Employee
          <select
            aria-label="Employee"
            required
            value={person}
            onChange={(e) => setPerson(e.target.value)}
          >
            <option value="">Select employee</option>
            {data.people
              .filter((p) => p.active)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.dept}
                </option>
              ))}
          </select>
        </label>
        <label>
          Salary month
          <input
            required
            type="month"
            max={today.slice(0, 7)}
            value={month}
            onChange={(e) => setMonth(e.target.value)}
          />
        </label>
        <div className="pair">
          {Object.entries({
            basic: 'Basic salary',
            housing: 'Housing allowance',
            allowance: 'Other allowances',
            pension: 'Provident fund',
            tax: 'Tax deductions',
          }).map(([key, label]) => (
            <label key={key}>
              {label}
              <input
                required
                type="number"
                min="0"
                max="100000000"
                step="0.01"
                value={salary[key as keyof typeof salary]}
                onChange={(e) => setSalary({ ...salary, [key]: e.target.value })}
              />
            </label>
          ))}
        </div>
        <p>Enter approved deduction amounts. No statutory rates are assumed.</p>
        {preview ? (
          <dl className="review">
            <div>
              <dt>Gross salary</dt>
              <dd>{money(preview.gross)}</dd>
            </div>
            <div>
              <dt>Net salary</dt>
              <dd>{money(preview.net)}</dd>
            </div>
          </dl>
        ) : (
          <p role="status">Enter valid amounts to preview the server calculation.</p>
        )}
        <ErrorLine text={error} />
        <button className="primary" disabled={busy || !preview}>
          {busy ? 'Generating…' : 'Generate payroll'}
        </button>
      </form>
    </Modal>
  )
}
