import { z } from 'zod';

const title = z.string().trim().min(1, 'required').max(120, 'at most 120 characters');

export const createBoardSchema = z.object({
  title,
  // What most people want is the default; "empty" is for those with their own stages.
  template: z.enum(['kanban', 'empty']).default('kanban'),
});
export const updateBoardSchema = z.object({ title });

// A malformed id is a 400 here instead of a database error surfacing as a 500.
export const boardIdParamSchema = z.object({
  boardId: z.uuid('must be a valid board id'),
});

export type CreateBoardInput = z.infer<typeof createBoardSchema>;
export type UpdateBoardInput = z.infer<typeof updateBoardSchema>;
