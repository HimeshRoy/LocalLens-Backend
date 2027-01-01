import { z } from "zod";

export const targetUserIdParamSchema = z.object({
     params: z.object({
          targetUserId: z.string().trim().min(1, "Target user ID is required"),
     }),
});

export const createReportSchema = z.object({
     body: z.object({
          targetType: z.enum(["USER", "PLACE", "REVIEW", "MESSAGE"]),
          targetId: z.string().trim().min(1, "Target ID is required"),
          reason: z.enum([
               "SPAM",
               "HARASSMENT",
               "INAPPROPRIATE_CONTENT",
               "FAKE_OR_MISLEADING",
               "CHILD_SAFETY",
               "OTHER",
          ]),
          details: z.string().trim().max(500).optional(),
     }),
});

export const deleteAccountSchema = z.object({
     body: z.object({
          confirmText: z
               .string()
               .trim()
               .refine((val) => val.toUpperCase() === "DELETE", {
                    message: 'Type "DELETE" to permanently delete your account.',
               }),
     }),
});
