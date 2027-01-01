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
import { Public } from '@nestjs/authentication';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { map, startWith, takeUntil, timer, type Observable } from 'rxjs';
import { MonitorService } from './monitor.service.js';
import { acknowledge, intervalQuery } from './dto/monitor.dto.js';
@Controller('admin/monitor')
export class MonitorController {
  constructor(private monitor: MonitorService) {}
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
