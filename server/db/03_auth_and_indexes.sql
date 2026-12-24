-- =============================================================================
-- 03. USERS, RBAC & COMPOSITE/PARTIAL INDEXES MIGRATION
-- Adds persistent user accounts for JWT + RBAC auth and high-frequency indexes.
-- =============================================================================

DO $$ BEGIN
    CREATE TYPE user_role_enum AS ENUM (
        'USER',
        'THEATRE_ADMIN',
        'SYSTEM_ADMIN'
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS users (
    user_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    name VARCHAR(255) NOT NULL,
    role user_role_enum NOT NULL DEFAULT 'USER',
    city VARCHAR(100) DEFAULT 'Metropolis',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uk_users_email UNIQUE (email)
);

CREATE INDEX IF NOT EXISTS idx_users_role ON users (role);

DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
CREATE TRIGGER trg_users_updated_at
BEFORE UPDATE ON users
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Composite index for high-frequency showtime lookups per screen
CREATE INDEX IF NOT EXISTS idx_shows_screen_start_time
ON shows (screen_id, start_time);

-- Partial index for active/confirmed booking lookups
CREATE INDEX IF NOT EXISTS idx_bookings_confirmed_show
ON bookings (show_id, status)
WHERE status = 'CONFIRMED';
