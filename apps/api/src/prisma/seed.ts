import 'dotenv/config'
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";
import { PasswordHasher } from "@nestjs/authentication";
import { z } from "zod";
import { Role } from "../common/enums/role.enum.js";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
    throw new Error('DATABASE_URL is required');
}

const prisma = new PrismaClient({
    adapter: new PrismaPg({
        connectionString,
    }),
});

const passwordHasher = new PasswordHasher();

async function main() {
    // Đọc cấu hình admin
    const email = z
        .string()
        .trim()
        .toLowerCase()
        .max(254)
        .pipe(z.email())
        .parse(process.env.ADMIN_EMAIL);

    const displayName = z
        .string()
        .trim()
        .min(2)
        .max(80)
        .parse(process.env.ADMIN_DISPLAY_NAME)

    // Kiểm tra tài khoản đã tồn tại
    const existingUser = await prisma.user.findUnique({
        where: { email },
        select: {
            id: true,
            roles: {
                select: {
                    role: true,
                }
            }
        }
    })
    if (existingUser) {
        const isAdmin = existingUser.roles.some(
            (item) => item.role === Role.ADMIN,
        )
        if (isAdmin) {
            console.log('Tài khoản Admin đã tồn tại.',);
            return;
        }
        throw new Error('Email đã thuộc về tài khoản khác. Hãy sử dụng email Admin riêng.',);
    }
    // Kiemr tra mật khẩu
    const password = process.env.ADMIN_PASSWORD;
    if (!password || password.length < 8 || password.length > 128) {
        throw new Error('ÁDMIN_PASSWORD phải có độ dài từ 16 đến 128 ký tự.',);
    }
    // Băm mật khẩu
    const passwordHash = await passwordHasher.hash(password);
    // Tạo Admin
    await prisma.user.create({
        data: {
            email,
            display_name: displayName,
            password_hash: passwordHash,
            status: 'active',
            roles: {
                create: {
                    role: Role.ADMIN,
                }
            }
        },
        select: {
            id: true,
        }
    })
    console.log('Tạo tài khoản Admin thành công.',);
}

main()
    .catch((error) => {
        console.error(error instanceof Error ? error.message : 'Không thể tạo tài khoản Admin.',);
        process.exitCode = 1
    }).finally(async () => {
        await prisma.$disconnect();
    })