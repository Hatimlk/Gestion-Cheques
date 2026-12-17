CREATE TABLE IF NOT EXISTS print_versions (
 category text NOT NULL CHECK(category IN ('templates','profiles')),
 id text NOT NULL, version integer NOT NULL CHECK(version>0),
 config jsonb NOT NULL CHECK(jsonb_typeof(config)='object'),
 author integer REFERENCES users(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(category,id,version)
);
CREATE TABLE IF NOT EXISTS print_jobs (
 id uuid PRIMARY KEY, owner_id integer REFERENCES users(id) ON DELETE SET NULL,
 status text NOT NULL CHECK(status IN ('PRINT_REQUESTED','CONFIRMED','CANCELLED','TEST')),
 attempts integer NOT NULL DEFAULT 1 CHECK(attempts>0),
 bank text NOT NULL, kind text NOT NULL CHECK(kind IN ('CHEQUE','EFFET')),
 reference text NOT NULL, profile text NOT NULL, template text NOT NULL, version integer NOT NULL,
 source text NOT NULL CHECK(source IN ('new','check','instance','test')),
 source_id text, reason text, payload jsonb,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS print_history_time ON print_jobs(created_at DESC);
CREATE INDEX IF NOT EXISTS print_jobs_owner ON print_jobs(owner_id,status);
