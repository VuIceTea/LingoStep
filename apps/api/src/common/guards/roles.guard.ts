import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Role } from "../enums/role.enum.js";
import { ROLES_KEY } from "../decorators/role.decorator.js";
import { CurrentAccount } from "../../auth/jwt-auth.provider.js";

@Injectable()
export class RolesGuard implements CanActivate {
    constructor(private readonly reflector: Reflector) { }
    canActivate(context: ExecutionContext): boolean {
        // Lấy danh sách vai trò mà API yêu cầu
        const requireRoles = this.reflector.getAllAndOverride<Role[]>(
            ROLES_KEY,
            [
                context.getHandler(),
                context.getClass(),
            ]
        )
        // API không yêu cầu vai trò cụ thể
        if (!requireRoles) {
            return true;
        }
        // Lấy thông tin người dùng đã xác thực
        const request = context
            .switchToHttp()
            .getRequest<{ user?: CurrentAccount | null }>();

        const user = request.user;
        // Kiểm tra người dùng đã đăng nhập
        if (!user) {
            throw new UnauthorizedException('Bạn cần đăng nhập để thực hiện yêu cầu này.',);
        }
        // Kiểm tra người dùng có vai trò phù hợp
        const hasRole = requireRoles.some(
            (role) => user.roles.includes(role),
        );
        // Từ chối nếu không đủ quyền
        if (!hasRole) {
            throw new ForbiddenException('Bạn không có quyền thực hiện chức năng này.',);
        }
        // Cho phép request tiếp tục
        return true;
    }

}