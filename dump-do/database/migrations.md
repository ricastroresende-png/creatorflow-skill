# Database Migrations - Dump.do

## Migration Strategy

### Development
```bash
npm run db:push
```
Drizzle will auto-generate and apply migrations based on schema changes.

### Production (Neon PostgreSQL)

```bash
npm run db:generate  # Generate migration SQL
npm run db:migrate   # Apply to production
```

## Initial Migration

### 1. Create Tables

```sql
-- Users table
CREATE TABLE users (
  id VARCHAR(255) PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  first_name VARCHAR(255),
  last_name VARCHAR(255),
  profile_image_url VARCHAR(512),
  stripe_customer_id VARCHAR(255) UNIQUE,
  subscription_status VARCHAR(50),
  subscription_price_id VARCHAR(255),
  current_period_end TIMESTAMP,
  trial_ends_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMP DEFAULT NOW() NOT NULL
);

-- Dumps table
CREATE TABLE dumps (
  id SERIAL PRIMARY KEY,
  user_id VARCHAR(255) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  energy_level VARCHAR(10) NOT NULL,
  processed_action TEXT,
  action_path VARCHAR(20),
  duration INTEGER,
  completed BOOLEAN DEFAULT FALSE NOT NULL,
  safety_flagged BOOLEAN DEFAULT FALSE NOT NULL,
  deleted_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMP DEFAULT NOW() NOT NULL
);

-- Sessions table (express-session)
CREATE TABLE sessions (
  sid VARCHAR(255) PRIMARY KEY,
  sess JSON NOT NULL,
  expire TIMESTAMP NOT NULL
);

-- Stripe events table (webhook idempotency)
CREATE TABLE stripe_events (
  id VARCHAR(255) PRIMARY KEY,
  type VARCHAR(100) NOT NULL,
  data JSON NOT NULL,
  processed_at TIMESTAMP DEFAULT NOW() NOT NULL
);
```

### 2. Create Indexes

```sql
-- Users indexes
CREATE INDEX users_stripe_customer_idx ON users(stripe_customer_id);

-- Dumps indexes (CRITICAL for performance)
CREATE INDEX dumps_user_created_idx ON dumps(user_id, created_at DESC);
CREATE INDEX dumps_user_active_idx ON dumps(user_id, deleted_at);

-- Sessions indexes (for cleanup job)
CREATE INDEX sessions_expire_idx ON sessions(expire);

-- Stripe events indexes
CREATE INDEX stripe_events_type_idx ON stripe_events(type);
CREATE INDEX stripe_events_processed_idx ON stripe_events(processed_at);
```

### 3. Add Triggers (Optional but recommended)

```sql
-- Auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_dumps_updated_at
  BEFORE UPDATE ON dumps
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
```

## Migration from Existing System

If you have existing data without the new fields:

```sql
-- Add new columns to existing users table
ALTER TABLE users
  ADD COLUMN current_period_end TIMESTAMP,
  ADD COLUMN trial_ends_at TIMESTAMP;

-- Add deleted_at to dumps
ALTER TABLE dumps
  ADD COLUMN deleted_at TIMESTAMP;

-- Create new indexes
CREATE INDEX dumps_user_created_idx ON dumps(user_id, created_at DESC);
CREATE INDEX dumps_user_active_idx ON dumps(user_id, deleted_at);

-- Create stripe_events table
CREATE TABLE stripe_events (
  id VARCHAR(255) PRIMARY KEY,
  type VARCHAR(100) NOT NULL,
  data JSON NOT NULL,
  processed_at TIMESTAMP DEFAULT NOW() NOT NULL
);

CREATE INDEX stripe_events_type_idx ON stripe_events(type);
CREATE INDEX stripe_events_processed_idx ON stripe_events(processed_at);
```

## Backup Strategy (Neon)

Neon provides:
- **Automatic backups**: Daily snapshots, retained for 7 days (Free tier)
- **Point-in-time recovery**: Available on paid tiers
- **Branch-based backups**: Create database branches for testing

### Manual Backup

```bash
# Export specific tables
pg_dump -h <neon-host> -U <user> -t users -t dumps > backup.sql

# Restore
psql -h <neon-host> -U <user> -d <database> < backup.sql
```

## Rollback Plan

```sql
-- Rollback new columns (if migration fails)
ALTER TABLE users
  DROP COLUMN current_period_end,
  DROP COLUMN trial_ends_at;

ALTER TABLE dumps
  DROP COLUMN deleted_at;

DROP TABLE IF EXISTS stripe_events;
```

## Performance Monitoring

### Query to check index usage:

```sql
SELECT
  schemaname,
  tablename,
  indexname,
  idx_scan,
  idx_tup_read,
  idx_tup_fetch
FROM pg_stat_user_indexes
WHERE schemaname = 'public'
ORDER BY idx_scan DESC;
```

### Query to find slow queries:

```sql
SELECT
  query,
  calls,
  total_time,
  mean_time,
  max_time
FROM pg_stat_statements
ORDER BY mean_time DESC
LIMIT 10;
```
