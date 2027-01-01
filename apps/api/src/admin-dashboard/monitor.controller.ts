import {
  Controller,
  Get,
  Post,
  Body,
  Query,
  Sse,
  Header,
  type MessageEvent,
} from '@nestjs/common';
import type { CurrentAccount } from '../auth/jwt-auth.provider.js';
import { alertInput, type AlertInput } from './dto/monitor.dto.js';
import { Public, CurrentUser } from '@nestjs/authentication';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { map, startWith, takeUntil, timer, type Observable } from 'rxjs';
import {securityQuery} from './security-overview.js';
import { MonitorService } from './monitor.service.js';
import { acknowledge, intervalQuery } from './dto/monitor.dto.js';
@Controller('admin/monitor')
export class MonitorController {
  constructor(private monitor: MonitorService) {}
  @Roles(Role.ADMIN)
  @Get('security') @Header('Cache-Control','private, no-store')
  security(@Query({schema:securityQuery}) q:ReturnType<typeof securityQuery.parse>){return this.monitor.security(q)}
  @Roles(Role.ADMIN)
  @Get('preferences')
  @Header('Cache-Control', 'private, no-store')
  preferences(@CurrentUser() me: CurrentAccount) {
    return this.monitor.alerts.settings(me);
  }
  @Roles(Role.ADMIN) @Post('preferences') configure(
    @CurrentUser() me: CurrentAccount,
    @Body({ schema: alertInput }) input: AlertInput,
  ) {
    const result = this.monitor.alerts.configure(me, input);
    this.monitor.changes.next();
    return result;
  }
  @Roles(Role.ADMIN)
  @Get('inbox')
  @Header('Cache-Control', 'private, no-store')
  notices(@CurrentUser() me: CurrentAccount) {
    return this.monitor.alerts.inbox(me.id);
  }
  @Roles(Role.ADMIN) @Post('read') read(
    @CurrentUser() me: CurrentAccount,
    @Body({ schema: acknowledge }) input: { id: number },
  ) {
    const result = this.monitor.alerts.read(me.id, input.id);
    this.monitor.changes.next();
    return result;
  }
  @Public() @Get('ping') ping() {
    return 'ok';
  }
  @Roles(Role.ADMIN)
  @Get()
  @Header('Cache-Control', 'private, no-store')
  list(@Query({ schema: intervalQuery }) q: { range: string }) {
    return this.monitor.list(Number(q.range));
  }
  @Roles(Role.ADMIN) @Post('check') async check() {
    await this.monitor.check();
    return { ok: true };
  }
  @Roles(Role.ADMIN) @Post('ack') ack(
    @Body({ schema: acknowledge }) b: { id: number },
  ) {
    return this.monitor.ack(b.id);
  }
  @Roles(Role.ADMIN) @Sse('events') events(): Observable<MessageEvent> {
    return this.monitor.changes.pipe(
      startWith(undefined),
      map(() => ({ data: 'refresh' })),
      takeUntil(timer(60000)),
    );
  }
}
