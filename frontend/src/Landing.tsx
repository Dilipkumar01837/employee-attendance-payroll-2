import { useEffect, useRef } from 'react'
import type { PointerEvent } from 'react'
import { Link } from 'react-router-dom'
import { CalendarRange, Clock3, Wallet } from 'lucide-react'
import { Brand } from './ui'
import { Landscape } from './Landscape'
import './landing.css'

const stages = [
  { time: 'Morning', title: 'Morning: check in', copy: 'One tap starts the day. Hours add up on their own, and a missed check-out can be sent for correction.', icon: Clock3, label: 'Attendance', detail: 'View your daily work hours' },
  { time: 'Midday', title: 'Midday: plan time off', copy: 'See your leave balance, request the days you need and follow the approval.', icon: CalendarRange, label: 'Leave', detail: 'Request and track time off' },
  { time: 'Evening', title: 'Evening: check your pay', copy: 'Open your payslips whenever you need them. HR and admins prepare payroll in the same workspace.', icon: Wallet, label: 'Payroll', detail: 'View and download payslips' },
]
function tilt(e: PointerEvent<HTMLElement>) {
  if (e.pointerType !== 'mouse' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const r = e.currentTarget.getBoundingClientRect()
  e.currentTarget.style.setProperty('--rx', `${((e.clientY-r.top)/r.height-.5)*-8}deg`)
  e.currentTarget.style.setProperty('--ry', `${((e.clientX-r.left)/r.width-.5)*8}deg`)
}
export function Landing() {
  const canvas = useRef<HTMLDivElement>(null)
  useEffect(() => {
    document.title = 'WorkForce AI · Your whole workday'
    let cancelled = false
    let dispose: (() => void) | undefined
    window.scrollTo(0, 0)
    void import('./scene').then(({ mountScene }) => {
      if (!cancelled && canvas.current) dispose = mountScene(canvas.current)
    }).catch(() => { /* Static landscape remains visible. */ })
    return () => { cancelled = true; dispose?.() }
  }, [])
  return <main className="landing">
    <div className="landing-scenery" aria-hidden="true"><Landscape/><div ref={canvas} className="landing-canvas"/></div>
    <header className="landing-header"><Brand/><Link className="landing-signin" to="/login">Sign in</Link></header>
    <section className="landing-hero landing-screen">
      <div className="landing-intro">
        <h1>Your whole workday, in one place</h1>
        <p>Attendance, leave and payroll for employees, HR and admins.</p>
        <Link className="landing-cta" to="/login">Open your workspace</Link>
        <small>An academic project. All records are fictional.</small>
      </div>
    </section>
    {stages.map(({time,title,copy,icon: Icon,label,detail},i) => <section key={time} id={'workday-'+time.toLowerCase()} className={'landing-screen landing-stage stage-'+i}>
      <article className="landing-card" onPointerMove={tilt} onPointerLeave={e => {e.currentTarget.style.removeProperty('--rx');e.currentTarget.style.removeProperty('--ry')}}>
        <span className="landing-time">{time}</span><h2>{title}</h2><p>{copy}</p>
        <div className="landing-module"><span className="landing-icon"><Icon/></span><div><strong>{label}</strong><span>{detail}</span></div></div>
        {i===2 && <Link className="landing-cta" to="/login">Sign in to WorkForce AI</Link>}
      </article>
    </section>)}
  </main>
}
