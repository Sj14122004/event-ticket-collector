/**
 * Database migrations, applied in order and recorded in schema_migrations.
 * Never edit a migration that has shipped: add a new one instead.
 */
export interface Migration {
  name: string
  sql: string
}

export const migrations: Migration[] = [
  {
    name: '001_create_users',
    sql: `
      CREATE TABLE users (
        id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name          text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
        email         text NOT NULL CHECK (email = lower(email)),
        password_hash text,
        role          text NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
        created_at    timestamptz NOT NULL DEFAULT now(),
        updated_at    timestamptz NOT NULL DEFAULT now()
      );
      -- Emails are stored lower-case, so a plain unique index makes them case-insensitively unique.
      CREATE UNIQUE INDEX users_email_key ON users (email);
    `,
  },
  {
    name: '002_create_login_failures',
    sql: `
      CREATE TABLE login_failures (
        email          text PRIMARY KEY,
        failure_count  integer NOT NULL CHECK (failure_count > 0),
        last_failed_at timestamptz NOT NULL
      );
    `,
  },
  {
    name: '003_create_one_time_tokens',
    sql: `
      CREATE TABLE one_time_tokens (
        token_hash text PRIMARY KEY,
        user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        purpose    text NOT NULL CHECK (purpose IN ('magic_link', 'password_reset')),
        expires_at timestamptz NOT NULL,
        used_at    timestamptz,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX one_time_tokens_user_id_idx ON one_time_tokens (user_id);
      CREATE INDEX one_time_tokens_expires_at_idx ON one_time_tokens (expires_at);
    `,
  },
  {
    name: '004_add_users_google_id',
    sql: `
      -- Google's stable account id ("sub"), set once someone signs in with Google.
      ALTER TABLE users ADD COLUMN google_id text;
      CREATE UNIQUE INDEX users_google_id_key ON users (google_id);
    `,
  },
]
