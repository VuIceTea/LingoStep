import { email, z } from "zod";

export const loginSchema = z.strictObject({
    email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
    password: z.string().min(1).max(128),
}).meta({
    example: {
        email: 'mai@example.com',
        password: 'DemoPass123!'
    }
});

export type LoginDto = z.infer<typeof loginSchema>;