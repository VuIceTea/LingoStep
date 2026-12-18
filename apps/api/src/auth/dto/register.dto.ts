import { z } from "zod";

export const registerSchema = z.strictObject({
    email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
    displayName: z.string().trim().min(2).max(80),
    password: z.string().min(8).max(128)
}).meta({
    example: {
        email: 'mai@example.com',
        displayName: 'Mai Pham',
        password: 'DemoPass123!'
    }
});

export type RegisterDto = z.infer<typeof registerSchema>;