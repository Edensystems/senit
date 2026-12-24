import { z } from "zod";
import { prisma } from "@/lib/prisma";

const optionalMediaUrl = z.string().trim().max(2048).nullish().transform((value) => value || null).refine((value) => {
  if (value === null) return true;
  if (/^\/api\/website-assets\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}, "Use an HTTPS image URL or an uploaded website image");

const optionalHttpsUrl = z.string().trim().max(2048).nullish().transform((value) => value || null).refine((value) => {
  if (value === null) return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}, "URL must use HTTPS");

const optionalText = (max: number) => z.string().trim().max(max).nullish().transform((value) => value || null);
const displayOrder = z.number().int().min(0).max(100000).default(0);

export const trustSealSchema = z.object({
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).default(""),
  iconUrl: optionalMediaUrl,
  verificationUrl: optionalHttpsUrl,
  sealType: z.enum(["SECURITY_INDICATOR", "PAYMENT_PROVIDER", "VERIFIED_CERTIFICATION", "OTHER"]).default("OTHER"),
  isVerified: z.boolean().default(false),
  isActive: z.boolean().default(false),
  displayOrder,
}).superRefine((seal, context) => {
  if (seal.isActive && !seal.isVerified) {
    const message = seal.sealType === "VERIFIED_CERTIFICATION"
      ? "Verify the certification evidence before publishing this seal"
      : seal.sealType === "PAYMENT_PROVIDER"
        ? "Confirm the provider integration and approved brand use before publishing this seal"
        : "Review and approve this trust claim before publishing it";
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["isVerified"], message });
  }
});

export const testimonialSchema = z.object({
  userName: z.string().trim().min(2).max(100),
  testimonial: z.string().trim().min(10).max(3000),
  rating: z.number().int().min(1).max(5).default(5),
  avatarUrl: optionalMediaUrl,
  socialHandle: optionalText(100),
  socialPlatform: z.enum(["FACEBOOK", "INSTAGRAM", "TIKTOK", "X", "YOUTUBE", "OTHER"]).nullish().transform((value) => value || null),
  profileUrl: optionalHttpsUrl,
  location: optionalText(120),
  submittedAt: z.coerce.date().nullish().transform((value) => value || null),
  isFeatured: z.boolean().default(false),
  consentConfirmed: z.boolean().default(false),
  isPublished: z.boolean().default(false),
  displayOrder,
}).superRefine((testimonial, context) => {
  if (testimonial.isPublished && !testimonial.consentConfirmed) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["consentConfirmed"], message: "Confirm publication consent before publishing this testimonial" });
  }
});

export const partnerSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).default(""),
  logoUrl: optionalMediaUrl,
  websiteUrl: optionalHttpsUrl,
  isAuthorized: z.boolean().default(false),
  isActive: z.boolean().default(false),
  displayOrder,
}).superRefine((partner, context) => {
  if (partner.isActive && !partner.logoUrl) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["logoUrl"], message: "Add a partner logo before publishing this partner" });
  }
  if (partner.isActive && !partner.isAuthorized) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["isAuthorized"], message: "Confirm authorization to publish this partner" });
  }
});

export const paymentMethodSchema = z.object({
  name: z.string().trim().min(2).max(80),
  iconUrl: optionalMediaUrl,
  isAuthorized: z.boolean().default(false),
  isActive: z.boolean().default(false),
  displayOrder,
}).superRefine((method, context) => {
  if (method.isActive && !method.iconUrl) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["iconUrl"], message: "Add an approved payment icon before displaying this method" });
  }
  if (method.isActive && !method.isAuthorized) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["isAuthorized"], message: "Confirm authorization to display this payment brand" });
  }
});

export const websiteContentTypes = ["trust-seals", "testimonials", "partners", "payment-methods"] as const;
export type WebsiteContentType = (typeof websiteContentTypes)[number];

export class WebsiteContentInputError extends Error {}

function isWebsiteContentType(value: string): value is WebsiteContentType {
  return websiteContentTypes.includes(value as WebsiteContentType);
}

function parseOrThrow<T extends z.ZodTypeAny>(schema: T, input: unknown): z.output<T> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new WebsiteContentInputError(parsed.error.issues[0]?.message || "Invalid content");
  return parsed.data;
}

export async function listAdminWebsiteContent(type: WebsiteContentType) {
  switch (type) {
    case "trust-seals":
      return prisma.trustSeal.findMany({ orderBy: [{ displayOrder: "asc" }, { createdAt: "desc" }] });
    case "testimonials":
      return prisma.testimonial.findMany({ orderBy: [{ displayOrder: "asc" }, { createdAt: "desc" }] });
    case "partners":
      return prisma.partner.findMany({ orderBy: [{ displayOrder: "asc" }, { createdAt: "desc" }] });
    case "payment-methods":
      return prisma.paymentMethodDisplayItem.findMany({ orderBy: [{ displayOrder: "asc" }, { createdAt: "desc" }] });
  }
}

export async function createWebsiteContent(type: WebsiteContentType, input: unknown) {
  switch (type) {
    case "trust-seals":
      return prisma.trustSeal.create({ data: parseOrThrow(trustSealSchema, input) });
    case "testimonials":
      return prisma.testimonial.create({ data: parseOrThrow(testimonialSchema, input) });
    case "partners":
      return prisma.partner.create({ data: parseOrThrow(partnerSchema, input) });
    case "payment-methods":
      return prisma.paymentMethodDisplayItem.create({ data: parseOrThrow(paymentMethodSchema, input) });
  }
}

export async function updateWebsiteContent(type: WebsiteContentType, id: string, input: unknown) {
  const existing = await findWebsiteContent(type, id);
  if (!existing) return null;
  const merged = { ...existing, ...(typeof input === "object" && input !== null ? input : {}) };

  switch (type) {
    case "trust-seals":
      return prisma.trustSeal.update({ where: { id }, data: parseOrThrow(trustSealSchema, merged) });
    case "testimonials":
      return prisma.testimonial.update({ where: { id }, data: parseOrThrow(testimonialSchema, merged) });
    case "partners":
      return prisma.partner.update({ where: { id }, data: parseOrThrow(partnerSchema, merged) });
    case "payment-methods":
      return prisma.paymentMethodDisplayItem.update({ where: { id }, data: parseOrThrow(paymentMethodSchema, merged) });
  }
}

async function findWebsiteContent(type: WebsiteContentType, id: string) {
  switch (type) {
    case "trust-seals":
      return prisma.trustSeal.findUnique({ where: { id } });
    case "testimonials":
      return prisma.testimonial.findUnique({ where: { id } });
    case "partners":
      return prisma.partner.findUnique({ where: { id } });
    case "payment-methods":
      return prisma.paymentMethodDisplayItem.findUnique({ where: { id } });
  }
}

export async function deleteWebsiteContent(type: WebsiteContentType, id: string) {
  switch (type) {
    case "trust-seals":
      return prisma.trustSeal.delete({ where: { id } });
    case "testimonials":
      return prisma.testimonial.delete({ where: { id } });
    case "partners":
      return prisma.partner.delete({ where: { id } });
    case "payment-methods":
      return prisma.paymentMethodDisplayItem.delete({ where: { id } });
  }
}

export function parseWebsiteContentType(value: string): WebsiteContentType | null {
  return isWebsiteContentType(value) ? value : null;
}

export async function getPublicTrustSeals() {
  return prisma.trustSeal.findMany({
    where: { isActive: true, isVerified: true },
    orderBy: [{ displayOrder: "asc" }, { createdAt: "desc" }],
    select: { id: true, title: true, description: true, iconUrl: true, verificationUrl: true, sealType: true, displayOrder: true },
  });
}

export async function getPublicTestimonials() {
  return prisma.testimonial.findMany({
    where: { isPublished: true, consentConfirmed: true },
    orderBy: [{ isFeatured: "desc" }, { displayOrder: "asc" }, { createdAt: "desc" }],
    select: {
      id: true,
      userName: true,
      testimonial: true,
      rating: true,
      avatarUrl: true,
      socialHandle: true,
      socialPlatform: true,
      profileUrl: true,
      location: true,
      submittedAt: true,
      isFeatured: true,
      displayOrder: true,
    },
  });
}

export async function getPublicPartners() {
  return prisma.partner.findMany({
    where: { isActive: true, isAuthorized: true, logoUrl: { not: null } },
    orderBy: [{ displayOrder: "asc" }, { createdAt: "desc" }],
    select: { id: true, name: true, description: true, logoUrl: true, websiteUrl: true, displayOrder: true },
  });
}

export async function getPublicPaymentMethods() {
  return prisma.paymentMethodDisplayItem.findMany({
    where: { isActive: true, isAuthorized: true, iconUrl: { not: null } },
    orderBy: [{ displayOrder: "asc" }, { createdAt: "desc" }],
    select: { id: true, name: true, iconUrl: true, displayOrder: true },
  });
}
