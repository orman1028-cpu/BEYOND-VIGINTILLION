import { z } from 'zod';
import { PLAYER_PROFILE_LIMITS } from '../../lib/playerProfileSync';

const sharedProfileFields = {
  displayName: z
    .string()
    .trim()
    .min(PLAYER_PROFILE_LIMITS.displayNameMin, `Display name must be at least ${PLAYER_PROFILE_LIMITS.displayNameMin} characters.`)
    .max(PLAYER_PROFILE_LIMITS.displayNameMax, `Display name must be ${PLAYER_PROFILE_LIMITS.displayNameMax} characters or fewer.`),
  biography: z
    .string()
    .trim()
    .max(PLAYER_PROFILE_LIMITS.biographyMax, `Biography must be ${PLAYER_PROFILE_LIMITS.biographyMax} characters or fewer.`),
  customHeadline: z
    .string()
    .trim()
    .max(PLAYER_PROFILE_LIMITS.customHeadlineMax, `Headline must be ${PLAYER_PROFILE_LIMITS.customHeadlineMax} characters or fewer.`)
    .optional(),
  motto: z
    .string()
    .trim()
    .max(PLAYER_PROFILE_LIMITS.mottoMax, `Motto must be ${PLAYER_PROFILE_LIMITS.mottoMax} characters or fewer.`)
    .optional(),
  location: z
    .string()
    .trim()
    .max(PLAYER_PROFILE_LIMITS.locationMax, `Location must be ${PLAYER_PROFILE_LIMITS.locationMax} characters or fewer.`)
    .optional(),
  expertiseTags: z
    .array(z.string().trim().min(1).max(PLAYER_PROFILE_LIMITS.expertiseTagLengthMax))
    .max(PLAYER_PROFILE_LIMITS.expertiseTagsMax, `Select up to ${PLAYER_PROFILE_LIMITS.expertiseTagsMax} expertise tags.`)
    .optional(),
  profileVisibility: z.enum(['private', 'public']).optional(),
  leaderboardOptIn: z.boolean().optional(),
  companyPublicName: z
    .string()
    .trim()
    .max(PLAYER_PROFILE_LIMITS.companyPublicNameMax, `Company public name must be ${PLAYER_PROFILE_LIMITS.companyPublicNameMax} characters or fewer.`)
    .optional(),
};

export const personalProfileSchema = z.object(sharedProfileFields);

export type PersonalProfileFormValues = z.infer<typeof personalProfileSchema>;

export const executiveProfileSchema = z.object({
  ...sharedProfileFields,
  title: z.string().trim().min(1, 'Select an executive title.'),
  emblem: z.enum(['crown', 'landmark', 'shield', 'globe', 'star', 'briefcase', 'signature_crest']),
});

export type ExecutiveProfileFormValues = z.infer<typeof executiveProfileSchema>;
