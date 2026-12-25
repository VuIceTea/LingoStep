import { z } from 'zod';

export const noteSchema = z.strictObject({ note: z.string().max(10000) });
export type NoteDto = z.infer<typeof noteSchema>;
