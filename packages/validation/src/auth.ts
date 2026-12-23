import { z } from 'zod';
import {
  currencyCodeSchema,
  emailSchema,
  strongPasswordSchema,
  uuidSchema,
} from './primitives.js';

export const customerRegistrationTypeSchema = z.enum([
  'INDIVIDUAL',
  'BUSINESS',
  'CONTRACTOR',
  'PROFESSIONAL_BUYER',
]);

const phoneInputSchema = z
  .string()
  .trim()
  .transform((val) => val.replace(/[\s()-]+/g, ''))
  .pipe(z.string().regex(/^\+?\d{7,15}$/, 'Phone must contain 7 to 15 digits'));

export const registerSchema = z
  .object({
    email: emailSchema,
    password: strongPasswordSchema,
    fullName: z.string().trim().min(2, 'Full name is required').max(160),
    phone: phoneInputSchema.optional(),
    customerType: customerRegistrationTypeSchema.default('INDIVIDUAL'),
    companyName: z.string().trim().min(2).max(200).optional(),
    panVatNumber: z.string().trim().min(4).max(64).optional(),
    preferredLocale: z.string().trim().min(2).max(16).default('en-NP'),
    preferredCurrency: currencyCodeSchema.default('NPR'),
  })
  .strict();

export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z
  .object({
    email: emailSchema,
    password: z.string().min(1, 'Password is required').max(128),
  })
  .strict();

export type LoginInput = z.infer<typeof loginSchema>;

export const verifyEmailSchema = z
  .object({
    token: z.string().trim().min(20, 'Verification token is invalid').max(256),
  })
  .strict();

export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;

export const resendVerificationSchema = z
  .object({
    email: emailSchema,
  })
  .strict();

export type ResendVerificationInput = z.infer<typeof resendVerificationSchema>;

export const forgotPasswordSchema = z
  .object({
    email: emailSchema,
  })
  .strict();

export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(20, 'Reset token is invalid').max(256),
    newPassword: strongPasswordSchema,
  })
  .strict();

export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required').max(128),
    newPassword: strongPasswordSchema,
  })
  .strict();

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const updateProfileSchema = z
  .object({
    fullName: z.string().trim().min(2).max(160).optional(),
    phone: phoneInputSchema.nullable().optional(),
    preferredLocale: z.string().trim().min(2).max(16).optional(),
    preferredCurrency: currencyCodeSchema.optional(),
  })
  .strict();

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const updateUserStatusSchema = z
  .object({
    status: z.enum(['ACTIVE', 'SUSPENDED', 'LOCKED', 'DEACTIVATED']),
    reason: z.string().trim().min(3).max(500),
  })
  .strict();

export type UpdateUserStatusInput = z.infer<typeof updateUserStatusSchema>;

export const updateRolePermissionsSchema = z
  .object({
    permissionIds: z.array(uuidSchema).min(0).max(500),
  })
  .strict();

export type UpdateRolePermissionsInput = z.infer<typeof updateRolePermissionsSchema>;
