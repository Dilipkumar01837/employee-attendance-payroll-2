// Proposed UI seam for the FastAPI integration owner. No network requests run in demo mode.
import type { AxiosResponse } from 'axios'
import type { Person, Request, Shift, Slip, Decision } from './domain'

type Result<T> = Promise<AxiosResponse<T>>
type Page<T> = { items: T[]; total: number; page: number; pageSize: number }
type Filter = {
  page: number
  pageSize: number
  search?: string
  month?: string
  status?: string
  department?: string
  scope: 'me' | 'team'
}
type NewRequest<T> = T extends Request ? Omit<T, 'id' | 'person' | 'status'> : never
export interface WorkforceApi {
  login(input: { email: string; password: string }): Result<Person>
  me(): Result<Person>
  logout(): Result<void>
  employees(params: Filter): Result<Page<Person>>
  employee(id: string): Result<Person>
  createEmployee(input: Omit<Person, 'id' | 'role' | 'active'>): Result<Person>
  updateEmployee(id: string, changes: Partial<Omit<Person, 'id' | 'role'>>): Result<Person>
  attendance(params: Filter): Result<Page<Shift>>
  checkIn(): Result<Shift>
  checkOut(): Result<Shift>
  requests(params: Filter): Result<Page<Request>>
  request(input: NewRequest<Request>): Result<Request>
  decide(id: string, status: Exclude<Decision, 'Pending'>): Result<Request>
  payroll(params: Filter): Result<Page<Slip>>
  review(id: string, status: 'Reviewed' | 'Approved'): Result<Slip>
  payslip(id: string): Result<Blob>
}
