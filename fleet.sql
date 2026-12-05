CREATE TABLE IF NOT EXISTS presets(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, org bigint NOT NULL REFERENCES organizations, name text NOT NULL, points jsonb NOT NULL, UNIQUE(org,id));
ALTER TABLE shifts ADD COLUMN IF NOT EXISTS preset bigint;
DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_constraint WHERE conname='shifts_tenant_preset') THEN ALTER TABLE shifts ADD CONSTRAINT shifts_tenant_preset FOREIGN KEY(org,preset) REFERENCES presets(org,id); END IF; END $$;
CREATE TABLE IF NOT EXISTS licenses(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, org bigint NOT NULL REFERENCES organizations, name text NOT NULL, member bigint NOT NULL, expires date NOT NULL, seats int NOT NULL CHECK(seats>0), revoked boolean NOT NULL DEFAULT false, FOREIGN KEY(org,member) REFERENCES members(org,id));
CREATE TABLE IF NOT EXISTS devices(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, license bigint NOT NULL REFERENCES licenses, name text NOT NULL, secret_hash text UNIQUE NOT NULL, seen timestamptz);
ALTER TABLE devices ADD COLUMN IF NOT EXISTS revoked boolean NOT NULL DEFAULT false;
ALTER TABLE audit ALTER COLUMN shift DROP NOT NULL;
DO $$ BEGIN
    IF NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid='members'::regclass
        AND conname='members_role_check' AND pg_get_constraintdef(oid) LIKE '%super_admin%') THEN
        ALTER TABLE members DROP CONSTRAINT IF EXISTS members_role_check;
        ALTER TABLE members ADD CONSTRAINT members_role_check CHECK(role IN ('operator','manager','super_admin'));
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS shift_pauses(
    shift bigint NOT NULL REFERENCES shifts ON DELETE CASCADE,
    member bigint NOT NULL REFERENCES members ON DELETE CASCADE,
    until_time timestamptz NOT NULL,
    PRIMARY KEY(shift,member)
);
CREATE INDEX IF NOT EXISTS devices_license_id ON devices(license);

CREATE TABLE IF NOT EXISTS paid_plans (
    org bigint PRIMARY KEY REFERENCES organizations ON DELETE CASCADE,
    seats integer NOT NULL CHECK (seats > 0),
    devices_per_member integer NOT NULL CHECK (devices_per_member > 0),
    expires date NOT NULL
);

CREATE TABLE IF NOT EXISTS phone_pairings (
    license bigint PRIMARY KEY REFERENCES licenses ON DELETE CASCADE,
    code_hash text UNIQUE NOT NULL,
    name text NOT NULL,
    expires timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS gps_checkins (
    org bigint NOT NULL,
    member bigint NOT NULL,
    latitude double precision NOT NULL CHECK(latitude BETWEEN -90 AND 90),
    longitude double precision NOT NULL CHECK(longitude BETWEEN -180 AND 180),
    accuracy_m double precision NOT NULL CHECK(accuracy_m BETWEEN 0 AND 100000),
    captured_at timestamptz NOT NULL,
    received_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY(org,member),
    FOREIGN KEY(org,member) REFERENCES members(org,id) ON DELETE CASCADE
);
