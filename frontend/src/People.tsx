import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Pencil, UserPlus, Archive, ArchiveRestore } from 'lucide-react'
import { canManage, dateLabel, demoUsers, validatePerson, nextDemoEmployeeId } from './domain'
import type { Person } from './domain'
import { departments } from './fixtures'
import {
  Avatar,
  Empty,
  ErrorLine,
  FormActions,
  Grid,
  Heading,
  Identity,
  Modal,
  SearchBox,
  Status,
  useApp,
} from './ui'

function Editor({ person, close }: { person?: Person; close: () => void }) {
  const { data, today, update } = useApp()
  const [error, setError] = useState('')
  const [p, set] = useState<Person>(
    person ?? {
      name: '',
      email: '',
      id: nextDemoEmployeeId(data.people),
      role: 'Employee',
      title: '',
      dept: departments[0],
      joined: today,
      active: true,
    },
  )
  const demoAccount = demoUsers.some((u) => u.id === p.id)
  return (
    <Modal title={person ? 'Edit employee' : 'Add employee'} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const draft = {
            ...p,
            name: p.name.trim(),
            title: p.title.trim(),
            email: p.email.trim().toLowerCase(),
          }
          const error = validatePerson(draft, data.people, today)
          if (error) return setError(error)
          update(
            {
              ...data,
              people: person
                ? data.people.map((x) => (x.id === p.id ? draft : x))
                : [draft, ...data.people],
            },
            person ? 'Employee updated' : 'Employee added',
          )
          close()
        }}
      >
        <label>
          Full name
          <input
            required
            maxLength={60}
            value={p.name}
            onChange={(e) => set({ ...p, name: e.target.value })}
          />
        </label>
        <label>
          Work email
          <input
            required
            maxLength={100}
            type="email"
            readOnly={demoAccount}
            value={p.email}
            onChange={(e) => set({ ...p, email: e.target.value })}
          />
        </label>
        <div className="pair">
          <label>
            Department
            <select value={p.dept} onChange={(e) => set({ ...p, dept: e.target.value })}>
              {departments.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </label>
          <label>
            Job title
            <input
              required
              maxLength={70}
              value={p.title}
              onChange={(e) => set({ ...p, title: e.target.value })}
            />
          </label>
        </div>
        <label>
          Joining date
          <input
            type="date"
            required
            max={today}
            value={p.joined}
            onChange={(e) => set({ ...p, joined: e.target.value })}
          />
        </label>
        <small>
          {demoAccount
            ? 'The sign-in email is fixed for demo accounts.'
            : 'Use fictional employee details. This creates a directory entry only.'}
        </small>
        <ErrorLine text={error} />
        <FormActions submit={person ? 'Save changes' : 'Add employee'} close={close} />
      </form>
    </Modal>
  )
}
export function People() {
  const { data } = useApp()
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const [dept, setDept] = useState('')
  const [status, setStatus] = useState('Active')
  const list = data.people.filter(
    (p) =>
      p.active === (status === 'Active') &&
      (!dept || dept === p.dept) &&
      [p.name, p.email, p.id, p.title].join(' ').toLowerCase().includes(query.trim().toLowerCase()),
  )
  return (
    <>
      <Heading title="Employees" detail="Manage your team’s records and profiles.">
        <button className="primary" onClick={() => setParams({ new: '1' })}>
          <UserPlus />
          Add employee
        </button>
      </Heading>
      <section className="card">
        <div className="filters">
          <SearchBox label="Search employees" value={query} onChange={setQuery} />
          <select aria-label="Department" value={dept} onChange={(e) => setDept(e.target.value)}>
            <option value="">All departments</option>
            {departments.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
          <select
            aria-label="Employee status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option>Active</option>
            <option>Archived</option>
          </select>
        </div>
        <Grid
          items={list}
          resetKey={JSON.stringify([query, dept, status, data.people.length])}
          id={(p) => p.id}
          headers={['Employee', 'Department', 'Job title', 'Access', 'Profile']}
          render={(p) => [
            <Link to={'/people/' + p.id}>
              <Identity person={p} />
            </Link>,
            p.dept,
            p.title,
            p.role,
            <Link className="link" to={'/people/' + p.id} aria-label={'View ' + p.name}>
              View <ChevronRight />
            </Link>,
          ]}
        />
      </section>
      {params.get('new') && (
        <Editor
          close={() => {
            setParams({}, { replace: true })
            setDept('')
            setQuery('')
            setStatus('Active')
          }}
        />
      )}
    </>
  )
}
export function Profile() {
  const { id } = useParams()
  const { user, data, update } = useApp()
  const [editing, edit] = useState(false)
  const [confirm, ask] = useState(false)
  const p = id ? data.people.find((p) => p.id === id) : user
  if (!p)
    return (
      <Empty>
        Employee not found.{' '}
        <Link className="link" to="/people">
          Back to employees
        </Link>
      </Empty>
    )
  const canEdit =
    canManage(user) && (user.role === 'Admin' || p.role === 'Employee' || p.id === user.id)
  const archive = p.active ? 'Archive' : 'Restore'
  return (
    <>
      {id && (
        <Link className="link back" to="/people">
          <ChevronLeft />
          All employees
        </Link>
      )}
      <Heading title={id ? 'Employee profile' : 'My profile'} detail="Employment and contact details.">
        {canEdit && (
          <button className="primary" onClick={() => edit(true)}>
            <Pencil />
            Edit employee
          </button>
        )}
      </Heading>
      <section className="card profile">
        <div className="row">
          <Avatar person={p} />
          <div>
            <h2>{p.name}</h2>
            <p>{p.title}</p>
          </div>
          <Status value={p.active ? 'Active' : 'Archived'} />
        </div>
        <dl>
          {[
            ['Employee ID', p.id],
            ['Work email', p.email],
            ['Department', p.dept],
            ['Workspace role', p.role],
            ['Joined', dateLabel(p.joined)],
            ['Office', 'Bengaluru, India'],
          ].map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        {canEdit && !demoUsers.some((u) => u.id === p.id) && (
          <button className="secondary" onClick={() => ask(true)}>
            {p.active ? <Archive /> : <ArchiveRestore />}
            {archive} employee
          </button>
        )}
      </section>
      {editing && <Editor person={p} close={() => edit(false)} />}
      {confirm && (
        <Modal title={archive + ' employee?'} close={() => ask(false)}>
          <p>
            {p.name} will be moved to the {p.active ? 'archived' : 'active'} directory. Attendance and
            payslip history will be retained.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              update(
                {
                  ...data,
                  people: data.people.map((x) => (x === p ? { ...x, active: !x.active } : x)),
                },
                'Directory updated',
              )
              ask(false)
            }}
          >
            <FormActions close={() => ask(false)} submit={archive} />
          </form>
        </Modal>
      )}
    </>
  )
}
