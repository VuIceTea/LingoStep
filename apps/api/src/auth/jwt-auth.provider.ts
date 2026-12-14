import { Injectable } from "@nestjs/common";
import { AuthenticationRegistry, JwtBearerProvider, type JwtClaims } from "@nestjs/authentication";
import { PrismaService } from "../prisma/prisma.service.js";

export type CurrentAccount = {
    id: string,
    email: string,
    displayName: string,
    roles: string[],
    emailVerified: boolean
};

@Injectable()
export class JwtAuthProvider extends JwtBearerProvider<CurrentAccount> {
    constructor(
        private readonly prisma: PrismaService,
        registry: AuthenticationRegistry,
    ) {
        super();
        registry.registerProvider(this)
    }

    async validate({ sub }: JwtClaims): Promise<CurrentAccount | null> {
        if (!sub) return null;

        const user = await this.prisma.user.findFirst({
            where: { id: sub, status: 'active' },
            select: {
                id: true,
                email: true,
                display_name: true,
                email_verified_at: true,
                roles: { select: { role: true } },
            },
        });

        if (!user) return null;

        return {
            id: user.id,
            email: user.email,
            displayName: user.display_name,
            roles: user.roles.map(({ role }) => role),
            emailVerified: user.email_verified_at !== null,
        };
    }
}