import { CurrentUser } from "@nestjs/authentication";
import { Controller, Get } from "@nestjs/common";
import type { CurrentAccount } from "./jwt-auth.provider.js";
import { ApiOperation, ApiTags } from "@nestjs/swagger";

@ApiTags('Users')
@Controller('me')
export class MeController {
    @Get()
    @ApiOperation({
        summary: 'Lấy thông tin tài khoản hiện tại'
    })
    getMe(@CurrentUser() user: CurrentAccount) {
        return user;
    }
}