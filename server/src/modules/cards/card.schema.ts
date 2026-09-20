import { z } from 'zod';

const title = z.string().trim().min(1, 'required').max(200, 'at most 200 characters');

export const createCardSchema = z.object({
  title,
  description: z.string().trim().max(2000).optional(),
});

/**
 * Both fields optional, but at least one must be present — a PATCH with an
 * empty body is a client bug worth reporting rather than a silent no-op.
 * `description: null` is meaningful: it clears the field.
 */
export const updateCardSchema = z
  .object({
    title: title.optional(),
    description: z.string().trim().max(2000).nullable().optional(),
  })
  .refine((value) => value.title !== undefined || value.description !== undefined, {
    message: 'provide title or description',
  });

/**
 * The move payload carries the TARGET column, which is the interesting part
 * security-wise: the URL only proves access to the card's current board, so the
 * service has to verify this column belongs to that same board. See
 * card.service.ts.
 */
export const moveCardSchema = z.object({
  columnId: z.uuid('must be a valid column id'),
  position: z.number().int('must be a whole number').min(0, 'cannot be negative'),
});

export const cardIdParamSchema = z.object({
  cardId: z.uuid('must be a valid card id'),
});

export type CreateCardInput = z.infer<typeof createCardSchema>;
export type UpdateCardInput = z.infer<typeof updateCardSchema>;
export type MoveCardInput = z.infer<typeof moveCardSchema>;
