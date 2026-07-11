-- STROT initial schema. See the architecture doc (section D) for the full
-- rationale — an "offer" or "request" is one submission (a bundle), tagged
-- with multiple class/subject/material values via junction tables, not one
-- row per physical book.

CREATE TABLE reference_counters (
  entity_type TEXT NOT NULL,
  year INTEGER NOT NULL,
  last_number INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (entity_type, year)
);

CREATE TABLE consent_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entity_type TEXT NOT NULL,
  entity_id INTEGER NOT NULL,
  consent_text_version TEXT NOT NULL,
  consented_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE status_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entity_type TEXT NOT NULL,
  entity_id INTEGER NOT NULL,
  old_status TEXT,
  new_status TEXT NOT NULL,
  changed_by_admin_id INTEGER,
  changed_at TEXT NOT NULL DEFAULT (datetime('now')),
  note TEXT
);

-- ---- Offers ----

CREATE TABLE resource_offers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reference_number TEXT NOT NULL UNIQUE,
  giver_name TEXT NOT NULL,
  mobile_number TEXT NOT NULL,
  city TEXT NOT NULL,
  locality TEXT NOT NULL,
  quantity_range TEXT NOT NULL,
  condition TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'Submitted',
  consent_record_id INTEGER REFERENCES consent_records(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_offers_status ON resource_offers(status);
CREATE INDEX idx_offers_city ON resource_offers(city);

CREATE TABLE offer_material_types (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  offer_id INTEGER NOT NULL REFERENCES resource_offers(id),
  value TEXT NOT NULL
);
CREATE INDEX idx_offer_material_types_offer ON offer_material_types(offer_id);
CREATE INDEX idx_offer_material_types_value ON offer_material_types(value);

CREATE TABLE offer_classes_exams (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  offer_id INTEGER NOT NULL REFERENCES resource_offers(id),
  value TEXT NOT NULL
);
CREATE INDEX idx_offer_classes_exams_offer ON offer_classes_exams(offer_id);
CREATE INDEX idx_offer_classes_exams_value ON offer_classes_exams(value);

CREATE TABLE offer_subjects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  offer_id INTEGER NOT NULL REFERENCES resource_offers(id),
  value TEXT NOT NULL
);
CREATE INDEX idx_offer_subjects_offer ON offer_subjects(offer_id);
CREATE INDEX idx_offer_subjects_value ON offer_subjects(value);

CREATE TABLE resource_images (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  offer_id INTEGER NOT NULL REFERENCES resource_offers(id),
  r2_object_key TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  image_type TEXT NOT NULL DEFAULT 'additional', -- overview | title_page | additional
  moderation_status TEXT NOT NULL DEFAULT 'pending',
  uploaded_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_resource_images_offer ON resource_images(offer_id);

-- ---- Requests ----

CREATE TABLE resource_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reference_number TEXT NOT NULL UNIQUE,
  student_name TEXT NOT NULL,
  mobile_number TEXT NOT NULL,
  city TEXT NOT NULL,
  locality TEXT NOT NULL,
  school_name TEXT NOT NULL,
  current_class TEXT NOT NULL,
  stream TEXT,
  specific_requirement TEXT,
  teacher_name TEXT,
  teacher_contact TEXT,
  guardian_name TEXT,
  guardian_contact TEXT,
  status TEXT NOT NULL DEFAULT 'Submitted',
  verification_status TEXT NOT NULL DEFAULT 'Unverified',
  consent_record_id INTEGER REFERENCES consent_records(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_requests_status ON resource_requests(status);
CREATE INDEX idx_requests_city ON resource_requests(city);

CREATE TABLE request_preparing_for (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id INTEGER NOT NULL REFERENCES resource_requests(id),
  value TEXT NOT NULL
);
CREATE INDEX idx_request_preparing_for_request ON request_preparing_for(request_id);

CREATE TABLE request_subjects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id INTEGER NOT NULL REFERENCES resource_requests(id),
  value TEXT NOT NULL
);
CREATE INDEX idx_request_subjects_request ON request_subjects(request_id);

CREATE TABLE request_material_types (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id INTEGER NOT NULL REFERENCES resource_requests(id),
  value TEXT NOT NULL
);
CREATE INDEX idx_request_material_types_request ON request_material_types(request_id);

-- ---- Schools & volunteers ----

CREATE TABLE school_partners (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reference_number TEXT NOT NULL UNIQUE,
  school_name TEXT NOT NULL,
  city TEXT NOT NULL,
  locality TEXT NOT NULL,
  coordinator_name TEXT NOT NULL,
  coordinator_role TEXT,
  mobile_number TEXT NOT NULL,
  email TEXT,
  current_requirements_note TEXT,
  additional_note TEXT,
  status TEXT NOT NULL DEFAULT 'Submitted',
  consent_record_id INTEGER REFERENCES consent_records(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE school_participation_types (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  school_partner_id INTEGER NOT NULL REFERENCES school_partners(id),
  value TEXT NOT NULL
);
CREATE INDEX idx_school_participation_school ON school_participation_types(school_partner_id);

CREATE TABLE volunteers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reference_number TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  mobile_number TEXT NOT NULL,
  city TEXT NOT NULL,
  locality TEXT NOT NULL,
  availability TEXT NOT NULL,
  note TEXT,
  status TEXT NOT NULL DEFAULT 'Submitted',
  consent_record_id INTEGER REFERENCES consent_records(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE volunteer_contribution_areas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  volunteer_id INTEGER NOT NULL REFERENCES volunteers(id),
  value TEXT NOT NULL
);
CREATE INDEX idx_volunteer_contribution_volunteer ON volunteer_contribution_areas(volunteer_id);

-- ---- Matching & verification ----

CREATE TABLE matches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  offer_id INTEGER NOT NULL REFERENCES resource_offers(id),
  request_id INTEGER NOT NULL REFERENCES resource_requests(id),
  status TEXT NOT NULL DEFAULT 'Proposed',
  notes TEXT,
  created_by_admin_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_matches_offer ON matches(offer_id);
CREATE INDEX idx_matches_request ON matches(request_id);

CREATE TABLE verification_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id INTEGER NOT NULL REFERENCES resource_requests(id),
  method TEXT NOT NULL, -- school_coordinator | independent | handover
  school_partner_id INTEGER REFERENCES school_partners(id),
  verified_by TEXT,
  verification_status TEXT NOT NULL DEFAULT 'pending',
  verification_date TEXT,
  notes TEXT
);
CREATE INDEX idx_verification_request ON verification_records(request_id);

CREATE TABLE handover_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  match_id INTEGER NOT NULL REFERENCES matches(id),
  scheduled_at TEXT,
  completed_at TEXT,
  location_note TEXT,
  identity_checked INTEGER NOT NULL DEFAULT 0,
  document_type TEXT,
  checked_by TEXT,
  verification_date TEXT,
  notes TEXT
);
CREATE INDEX idx_handover_match ON handover_records(match_id);

-- ---- Admin ----

CREATE TABLE admin_users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_login_at TEXT
);
