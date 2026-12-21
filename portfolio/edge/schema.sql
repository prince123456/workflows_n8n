CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  service TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  company TEXT,
  phone TEXT,
  notes TEXT,
  start_utc TEXT NOT NULL,
  end_utc TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'confirmed',
  idem_key TEXT UNIQUE,
  created_utc TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS bookings_time ON bookings (status, start_utc, end_utc);
