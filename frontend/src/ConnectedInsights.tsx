import { useEffect, useState } from 'react'
import { api } from './liveApi'
import type { InsightModule, AnalyticsSummary } from './insightsContract'
import { ErrorLine } from './ui'
export function ConnectedInsights({ module }: { module: InsightModule }) {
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
                  ? await api<{ report: string }>('/ai/report', 'POST')
                  : await api<{ draft: string }>('/ai/draft', 'POST', {
                      content_type: kind,
                      instructions: question,
                    })
            setResult(Object.values(r)[0])
          } catch (e) {
            setError((e as Error).message)
          } finally {
            setBusy(false)
          }
        }}
      >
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
        <button className="primary" disabled={busy}>
          {busy ? 'Working…' : module === 'reports' ? 'Generate report' : 'Submit'}
        </button>
      </form>
      <ErrorLine text={error} />
      {result && <div style={{ whiteSpace: 'pre-wrap' }}>{result}</div>}
    </section>
  )
}
