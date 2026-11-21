import { z } from 'zod';

const title = z.string().trim().min(1, 'required').max(80, 'at most 80 characters');

export const createColumnSchema = z.object({ title });
export const updateColumnSchema = z.object({ title });

/** Zero-based target index; the service clamps values past the end. */
export const moveColumnSchema = z.object({
  position: z.number().int('must be a whole number').min(0, 'cannot be negative'),
});

export const columnIdParamSchema = z.object({
  columnId: z.uuid('must be a valid column id'),
});

export type CreateColumnInput = z.infer<typeof createColumnSchema>;
export type UpdateColumnInput = z.infer<typeof updateColumnSchema>;
export type MoveColumnInput = z.infer<typeof moveColumnSchema>;
