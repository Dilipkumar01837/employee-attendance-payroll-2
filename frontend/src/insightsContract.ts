// Frontend route and wire contracts; no model calls or analytics computation.
// Source: feature/genai-analytics, 59dff2a2d876f32a5f0b134c0eeea401d842b383.
import type { Role } from './domain'

export const insightRoutes = {
  assistant: { path: '/assistant', title: 'AI assistant', teamOnly: false },
  analytics: { path: '/insights', title: 'Analytics', teamOnly: true },
  reports: { path: '/insights/reports', title: 'Reports', teamOnly: true },
  drafts: { path: '/insights/drafts', title: 'Content drafts', teamOnly: true },
} as const

export type InsightModule = keyof typeof insightRoutes
export function canOpenInsight(role: Role, module: InsightModule) {
  return role === 'Admin' || role === 'HR' || (role === 'Employee' && !insightRoutes[module].teamOnly)
}

// The published summary endpoint accepts a dict and can return null for missing counts.
// This is NOT a trusted client-generated aggregate or a substitute for authorization.
export type AnalyticsSummary = {
  total_employees: number | null
  present_employees: number | null
  absent_employees: number | null
  on_leave: number | null
  attendance_percentage: number | null
  department_distribution: Record<string, number>
  leave_distribution: Record<string, number>
}

export interface GenAiContract {
  '/api/ai/chat': { request: { question: string; context?: string }; response: { response: string } }
  '/api/ai/report': { request: { data: Record<string, unknown> }; response: { report: string } }
  '/api/ai/draft': {
    request: { content_type: string; instructions: string }
    response: { draft: string }
  }
  '/api/analytics/summary': { request: Partial<AnalyticsSummary>; response: AnalyticsSummary }
}
