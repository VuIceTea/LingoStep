import { CurrentUser } from "@nestjs/authentication";
import { Controller, Get } from "@nestjs/common";
import type { CurrentAccount } from "./jwt-auth.provider.js";

@Controller('me')
export class MeController {
    @Get()
    getMe(@CurrentUser() user: CurrentAccount) {
        return user;
    }
}