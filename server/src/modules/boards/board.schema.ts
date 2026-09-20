import { z } from 'zod';

const title = z.string().trim().min(1, 'required').max(120, 'at most 120 characters');

export const createBoardSchema = z.object({ title });
export const updateBoardSchema = z.object({ title });

/**
 * Validating the URL parameter matters more than it looks. Without it a request
 * for /api/boards/'; DROP-- reaches Prisma as a malformed id, and the resulting
 * database error would surface as a 500. With it, garbage is rejected as a 400
 * before any query runs — the route only ever sees a well-formed UUID.
 */
export const boardIdParamSchema = z.object({
  boardId: z.uuid('must be a valid board id'),
});

export type CreateBoardInput = z.infer<typeof createBoardSchema>;
export type UpdateBoardInput = z.infer<typeof updateBoardSchema>;
