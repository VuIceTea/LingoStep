import { z } from "zod";

export const refreshTokenSchema = z.strictObject({
    refreshToken: z.string().min(1).max(512),
}).meta({
    example: {
        refreshToken: 'your-refresh-token'
    }
})

export type RefreshTokenDto = z.infer<typeof refreshTokenSchema>;
