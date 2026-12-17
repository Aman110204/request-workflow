import { z } from "zod";
import { ACTIONS, STATUSES } from "@/types";

export const createRequestSchema = z
  .object({
    title: z.string().trim().min(1).max(100),
    description: z.string().trim().min(1).max(1000),
  })
  .strict();

export const transitionSchema = z.object({ action: z.enum(ACTIONS) }).strict();

export const statusQuerySchema = z.object({ status: z.enum(STATUSES).optional() });
