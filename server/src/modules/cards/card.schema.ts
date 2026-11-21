import { z } from 'zod';

const title = z.string().trim().min(1, 'required').max(200, 'at most 200 characters');

export const createCardSchema = z.object({
  title,
  description: z.string().trim().max(2000).optional(),
});

/** An empty PATCH is a client bug, so one field is required. `description: null` clears it. */
export const updateCardSchema = z
  .object({
    title: title.optional(),
    description: z.string().trim().max(2000).nullable().optional(),
  })
  .refine((value) => value.title !== undefined || value.description !== undefined, {
    message: 'provide title or description',
  });

// columnId is unverified input; moveCard scopes it to the card's board.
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
