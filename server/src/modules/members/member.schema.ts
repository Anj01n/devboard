import { z } from 'zod';
import { email } from '../auth/auth.schema';

export const inviteMemberSchema = z.object({ email });

export const memberParamsSchema = z.object({
  boardId: z.uuid('must be a valid board id'),
  userId: z.uuid('must be a valid user id'),
});

export type InviteMemberInput = z.infer<typeof inviteMemberSchema>;
