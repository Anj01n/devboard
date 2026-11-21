import { z } from 'zod';

/**
 * bcrypt hashes at most the first 72 BYTES of input and silently ignores the
 * rest. Capping the password here makes that limit explicit instead of letting
 * two different long passwords quietly become the same hash.
 */
const password = z.string().min(8, 'at least 8 characters').max(72, 'at most 72 characters');

export const email = z
  .email('must be a valid email')
  .max(254)
  // Emails are case-insensitive in practice; normalising on the way in stops
  // "Nikita@x.com" and "nikita@x.com" from becoming two accounts despite the
  // UNIQUE index.
  .transform((value) => value.trim().toLowerCase());

export const registerSchema = z.object({
  email,
  password,
  name: z.string().trim().min(1, 'required').max(80),
});

export const loginSchema = z.object({
  email,
  // Deliberately NOT the `password` rule: login must not reveal the password
  // policy, and an old account may predate the current rules.
  password: z.string().min(1, 'required').max(72),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
