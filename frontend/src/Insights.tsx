import { NavLink, Link, Navigate } from 'react-router-dom'
import {
  ChartNoAxesCombined,
  FileText,
  MessageSquare,
  NotebookPen,
  Plug,
  ArrowLeft,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { Heading, useApp } from './ui'
import { canOpenInsight, insightRoutes } from './insightsContract'
import type { InsightModule } from './insightsContract'

const info = {
  assistant: {
    icon: MessageSquare,
    description: 'Employee questions about attendance, leave and HR policy.',
  },
  analytics: {
    icon: ChartNoAxesCombined,
    description: 'Workforce attendance and department summaries.',
  },
  reports: { icon: FileText, description: 'Draft reports based on authorized HR aggregates.' },
  drafts: {
    icon: NotebookPen,
    description: 'HR announcements and employee communications for human review.',
  },
}
const teamModules = ['analytics', 'reports', 'drafts'] as const

// The teammate's views can mount here via children after the integration owner
// supplies an authorized, scoped API client. Never mount the standalone App.
export function InsightSlot({ module, children }: { module: InsightModule; children?: ReactNode }) {
  const { user } = useApp()
  if (!canOpenInsight(user.role, module)) return <Navigate to="/" replace />
  const route = insightRoutes[module]
  const { icon: Icon, description } = info[module]
  return (
    <>
      <Heading title={route.title} detail={description} />
      {route.teamOnly && (
        <div className="insightTabs" role="navigation" aria-label="HR insights">
          {teamModules.map((key) => {
            const item = insightRoutes[key]
            const TabIcon = info[key].icon
            return (
              <NavLink key={key} to={item.path} end>
                <TabIcon size={18} aria-hidden="true" />
                {item.title}
              </NavLink>
            )
          })}
        </div>
      )}
      {children ?? (
        <section className="card insightPending" aria-labelledby="insight-status">
          <div className="insightMark">
            <Icon size={32} aria-hidden="true" />
          </div>
          <div>
            <span className="insightConnection">
              <Plug size={15} aria-hidden="true" /> Not connected
            </span>
            <h2 id="insight-status">
              Awaiting {module === 'assistant' ? 'AI assistant' : route.title.toLowerCase()} integration
            </h2>
            <p>
              The demo does not send employee data or requests to an AI service. This feature becomes
              available once the authorized backend is connected.
            </p>
            <Link className="secondary insightBack" to="/">
              <ArrowLeft size={17} aria-hidden="true" /> Back to overview
            </Link>
          </div>
        </section>
      )}
    </>
  )
}
