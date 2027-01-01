import { z } from 'zod';

export const personalProfileSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, 'Display name must be at least 2 characters.')
    .max(36, 'Display name must be 36 characters or fewer.'),
  biography: z
    .string()
    .trim()
    .max(180, 'Biography must be 180 characters or fewer.'),
});

export type PersonalProfileFormValues = z.infer<typeof personalProfileSchema>;

export const executiveProfileSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, 'Display name must be at least 2 characters.')
    .max(36, 'Display name must be 36 characters or fewer.'),
  title: z.string().trim().min(1, 'Select an executive title.'),
  biography: z
    .string()
    .trim()
    .max(180, 'Biography must be 180 characters or fewer.'),
  emblem: z.enum(['crown', 'landmark', 'shield', 'globe', 'star', 'briefcase', 'signature_crest']),
});

export type ExecutiveProfileFormValues = z.infer<typeof executiveProfileSchema>;
