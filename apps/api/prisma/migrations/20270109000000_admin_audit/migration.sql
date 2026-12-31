CREATE TABLE admin_audit (
 id uuid PRIMARY KEY, "createdAt" timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "actorId" uuid NOT NULL, actor text NOT NULL, email text NOT NULL, role text NOT NULL,
 area text NOT NULL, action text NOT NULL, target text NOT NULL, resource text NOT NULL,
 success boolean NOT NULL, status integer NOT NULL, changes jsonb NOT NULL, ip text NOT NULL, agent text NOT NULL
);
CREATE INDEX "admin_audit_createdAt_idx" ON admin_audit("createdAt");
CREATE INDEX "admin_audit_actorId_createdAt_idx" ON admin_audit("actorId","createdAt");