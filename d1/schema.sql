-- RBcars / Cloudflare D1 -- run in the D1 Console before deployment.
-- SQL contains no real customer data or passwords.
CREATE TABLE IF NOT EXISTS staff (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  role TEXT NOT NULL DEFAULT 'employee' CHECK(role IN ('owner','employee')),
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS service_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  make TEXT NOT NULL DEFAULT '',
  model TEXT NOT NULL DEFAULT '',
  registration TEXT NOT NULL DEFAULT '',
  vin TEXT NOT NULL DEFAULT '',
  inspection_date TEXT NOT NULL DEFAULT '',
  consent_sms INTEGER NOT NULL DEFAULT 0 CHECK(consent_sms IN (0,1)),
  notes TEXT NOT NULL DEFAULT '',
  created_by INTEGER REFERENCES staff(id),
  updated_by INTEGER REFERENCES staff(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_service_records_deleted_updated ON service_records(deleted_at,updated_at);
CREATE INDEX IF NOT EXISTS idx_service_records_registration ON service_records(registration);
CREATE INDEX IF NOT EXISTS idx_service_records_inspection ON service_records(inspection_date);

CREATE TABLE IF NOT EXISTS audit_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  staff_id INTEGER REFERENCES staff(id),
  action TEXT NOT NULL,
  record_id INTEGER,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_audit_events_record ON audit_events(record_id,created_at);

-- ONE-TIME manual owner enrollment: run separately after editing email.
-- INSERT INTO staff(full_name, email, role) VALUES ('Właściciel', 'MOJ-EMAIL@example.com', 'owner');
