import { z } from "zod";

export const registerSchema = z.object({
  firstName: z.string().trim().min(2).max(50),
  lastName: z.string().trim().min(2).max(50),
  email: z.string().trim().email().max(255).transform((v) => v.toLowerCase().trim()),
  phoneNumber: z.string().trim().min(7).max(20),
  password: z.string().min(8).max(128),
  countryCode: z.string().trim().length(2).optional().transform((v) => (v ? v.toUpperCase() : v)),
  currency: z.string().trim().length(3).optional().transform((v) => (v ? v.toUpperCase() : v)),
  timezone: z.string().trim().max(64).optional(),
  acceptTerms: z.boolean().optional(),
  termsVersion: z.string().trim().max(20).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email().optional(),
  phoneNumber: z.string().trim().optional(),
  identifier: z.string().trim().optional(), // email or phone
  password: z.string().min(1),
}).refine((d) => d.email || d.phoneNumber || d.identifier, { message: "Email or phone required", path: ["identifier"] });

export const matchSchemaBase = z.object({
  homeTeam: z.string().trim().min(2).max(100),
  awayTeam: z.string().trim().min(2).max(100),
  leagueName: z.string().trim().max(100).optional().nullable(),
  matchDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD"),
  kickoffTime: z.string().regex(/^\d{2}:\d{2}$/, "HH:mm").optional().nullable(),
  prediction: z.string().trim().min(1).max(200),
  odds: z.string().regex(/^\d+(\.\d{1,2})?$/, "Decimal odds").or(z.number()).transform(String),
  matchType: z.enum(["FREE", "PAID"]),
  resultStatus: z.enum(["PENDING", "WON", "LOST", "VOID"]).default("PENDING"),
  homeTeamScore: z.number().int().min(0).nullable().optional(),
  awayTeamScore: z.number().int().min(0).nullable().optional(),
  actualResult: z.string().trim().max(200).optional().nullable(),
  isPublished: z.boolean().default(false),
});

export const matchSchema = matchSchemaBase.superRefine((data, ctx) => {
  if (data.resultStatus === "WON" || data.resultStatus === "LOST") {
    if (data.homeTeamScore == null || data.awayTeamScore == null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Both final scores are required for WON or LOST results",
        path: data.homeTeamScore == null ? ["homeTeamScore"] : ["awayTeamScore"],
      });
    }
  }
});

export const planUpdateSchema = z.object({
  name: z.string().trim().min(2).max(50).optional(),
  code: z.string().trim().min(2).max(20).regex(/^[A-Z0-9_-]+$/, "Code must be uppercase alphanumeric with _-").optional().transform(v => v ? v.toUpperCase().trim() : v),
  price: z.string().regex(/^\d+(\.\d{1,2})?$/).optional(),
  currency: z.string().trim().length(3).regex(/^[A-Z]{3}$/, "Currency must be 3-letter code").optional().transform(v => v ? v.toUpperCase() : v),
  durationValue: z.number().int().positive().optional(),
  durationUnit: z.enum(["HOURS", "DAYS", "WEEKS", "MONTHS", "YEARS"]).optional(),
  durationHours: z.number().int().positive().optional(),
  benefits: z.array(z.string().trim().min(2).max(200)).max(10).optional().nullable(),
  badge: z.string().trim().max(50).optional().nullable(),
  isPopular: z.boolean().optional(),
  displayOrder: z.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
  description: z.string().max(500).optional().nullable(),
}).refine(d => !(d.durationValue != null && d.durationUnit == null) && !(d.durationUnit != null && d.durationValue == null), {
  message: "durationValue and durationUnit must be provided together",
  path: ["durationValue"],
});

export const planCreateSchema = z.object({
  name: z.string().trim().min(2).max(50),
  code: z.string().trim().min(2).max(20).regex(/^[A-Z0-9_-]+$/, "Code must be uppercase alphanumeric with _-").transform(v => v.toUpperCase().trim()),
  description: z.string().trim().max(500).optional().nullable(),
  price: z.string().regex(/^\d+(\.\d{1,2})?$/).or(z.number().transform(String)),
  currency: z.string().trim().length(3).regex(/^[A-Z]{3}$/).default("KES").transform(v => v.toUpperCase()),
  durationValue: z.number().int().positive(),
  durationUnit: z.enum(["HOURS", "DAYS", "WEEKS", "MONTHS", "YEARS"]),
  benefits: z.array(z.string().trim().min(2).max(200)).max(10).optional().default([]),
  badge: z.string().trim().max(50).optional().nullable(),
  isPopular: z.boolean().default(false),
  displayOrder: z.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
});

export const initializePaymentSchema = z.object({
  planId: z.string().uuid(),
  phoneNumber: z.string().trim().min(7).max(20).optional().or(z.literal("")),
  countryCode: z.string().trim().length(2).optional().transform((v) => (v ? v.toUpperCase() : v)),
  paymentMethod: z.string().trim().max(32).optional(),
  provider: z.enum(["KORA", "PAYSTACK"]).optional(),
});
