import { Controller } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Roles } from '../common/decorators/role.decorator.js';
import { Role } from '../common/enums/role.enum.js';
import { TestAttemptsService } from './test-attempts.service.js';

@ApiTags('Test Attempts')
@ApiBearerAuth()
@Roles(Role.STUDENT)
@Controller('test-attempts')
export class TestAttemptsController {
  constructor(private readonly attempts: TestAttemptsService) {}
}
