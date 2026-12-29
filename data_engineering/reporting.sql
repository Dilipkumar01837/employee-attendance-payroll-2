-- Dedicated development database. Source facts use whole synthetic INR.
CREATE SCHEMA IF NOT EXISTS workforce_reporting;
CREATE TABLE IF NOT EXISTS workforce_reporting.employees (
    id text PRIMARY KEY, dept text NOT NULL
);
CREATE TABLE IF NOT EXISTS workforce_reporting.attendance (
    record_id text PRIMARY KEY, person text NOT NULL REFERENCES workforce_reporting.employees(id),
    work_date date NOT NULL, state text NOT NULL CHECK (state IN ('closed','ongoing','leave','absent')),
    working_hours numeric(5,2), UNIQUE (person, work_date)
);
CREATE TABLE IF NOT EXISTS workforce_reporting.payroll (
    id text PRIMARY KEY, person text NOT NULL REFERENCES workforce_reporting.employees(id),
    month date NOT NULL CHECK (EXTRACT(DAY FROM month) = 1),
    basic bigint NOT NULL CHECK (basic >= 0), housing bigint NOT NULL CHECK (housing >= 0),
    allowance bigint NOT NULL CHECK (allowance >= 0), gross bigint NOT NULL CHECK (gross >= 0),
    pension bigint NOT NULL CHECK (pension >= 0), tax bigint NOT NULL CHECK (tax >= 0),
    net bigint NOT NULL CHECK (net >= 0), UNIQUE(person, month),
    CHECK (gross = basic + housing + allowance), CHECK (net = gross - pension - tax)
);
CREATE INDEX IF NOT EXISTS attendance_date_idx ON workforce_reporting.attendance(work_date);
CREATE INDEX IF NOT EXISTS payroll_month_idx ON workforce_reporting.payroll(month);
CREATE OR REPLACE VIEW workforce_reporting.attendance_monthly AS
SELECT e.dept, date_trunc('month', a.work_date)::date AS month, count(*) AS scheduled_days,
       count(*) FILTER (WHERE a.state IN ('closed','ongoing')) AS present_days,
       avg(a.working_hours) FILTER (WHERE a.state = 'closed') AS mean_hours
FROM workforce_reporting.attendance a JOIN workforce_reporting.employees e ON e.id = a.person
GROUP BY e.dept, date_trunc('month', a.work_date)::date;
CREATE OR REPLACE VIEW workforce_reporting.payroll_monthly AS
SELECT e.dept, p.month, count(*) AS employee_count, sum(p.gross) AS gross,
       sum(p.net) AS net, avg(p.net) AS average_net
FROM workforce_reporting.payroll p JOIN workforce_reporting.employees e ON e.id = p.person
GROUP BY e.dept, p.month;
CREATE OR REPLACE VIEW workforce_reporting.department_monthly AS
SELECT p.*, a.scheduled_days, a.present_days,
       a.present_days::numeric / NULLIF(a.scheduled_days, 0) AS attendance_rate, a.mean_hours
FROM workforce_reporting.payroll_monthly p LEFT JOIN workforce_reporting.attendance_monthly a
  ON a.dept = p.dept AND a.month = p.month;
