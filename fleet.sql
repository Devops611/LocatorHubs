CREATE TABLE IF NOT EXISTS presets(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, org bigint NOT NULL REFERENCES organizations, name text NOT NULL, points jsonb NOT NULL, UNIQUE(org,id));
ALTER TABLE shifts ADD COLUMN IF NOT EXISTS preset bigint;
DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid='shifts'::regclass AND conname='shifts_tenant_preset') THEN ALTER TABLE shifts ADD CONSTRAINT shifts_tenant_preset FOREIGN KEY(org,preset) REFERENCES presets(org,id); END IF; END $$;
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

ALTER TABLE organizations ADD COLUMN IF NOT EXISTS account_type text
    CHECK (account_type IN ('B2C_INDIVIDUAL','B2B_ENTERPRISE'));
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS billing_email text;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'ACTIVE'
    CHECK (status IN ('ACTIVE','SUSPENDED','DELINQUENT'));
ALTER TABLE members ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS created_at timestamptz;
ALTER TABLE organizations ALTER COLUMN created_at SET DEFAULT now();
ALTER TABLE members ADD COLUMN IF NOT EXISTS created_at timestamptz;
ALTER TABLE members ALTER COLUMN created_at SET DEFAULT now();
ALTER TABLE members ADD COLUMN IF NOT EXISTS last_login_at timestamptz;
CREATE TABLE IF NOT EXISTS subscription_plans (
    code text PRIMARY KEY, name text NOT NULL,
    price_qar numeric(12,2) NOT NULL CHECK(price_qar>=0),
    duration_days integer NOT NULL CHECK(duration_days>0),
    devices_per_member integer NOT NULL CHECK(devices_per_member>0)
);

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

ALTER TABLE paid_plans ADD COLUMN IF NOT EXISTS catalogue_code text REFERENCES subscription_plans(code);
ALTER TABLE paid_plans ADD COLUMN IF NOT EXISTS price_qar numeric(12,2);
ALTER TABLE licenses ADD COLUMN IF NOT EXISTS allow_self_schedule boolean NOT NULL DEFAULT false;
ALTER TABLE shifts ADD COLUMN IF NOT EXISTS created_by bigint REFERENCES members(id);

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
ALTER TABLE licenses ADD COLUMN IF NOT EXISTS max_device_resets integer CHECK(max_device_resets>=0);
CREATE TABLE IF NOT EXISTS shared_map_pins (
    org bigint NOT NULL,
    member bigint NOT NULL,
    latitude double precision NOT NULL CHECK(latitude BETWEEN 24.45 AND 26.20),
    longitude double precision NOT NULL CHECK(longitude BETWEEN 50.70 AND 51.65),
    shared_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY(org,member),
    FOREIGN KEY(org,member) REFERENCES members(org,id) ON DELETE CASCADE
);
