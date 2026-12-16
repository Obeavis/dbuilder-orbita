-- O Gateway usa este usuário. Ele não é dono das tabelas, então as políticas valem para ele.
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'orbita_app') THEN
    CREATE ROLE orbita_app NOLOGIN;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO orbita_app;
GRANT SELECT ON tenants, api_keys, teams, users TO orbita_app;
GRANT SELECT, INSERT, UPDATE ON budgets, reservations TO orbita_app;
-- Sem UPDATE nem DELETE: a auditoria só aceita inclusão.
GRANT SELECT, INSERT ON audit_events TO orbita_app;
GRANT USAGE ON SEQUENCE audit_events_sequence_seq TO orbita_app;

ALTER TABLE teams ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON teams
  USING (tenant_id = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true));

ALTER TABLE users ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON users
  USING (tenant_id = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true));

ALTER TABLE budgets ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON budgets
  USING (tenant_id = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true));

ALTER TABLE reservations ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON reservations
  USING (tenant_id = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true));

ALTER TABLE audit_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON audit_events
  USING (tenant_id = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true));
