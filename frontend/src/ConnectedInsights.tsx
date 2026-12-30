import { useEffect, useState } from 'react'
import { api } from './liveApi'
import type { InsightModule, AnalyticsSummary } from './insightsContract'
import { ErrorLine, useApp } from './ui'
export function ConnectedInsights({ module }: { module: InsightModule }) {
  const { data } = useApp()
  const [reportKind, setReportKind] = useState('attendance')
  const [dept, setDept] = useState('All departments')
  const [month, setMonth] = useState('')
  const peopleById = new Map(data.people.map((person) => [person.id, person]))
  const eligibleMonths = Object.entries(
    data.slips.reduce<Record<string, number>>((counts, slip) => {
      if (slip.status === 'Approved' && (dept === 'All departments' || peopleById.get(slip.person)?.dept === dept))
        counts[slip.month] = (counts[slip.month] ?? 0) + 1
      return counts
    }, {}),
  ).filter(([, count]) => count >= 3).map(([value]) => value).sort().reverse()
  const selectedMonth = eligibleMonths.includes(month) ? month : (eligibleMonths[0] ?? '')
  const [saved, setSaved] = useState<{ id: string; created_at: string; kind: string }[]>([])
  useEffect(() => {
    if (module === 'reports')
      api<typeof saved>('/reports')
        .then(setSaved)
        .catch((e) => setError(e.message))
  }, [module])
  function download(text: string) {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'workforce-draft.txt'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const [question, setQuestion] = useState('')
  const [kind, setKind] = useState('Announcement')
  const [result, setResult] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [summary, setSummary] = useState<
    (AnalyticsSummary & { date: string; unobserved: number }) | null
  >(null)
  const [day, setDay] = useState('')
  useEffect(() => {
    if (module !== 'analytics') return
    let active = true
    setSummary(null)
    setError('')
    api<AnalyticsSummary & { date: string; unobserved: number }>(
      '/analytics/summary' + (day ? '?day=' + day : ''),
    )
      .then((r) => {
        if (active) setSummary(r)
      })
      .catch((e) => {
        if (active) setError(e.message)
      })
    return () => {
      active = false
    }
  }, [module, day])
  if (module === 'analytics')
    return (
      <section className="card" style={{ padding: 24 }}>
        <label>
          Reporting date
          <input type="date" value={day} onChange={(e) => setDay(e.target.value)} />
        </label>
        <ErrorLine text={error} />
        {summary ? (
          <>
            <h2>Authorized attendance summary · {summary.date}</h2>
            <dl className="review">
              {[
                ['Employees', summary.total_employees],
                ['Present', summary.present_employees],
                ['Absent', summary.absent_employees],
                ['On leave', summary.on_leave],
                ['No observation', summary.unobserved],
                ['Observed attendance rate (%)', summary.attendance_percentage],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v ?? '—'}</dd>
                </div>
              ))}
            </dl>
            <h3>Department distribution</h3>
            {Object.entries(summary.department_distribution).map(([k, v]) => (
              <p key={k}>
                {k}: {v}
              </p>
            ))}
          </>
        ) : !error ? (
          <p>Loading authorized summary…</p>
        ) : null}
      </section>
    )
  return (
    <section className="card" style={{ padding: 24 }}>
      <p>
        AI responses are drafts. Use fictional, non-sensitive inputs only. Human review is required.
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          setError('')
          setResult('')
          try {
            const r =
              module === 'assistant'
                ? await api<{ response: string }>('/ai/chat', 'POST', { question })
                : module === 'reports'
                  ? reportKind === 'payroll'
                    ? await api<{ report: string }>('/ai/payroll-summary', 'POST', { dept, month: selectedMonth })
                    : await api<{ report: string }>('/ai/report', 'POST')
                  : await api<{ draft: string }>('/ai/draft', 'POST', {
                      content_type: kind,
                      instructions: question,
                    })
            setResult(Object.values(r)[0])
            if (module === 'reports') setSaved(await api<typeof saved>('/reports'))
          } catch (e) {
            setError((e as Error).message)
          } finally {
            setBusy(false)
          }
        }}
      >
        {module === 'reports' && (
          <>
            <label>
              Report type
              <select
                aria-label="Report type"
                value={reportKind}
                onChange={(e) => setReportKind(e.target.value)}
              >
                <option value="attendance">Attendance summary</option>
                <option value="payroll">Payroll explanation</option>
              </select>
            </label>
            {reportKind === 'payroll' && (
              <div className="pair">
                <label>
                  Department
                  <select
                    aria-label="Department"
                    value={dept}
                    onChange={(e) => setDept(e.target.value)}
                  >
                    <option>All departments</option>
                    {[...new Set(data.people.map((p) => p.dept))].map((d) => (
                      <option key={d}>{d}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Approved payroll month
                  <select
                    required
                    value={selectedMonth}
                    onChange={(e) => setMonth(e.target.value)}
                  >
                    {eligibleMonths.length === 0 && <option value="">No eligible months</option>}
                    {eligibleMonths.map((value) => <option key={value} value={value}>{value}</option>)}
                  </select>
                </label>
              </div>
            )}
            {reportKind === 'payroll' && <small>
              {selectedMonth
                ? 'Only months with at least three approved statements are shown.'
                : 'This department needs at least three approved statements in one month.'}
            </small>}
          </>
        )}
        {module === 'drafts' && (
          <label>
            Content type
            <input value={kind} maxLength={100} onChange={(e) => setKind(e.target.value)} required />
          </label>
        )}
        {module !== 'reports' && (
          <label>
            {module === 'assistant' ? 'Question' : 'Instructions'}
            <textarea
              maxLength={2000}
              required
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
            />
          </label>
        )}
        <button className="primary" disabled={busy || (module === 'reports' && reportKind === 'payroll' && !selectedMonth)}>
          {busy ? 'Working…' : module === 'reports' ? 'Generate report' : 'Submit'}
        </button>
      </form>
      <ErrorLine text={error} />
      {result && (
        <>
          <div style={{ whiteSpace: 'pre-wrap' }}>{result}</div>
          <button className="secondary" onClick={() => download(result)}>
            Download draft
          </button>
        </>
      )}
      {module === 'reports' && (
        <>
          <h2>Saved reports</h2>
          {saved.length === 0 ? (
            <p>No saved reports yet.</p>
          ) : (
            saved.map((r) => (
              <p key={r.id}>
                {new Date(r.created_at).toLocaleString()} ? {r.kind}{' '}
                <button
                  className="link"
                  onClick={async () => {
                    try {
                      download(await api<string>('/reports/' + encodeURIComponent(r.id) + '/download'))
                    } catch (e) {
                      setError((e as Error).message)
                    }
                  }}
                >
                  Download report
                </button>
              </p>
            ))
          )}
        </>
      )}
    </section>
  )
}
