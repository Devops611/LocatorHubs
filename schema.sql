CREATE TABLE IF NOT EXISTS organizations(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, name text UNIQUE NOT NULL);
CREATE TABLE IF NOT EXISTS members(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, org bigint NOT NULL REFERENCES organizations, email text UNIQUE NOT NULL, password text NOT NULL, role text NOT NULL CHECK(role IN ('manager','operator')), UNIQUE(org,id));
CREATE TABLE IF NOT EXISTS shifts(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, org bigint NOT NULL REFERENCES organizations, member bigint, name text NOT NULL, days int[] NOT NULL, starts time NOT NULL, ends time NOT NULL, locked boolean NOT NULL DEFAULT false, FOREIGN KEY(org,member) REFERENCES members(org,id));
CREATE TABLE IF NOT EXISTS audit(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, org bigint NOT NULL REFERENCES organizations, actor bigint NOT NULL REFERENCES members, action text NOT NULL, shift bigint NOT NULL, happened timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS shifts_org ON shifts(org);
CREATE INDEX IF NOT EXISTS audit_org ON audit(org,id DESC);
