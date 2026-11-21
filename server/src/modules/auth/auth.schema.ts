import { z } from 'zod';

// bcrypt ignores everything past 72 bytes, so two long passwords could share a hash.
const password = z.string().min(8, 'at least 8 characters').max(72, 'at most 72 characters');

export const email = z
  .email('must be a valid email')
  .max(254)
  // Without this, "A@x.com" and "a@x.com" would be two accounts despite the UNIQUE index.
  .transform((value) => value.trim().toLowerCase());

export const registerSchema = z.object({
  email,
  password,
  name: z.string().trim().min(1, 'required').max(80),
});

export const loginSchema = z.object({
  email,
  // Not the `password` rule: login must not reveal the policy, and old accounts may predate it.
  password: z.string().min(1, 'required').max(72),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
