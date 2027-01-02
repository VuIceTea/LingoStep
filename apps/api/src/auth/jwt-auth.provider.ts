import {mandatory} from './security-policy.controller.js';
import { Injectable } from "@nestjs/common";
import { AuthenticationRegistry, JwtBearerProvider, type JwtClaims } from "@nestjs/authentication";
import { PrismaService } from "../prisma/prisma.service.js";
import { z } from 'zod';

export type CurrentAccount = {
    dashboardGrants?: readonly string[];
    assignedDocument?:boolean;
    id: string,
    email: string,
    displayName: string,
    roles: string[],
    sessionKey?:string;avatar?:string|null; emailVerified: boolean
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

    async validate({ sub, sessionKey }: JwtClaims): Promise<CurrentAccount | null> {
        if (!z.uuid().safeParse(sub).success || !z.uuid().safeParse(sessionKey).success) return null;

        const user = await this.prisma.user.findFirst({
            where: { id: sub, status: 'active', sessions: { some: {
                session_key: sessionKey as string, revoked_at: null, expires_at: { gt: new Date() },
            } } },
            select: {
                id: true,
                email: true,
                display_name: true,avatar:true,
                email_verified_at: true,mfa:{select:{user_id:true}},
                roles: { select: { role: true } },
            },
        });

        if (!user||(!user.mfa&&await mandatory(this.prisma,user.roles))) return null;

        if(user.roles.some(r=>r.role==='admin')) await this.prisma.session.updateMany({where:{session_key:sessionKey as string,revoked_at:null,OR:[{last_active_at:null},{last_active_at:{lt:new Date(Date.now()-30000)}}]},data:{last_active_at:new Date()}});
        return Object.defineProperty({...(user.avatar?{avatar:user.avatar}:{}),
            id: user.id,
            email: user.email,
            displayName: user.display_name,
            roles: user.roles.map(({ role }) => role),
            emailVerified: user.email_verified_at !== null,
        },'sessionKey',{value:sessionKey,enumerable:false});
    }
}