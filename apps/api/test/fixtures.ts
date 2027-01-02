import type { TestingModuleBuilder } from '@nestjs/testing';
import { BackupService } from '../src/admin-dashboard/backup.service.js';
import { MonitorService } from '../src/admin-dashboard/monitor.service.js';
import { MailWorker } from '../src/auth/system-mail.js';

// Supertest uses in-memory fixtures. Never open the operator's SQLite stores or run jobs.
export function httpFixture(builder: TestingModuleBuilder) {
  return builder
    .overrideProvider(BackupService)
    .useValue({})
    .overrideProvider(MonitorService)
    .useValue({})
    .overrideProvider(MailWorker)
    .useValue({});
}

export function securityFixture() {
  return {
    blockedIp: { findUnique: async () => null },
    securityPolicy: { findUniqueOrThrow: async () => ({ roles: [] }) },
    loginLock: {
      findUnique: async () => null,
      deleteMany: async () => ({ count: 0 }),
    },
    session: { updateMany: async () => ({ count: 1 }) },
    adminAudit: { create: async () => ({}) },
  };
}
