CREATE SCHEMA IF NOT EXISTS workforce_app;
CREATE TABLE workforce_app.departments (
 name text PRIMARY KEY CHECK(length(name) BETWEEN 2 AND 60), active boolean NOT NULL DEFAULT true,
 description text NOT NULL DEFAULT ''
);
CREATE TABLE workforce_app.employees (
 id text PRIMARY KEY, name text NOT NULL, email text NOT NULL,
 dept text NOT NULL REFERENCES workforce_app.departments(name), title text NOT NULL,
 joined date NOT NULL, role text NOT NULL CHECK(role IN ('Employee','HR','Admin')), active boolean NOT NULL
);
CREATE UNIQUE INDEX employee_email_unique ON workforce_app.employees(lower(email));
CREATE INDEX employee_department_idx ON workforce_app.employees(dept);
CREATE TABLE workforce_app.users (
 id text PRIMARY KEY, employee_id text UNIQUE NOT NULL REFERENCES workforce_app.employees(id),
 email text NOT NULL, role text NOT NULL CHECK(role IN ('Employee','HR','Admin')),
 active boolean NOT NULL, password_hash text NOT NULL
);
CREATE UNIQUE INDEX user_email_unique ON workforce_app.users(lower(email));
CREATE TABLE workforce_app.sessions (
 id text PRIMARY KEY, user_id text NOT NULL REFERENCES workforce_app.users(id), expires timestamptz NOT NULL
);
CREATE INDEX session_expiry_idx ON workforce_app.sessions(expires);
CREATE TABLE workforce_app.attendance (
 record_id text PRIMARY KEY, person text NOT NULL REFERENCES workforce_app.employees(id), work_date date NOT NULL,
 state text NOT NULL CHECK(state IN ('closed','ongoing','leave','absent')),
 start_time time, end_time time, working_hours numeric(5,2) CHECK(working_hours BETWEEN 0 AND 24),
 started_at timestamptz, ended_at timestamptz, UNIQUE(person,work_date),
 CHECK(state NOT IN ('leave','absent') OR (start_time IS NULL AND end_time IS NULL AND working_hours IS NULL))
);
CREATE INDEX attendance_date_idx ON workforce_app.attendance(work_date);
CREATE TABLE workforce_app.leave_requests (
 id text PRIMARY KEY, person text NOT NULL REFERENCES workforce_app.employees(id),
 kind text NOT NULL CHECK(kind IN ('Casual','Sick','Earned','Correction')),
 from_date date NOT NULL, to_date date NOT NULL, reason text NOT NULL,
 status text NOT NULL CHECK(status IN ('Pending','Approved','Rejected','Cancelled')), CHECK(to_date>=from_date)
);
CREATE INDEX leave_person_dates_idx ON workforce_app.leave_requests(person,from_date,to_date);
CREATE TABLE workforce_app.attendance_corrections (
 request_id text PRIMARY KEY REFERENCES workforce_app.leave_requests(id),
 start_time time NOT NULL, end_time time NOT NULL, CHECK(end_time>start_time)
);
CREATE TABLE workforce_app.payroll (
 id text PRIMARY KEY, person text NOT NULL REFERENCES workforce_app.employees(id),
 month date NOT NULL CHECK(extract(day FROM month)=1),
 basic numeric(14,2) NOT NULL CHECK(basic>=0), housing numeric(14,2) NOT NULL CHECK(housing>=0),
 allowance numeric(14,2) NOT NULL CHECK(allowance>=0), pension numeric(14,2) NOT NULL CHECK(pension>=0),
 tax numeric(14,2) NOT NULL CHECK(tax>=0), gross numeric(14,2) NOT NULL CHECK(gross>=0), net numeric(14,2) NOT NULL CHECK(net>=0),
 status text NOT NULL CHECK(status IN ('Draft','Reviewed','Approved')), UNIQUE(person,month),
 CHECK(gross=basic+housing+allowance), CHECK(net=gross-pension-tax)
);
CREATE INDEX payroll_month_idx ON workforce_app.payroll(month);
CREATE TABLE workforce_app.payslips (
 payroll_id text PRIMARY KEY REFERENCES workforce_app.payroll(id),
 issued_name text NOT NULL, issued_dept text NOT NULL, issued_title text NOT NULL
);
CREATE TABLE workforce_app.audit_logs (
 id text PRIMARY KEY, actor_id text NOT NULL REFERENCES workforce_app.employees(id),
 action text NOT NULL, entity_type text NOT NULL, entity_id text NOT NULL, timestamp timestamptz NOT NULL
);
CREATE INDEX audit_time_idx ON workforce_app.audit_logs(timestamp DESC);
CREATE TABLE workforce_app.reports (
 id text PRIMARY KEY, created_by text NOT NULL REFERENCES workforce_app.employees(id),
 created_at timestamptz NOT NULL, kind text NOT NULL, body text NOT NULL
);
CREATE INDEX reports_creator_idx ON workforce_app.reports(created_by,created_at DESC);
-- Same aggregate concepts as Varshini's reporting module, over authoritative app tables.
CREATE VIEW workforce_app.payroll_monthly AS
 SELECT e.dept,p.month,count(*) AS employee_count,sum(p.gross) AS gross,sum(p.net) AS net
 FROM workforce_app.payroll p JOIN workforce_app.employees e ON e.id=p.person
 WHERE p.status='Approved' GROUP BY e.dept,p.month;
CREATE VIEW workforce_app.attendance_monthly AS
 SELECT e.dept,date_trunc('month',a.work_date)::date AS month,count(*) AS observed_days,
 count(*) FILTER(WHERE a.state IN ('closed','ongoing')) AS present_days
 FROM workforce_app.attendance a JOIN workforce_app.employees e ON e.id=a.person
 GROUP BY e.dept,date_trunc('month',a.work_date)::date;
