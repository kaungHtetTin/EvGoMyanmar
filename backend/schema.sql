-- EV GO schema v1. Use the existing hPanel database. No global privileges required.
CREATE TABLE IF NOT EXISTS evgo_meta (
  id TINYINT UNSIGNED PRIMARY KEY,
  schema_version INT NOT NULL,
  revision BIGINT UNSIGNED NOT NULL,
  settings MEDIUMTEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS evgo_drivers (
  id INT UNSIGNED PRIMARY KEY, car_id INT UNSIGNED NULL, status VARCHAR(32) NOT NULL,
  details MEDIUMTEXT NOT NULL, INDEX (car_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS evgo_cars (
  id INT UNSIGNED PRIMARY KEY, details MEDIUMTEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS evgo_trips (
  id INT UNSIGNED PRIMARY KEY, driver_id INT UNSIGNED NOT NULL, car_id INT UNSIGNED NOT NULL,
  status VARCHAR(32) NOT NULL, departure DATE NOT NULL, batch_id INT UNSIGNED NULL,
  details MEDIUMTEXT NOT NULL, INDEX (driver_id,status), INDEX (departure,status), INDEX (batch_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS evgo_bookings (
  id INT UNSIGNED PRIMARY KEY, trip_id INT UNSIGNED NOT NULL, status VARCHAR(32) NOT NULL,
  contact VARCHAR(64) NOT NULL, details MEDIUMTEXT NOT NULL,
  INDEX (trip_id,status), INDEX (contact),
  FOREIGN KEY (trip_id) REFERENCES evgo_trips(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS evgo_riders (
  booking_id INT UNSIGNED NOT NULL, ordinal INT UNSIGNED NOT NULL, trip_id INT UNSIGNED NOT NULL,
  active_seat VARCHAR(12) NULL, link_token CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  paid BIGINT NOT NULL, cash BIGINT NOT NULL, details MEDIUMTEXT NOT NULL,
  PRIMARY KEY(booking_id,ordinal), UNIQUE (trip_id,active_seat), UNIQUE (link_token),
  FOREIGN KEY (booking_id) REFERENCES evgo_bookings(id) ON DELETE CASCADE,
  FOREIGN KEY (trip_id) REFERENCES evgo_trips(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS evgo_slips (
  id INT UNSIGNED PRIMARY KEY, booking_id INT UNSIGNED NOT NULL, amount BIGINT NOT NULL,
  status VARCHAR(32) NOT NULL, details MEDIUMTEXT NOT NULL, INDEX (booking_id,status),
  FOREIGN KEY (booking_id) REFERENCES evgo_bookings(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS evgo_proofs (
  slip_id INT UNSIGNED PRIMARY KEY, media_type VARCHAR(32) NOT NULL, content MEDIUMBLOB NOT NULL,
  FOREIGN KEY (slip_id) REFERENCES evgo_slips(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS evgo_batches (
  id INT UNSIGNED PRIMARY KEY, driver_id INT UNSIGNED NOT NULL,
  details MEDIUMTEXT NOT NULL, INDEX (driver_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS evgo_staff (
  id INT UNSIGNED PRIMARY KEY, details MEDIUMTEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS evgo_roles (
  id INT UNSIGNED PRIMARY KEY, details MEDIUMTEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS evgo_methods (
  id INT UNSIGNED PRIMARY KEY, details MEDIUMTEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS evgo_logs (
  id INT UNSIGNED PRIMARY KEY, details MEDIUMTEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS evgo_payouts (
  id INT UNSIGNED PRIMARY KEY, details MEDIUMTEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS evgo_issues (
  id INT UNSIGNED PRIMARY KEY, details MEDIUMTEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS evgo_promos (
  id INT UNSIGNED PRIMARY KEY, details MEDIUMTEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS evgo_announcements (
  id INT UNSIGNED PRIMARY KEY, details MEDIUMTEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS evgo_locations (
  trip_id INT UNSIGNED PRIMARY KEY, measured_ms BIGINT NOT NULL, fix TEXT NOT NULL,
  INDEX (measured_ms), FOREIGN KEY (trip_id) REFERENCES evgo_trips(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS evgo_accounts (
  id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  kind ENUM('office','driver','passenger') NOT NULL,
  subject_id INT UNSIGNED NULL,
  display_name VARCHAR(100) NOT NULL,
  phone VARCHAR(20) NULL, email VARCHAR(190) NULL,
  emergency VARCHAR(40) NOT NULL DEFAULT '',
  password_hash VARCHAR(200) CHARACTER SET ascii NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  must_change BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (kind,phone), UNIQUE (kind,email), UNIQUE (kind,subject_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS evgo_sessions (
  digest BINARY(32) PRIMARY KEY, account_id INT UNSIGNED NOT NULL,
  expires_ms BIGINT NOT NULL, INDEX (expires_ms),
  FOREIGN KEY (account_id) REFERENCES evgo_accounts(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS evgo_auth_limits (
  bucket BINARY(32) PRIMARY KEY, attempts INT UNSIGNED NOT NULL, until_ms BIGINT NOT NULL,
  INDEX (until_ms)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS evgo_file_key (
  id TINYINT UNSIGNED PRIMARY KEY,
  fingerprint BINARY(32) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS evgo_files (
  file_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  category VARCHAR(32) CHARACTER SET ascii NOT NULL,
  owner_id INT UNSIGNED NOT NULL,
  uploader INT UNSIGNED NULL,
  created_ms BIGINT NOT NULL,
  byte_count INT UNSIGNED NOT NULL,
  review_status VARCHAR(20) NOT NULL DEFAULT 'Pending',
  reviewed_by INT UNSIGNED NULL,
  reviewed_ms BIGINT NULL,
  review_note VARCHAR(300) NOT NULL DEFAULT '',
  iv BINARY(12) NOT NULL,
  auth_tag BINARY(16) NOT NULL,
  ciphertext MEDIUMBLOB NOT NULL,
  UNIQUE (category,owner_id),
  INDEX (review_status,created_ms),
  INDEX evgo_file_page(created_ms,file_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Each account has its own feed. Read receipts never change a booking revision.
CREATE TABLE IF NOT EXISTS evgo_inboxes (
  account_id INT UNSIGNED PRIMARY KEY, version BIGINT UNSIGNED NOT NULL DEFAULT 1,
  FOREIGN KEY (account_id) REFERENCES evgo_accounts(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS evgo_notifications (
  id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  account_id INT UNSIGNED NOT NULL, screen VARCHAR(24) NOT NULL,
  topic VARCHAR(24) NOT NULL, event_code VARCHAR(48) NOT NULL,
  trip_id INT UNSIGNED NULL, booking_id INT UNSIGNED NULL,
  details TEXT NOT NULL, created_ms BIGINT NOT NULL, read_ms BIGINT NULL,
  INDEX (account_id,id), INDEX (account_id,read_ms,screen), INDEX (account_id,booking_id),
  FOREIGN KEY (account_id) REFERENCES evgo_accounts(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- A pending change wakes a subscribed browser after the business transaction commits.
CREATE TABLE IF NOT EXISTS evgo_push (
  endpoint_hash BINARY(32) PRIMARY KEY, session_digest BINARY(32) NOT NULL,
  account_id INT UNSIGNED NOT NULL, subscription TEXT NOT NULL,
  pending_ms BIGINT NULL, next_ms BIGINT NOT NULL DEFAULT 0, attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  INDEX (account_id), INDEX (pending_ms,next_ms),
  FOREIGN KEY (session_digest) REFERENCES evgo_sessions(digest) ON DELETE CASCADE,
  FOREIGN KEY (account_id) REFERENCES evgo_accounts(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS evgo_payment_claims (
  claim_type VARCHAR(16) CHARACTER SET ascii NOT NULL,
  fingerprint BINARY(32) NOT NULL,
  slip_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (claim_type, fingerprint),
  KEY claim_owner (slip_id)
) ENGINE=InnoDB;

-- Command receipts commit with the booking or payment and hold no raw passenger data.
CREATE TABLE IF NOT EXISTS evgo_command_receipts (
  account_id INT UNSIGNED NOT NULL,
  request_id VARCHAR(96) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  payload_hash BINARY(32) NOT NULL,
  result_id INT UNSIGNED NULL,
  created_ms BIGINT NOT NULL,
  PRIMARY KEY (account_id, request_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS evgo_temporary_access (
  account_id INT UNSIGNED PRIMARY KEY,
  expires_ms BIGINT NOT NULL,
  FOREIGN KEY (account_id) REFERENCES evgo_accounts(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS evgo_expenses (
  id INT UNSIGNED PRIMARY KEY, details MEDIUMTEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Bounded revision journal. No customer fields or proof data.
CREATE TABLE IF NOT EXISTS evgo_changes (
  revision BIGINT UNSIGNED PRIMARY KEY,
  touched MEDIUMTEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
