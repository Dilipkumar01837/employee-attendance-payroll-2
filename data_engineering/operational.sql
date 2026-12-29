CREATE SCHEMA IF NOT EXISTS workforce_operational;
CREATE TABLE IF NOT EXISTS workforce_operational.employees (
 id text PRIMARY KEY, name text NOT NULL, email text NOT NULL UNIQUE, dept text NOT NULL,
 title text NOT NULL, role text NOT NULL, joined text NOT NULL CHECK (joined ~ '^\d{4}-\d{2}-\d{2}$'), active boolean NOT NULL
);
CREATE TABLE IF NOT EXISTS workforce_operational.users (
 id text PRIMARY KEY, employee_id text NOT NULL UNIQUE REFERENCES workforce_operational.employees(id),
 email text NOT NULL UNIQUE, role text NOT NULL, active boolean NOT NULL
);
CREATE TABLE IF NOT EXISTS workforce_operational.attendance (
 record_id text PRIMARY KEY, person text NOT NULL REFERENCES workforce_operational.employees(id),
 date text NOT NULL CHECK (date ~ '^\d{4}-\d{2}-\d{2}$'), state text NOT NULL CHECK (state IN ('closed','ongoing','leave','absent')),
 start text, "end" text, working_hours numeric(5,2), UNIQUE(person,date),
 CHECK ((state='closed' AND start IS NOT NULL AND "end" IS NOT NULL AND working_hours IS NOT NULL)
 OR (state='ongoing' AND start IS NOT NULL AND "end" IS NULL AND working_hours IS NULL)
 OR (state IN ('leave','absent') AND start IS NULL AND "end" IS NULL AND working_hours IS NULL))
);
CREATE TABLE IF NOT EXISTS workforce_operational.leaves (
 id text PRIMARY KEY, person text NOT NULL REFERENCES workforce_operational.employees(id),
 "from" text NOT NULL CHECK ("from" ~ '^\d{4}-\d{2}-\d{2}$'), "to" text NOT NULL CHECK ("to" ~ '^\d{4}-\d{2}-\d{2}$' AND "to" >= "from"),
 kind text NOT NULL, reason text NOT NULL, status text NOT NULL CHECK (status IN ('Pending','Approved','Rejected','Cancelled'))
);
CREATE TABLE IF NOT EXISTS workforce_operational.payroll (
 id text PRIMARY KEY, person text NOT NULL REFERENCES workforce_operational.employees(id), month text NOT NULL CHECK (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
 basic bigint NOT NULL CHECK (basic >= 0), housing bigint NOT NULL CHECK (housing >= 0), allowance bigint NOT NULL CHECK (allowance >= 0),
 gross bigint NOT NULL CHECK (gross >= 0), pension bigint NOT NULL CHECK (pension >= 0), tax bigint NOT NULL CHECK (tax >= 0), net bigint NOT NULL CHECK (net >= 0),
 status text NOT NULL CHECK (status IN ('Draft','Reviewed','Approved')), UNIQUE(person,month),
 CHECK (gross = basic + housing + allowance), CHECK (net = gross - pension - tax)
);
CREATE TABLE IF NOT EXISTS workforce_operational.audit (
 id text PRIMARY KEY, actor_id text NOT NULL, action text NOT NULL, entity_type text NOT NULL, entity_id text NOT NULL, timestamp text NOT NULL
);
CREATE INDEX IF NOT EXISTS employees_dept_idx ON workforce_operational.employees(dept);
CREATE INDEX IF NOT EXISTS attendance_date_idx ON workforce_operational.attendance(date);
CREATE INDEX IF NOT EXISTS leaves_person_from_idx ON workforce_operational.leaves(person, "from");
CREATE INDEX IF NOT EXISTS payroll_month_idx ON workforce_operational.payroll(month);
CREATE INDEX IF NOT EXISTS audit_entity_idx ON workforce_operational.audit(entity_type, entity_id, timestamp);
