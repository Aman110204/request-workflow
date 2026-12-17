import { z } from "zod";
import { ACTIONS, CATEGORIES, PRIORITIES, STATUSES } from "@/types";

export const createRequestSchema = z
  .object({
    title: z.string().trim().min(1).max(100),
    description: z.string().trim().min(1).max(1000),
    category: z.enum(CATEGORIES).optional(),
    priority: z.enum(PRIORITIES).optional(),
  })
  .strict();

export const transitionSchema = z.object({ action: z.enum(ACTIONS) }).strict();

export const statusQuerySchema = z.object({ status: z.enum(STATUSES).optional() });

export const extractSchema = z.object({ text: z.string().trim().min(5).max(4000) }).strict();
