import { useEffect, useState } from 'react'
import { api } from './liveApi'
import { money } from './domain'
import { ErrorLine, Grid, Heading, useApp } from './ui'

type Model = {
  version: string
  trained: string
  source: string
  split: string
  metrics: {
    payroll: { selected: string; test: Record<string, { MAE: number; RMSE: number; R2: number }> }
    attendance: { selected: string; [key: string]: unknown }
    clustering: { k: number; assignments: Record<string, number>; silhouette: Record<string, number> }
  }
}
type Dashboard = { history: { month: string; net: number }[]; model: Model; limitations: string }
type Forecast = {
  department: string
  forecast_period: string
  predicted_payroll: number
  model_version: string
  disclaimer: string
}
type Validation = {
  record_id: string
  predicted_class: string
  review_score: number
  human_review_recommended: boolean
  disclaimer?: string
  person?: string
  date?: string
}
export function ML() {
  const { data, today } = useApp()
  const [dept, setDept] = useState('Engineering'),
    [month, setMonth] = useState('')
  const [dashboard, setDashboard] = useState<Dashboard | null>(null),
    [forecast, setForecast] = useState<Forecast | null>(null)
  const [record, setRecord] = useState(''),
    [results, setResults] = useState<Validation[]>([])
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [offset, setOffset] = useState(0),
    [total, setTotal] = useState(0)
  useEffect(() => {
    let active = true
    setDashboard(null)
    setForecast(null)
    setResults([])
    setError('')
    setOffset(0)
    setTotal(0)
    api<Dashboard>('/ml/dashboard?dept=' + encodeURIComponent(dept))
      .then((r) => {
        if (active) {
          setDashboard(r)
          setMonth(r.history.filter((h) => h.month < today.slice(0, 7)).at(-1)?.month ?? '')
        }
      })
      .catch((e) => {
        if (active) setError(e.message)
      })
    return () => {
      active = false
    }
  }, [dept])
  const candidates = data.shifts.filter(
    (r) =>
      data.people.find((p) => p.id === r.person)?.dept === dept && (!month || r.date.startsWith(month)),
  )
  const max = Math.max(
    1,
    ...(dashboard?.history.map((h) => h.net) ?? []),
    forecast?.predicted_payroll ?? 0,
  )
  async function run(task: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await task()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  async function batch(start: number) {
    await run(async () => {
      const r = await api<{ items: Validation[]; total: number }>(
        '/ml/review-batch?offset=' + start,
        'POST',
        { dept, month },
      )
      setResults(r.items)
      setTotal(r.total)
      setOffset(start)
    })
  }
  return (
    <>
      <Heading
        title="ML predictions"
        detail="Advisory forecasts and attendance review using trained models."
      />
      <section className="card featureCard">
        <div className="pair">
          <label>
            Department
            <select aria-label="Department" value={dept} onChange={(e) => setDept(e.target.value)}>
              {[...new Set(data.people.map((p) => p.dept))].map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </label>
          <label>
            Last completed month
            <input
              type="month"
              disabled={!dashboard || busy}
              value={month}
              onChange={(e) => {
                setMonth(e.target.value)
                setForecast(null)
                setResults([])
                setTotal(0)
                setRecord('')
              }}
            />
          </label>
        </div>
        <ErrorLine text={error} />
        {!dashboard && !error && <p role="status">Loading model evaluation…</p>}
        <button
          className="primary"
          disabled={busy || !dashboard || !month}
          onClick={() =>
            run(async () => setForecast(await api<Forecast>('/ml/forecast', 'POST', { dept, month })))
          }
        >
          {busy ? 'Working…' : 'Forecast payroll'}
        </button>
        {forecast && (
          <div role="status">
            <h2>
              {forecast.forecast_period}: {money(forecast.predicted_payroll)}
            </h2>
            <p>
              {forecast.disclaimer} Model {forecast.model_version}.
            </p>
          </div>
        )}
        <h2>Approved payroll history</h2>
        {dashboard?.history.length ? (
          <div className="chart" role="img" aria-label="Approved monthly payroll totals">
            {dashboard.history.map((h) => (
              <div className="chartRow" key={h.month}>
                <span>{h.month}</span>
                <div className="barTrack">
                  <div style={{ width: (100 * h.net) / max + '%' }} />
                </div>
                <strong>{money(h.net)}</strong>
              </div>
            ))}
            {forecast && (
              <div className="chartRow prediction">
                <span>{forecast.forecast_period}</span>
                <div className="barTrack">
                  <div style={{ width: (100 * forecast.predicted_payroll) / max + '%' }} />
                </div>
                <strong>{money(forecast.predicted_payroll)} predicted</strong>
              </div>
            )}
          </div>
        ) : (
          <p>No approved payroll history for this department.</p>
        )}
      </section>
      <section className="card featureCard">
        <h2>Attendance validation</h2>
        <p>Each result is a suggestion for human review. A score is not a calibrated probability.</p>
        <label>
          Attendance record
          <select
            aria-label="Attendance record"
            value={record}
            onChange={(e) => setRecord(e.target.value)}
          >
            <option value="">Select a record</option>
            {candidates.map((r) => (
              <option key={r.record_id} value={r.record_id}>
                {r.date} · {data.people.find((p) => p.id === r.person)?.name} · {r.state}
              </option>
            ))}
          </select>
        </label>
        <div className="row wrap">
          <button
            className="primary"
            disabled={busy || !record}
            onClick={() =>
              run(async () => {
                setResults([
                  await api<Validation>('/ml/validate-record', 'POST', { record_id: record }),
                ])
                setTotal(0)
              })
            }
          >
            Validate record
          </button>
          <button
            className="secondary"
            disabled={busy || !dashboard || !month}
            onClick={() => batch(0)}
          >
            Review month records
          </button>
        </div>
        {results.length > 0 && (
          <>
            <p role="status">
              {results.filter((r) => r.human_review_recommended).length} of {results.length} evaluated
              records flagged for human review.
            </p>
            <Grid
              items={results}
              size={25}
              id={(r) => r.record_id}
              headers={['Record', 'Assessment', 'Review score']}
              render={(r) => [r.record_id, r.predicted_class, r.review_score.toFixed(3)]}
            />
          </>
        )}
        {total > 0 && (
          <div className="row wrap">
            <span>
              Records {offset + 1}–{Math.min(offset + 25, total)} of {total}
            </span>
            <button disabled={busy || offset === 0} onClick={() => batch(offset - 25)}>
              Previous batch
            </button>
            <button disabled={busy || offset + 25 >= total} onClick={() => batch(offset + 25)}>
              Next batch
            </button>
          </div>
        )}
      </section>
      {dashboard && (
        <section className="card featureCard">
          <h2>Model evaluation</h2>
          <p>
            Version {dashboard.model.version} · {dashboard.model.source} · Trained{' '}
            {new Date(dashboard.model.trained).toLocaleDateString()}
          </p>
          <p>{dashboard.model.split}</p>
          <p>{dashboard.limitations}</p>
          <h3>Payroll test metrics</h3>
          <Grid
            items={Object.entries(dashboard.model.metrics.payroll.test)}
            id={(r) => r[0]}
            headers={['Model', 'MAE (INR)', 'RMSE (INR)', 'R²']}
            render={([name, m]) => [name, m.MAE.toFixed(2), m.RMSE.toFixed(2), m.R2.toFixed(4)]}
          />
          <h3>Training department clusters</h3>
          <p>
            {dashboard.model.metrics.clustering.k} groups from the saved training evaluation. Group
            numbers are identifiers, not rankings.
          </p>
          <div className="clusterList">
            {Object.entries(dashboard.model.metrics.clustering.assignments).map(([d, group]) => (
              <div className="card" key={d}>
                <strong>{d}</strong>
                <span>Group {group + 1}</span>
              </div>
            ))}
          </div>
          <details>
            <summary>Attendance and clustering evaluation details</summary>
            <pre className="modelDetails">
              {JSON.stringify(
                {
                  attendance: dashboard.model.metrics.attendance,
                  silhouette: dashboard.model.metrics.clustering.silhouette,
                },
                null,
                2,
              )}
            </pre>
          </details>
        </section>
      )}
    </>
  )
}
