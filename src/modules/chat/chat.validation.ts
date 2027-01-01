import { z } from "zod";

const objectIdRegex = /^[a-f\d]{24}$/i;

const conversationIdParam = z
     .string()
     .trim()
     .regex(objectIdRegex, "Invalid conversation ID");

const messageIdParam = z
     .string()
     .trim()
     .regex(objectIdRegex, "Invalid message ID");

export const startConversationSchema = z.object({
     body: z.object({
          targetUserId: z.string().trim().min(1, "Target user ID is required"),
     }),
});

export const listConversationsSchema = z.object({
     query: z.object({
          before: z.string().trim().optional(),
          limit: z.coerce.number().int().min(1).max(30).default(20),
     }),
});

export const listMessagesSchema = z.object({
     params: z.object({
          conversationId: conversationIdParam,
     }),
     query: z.object({
          cursor: z
               .string()
               .trim()
               .regex(objectIdRegex, "Invalid cursor")
               .optional(),
          limit: z.coerce.number().int().min(1).max(50).default(30),
     }),
});

export const sendMessageSchema = z.object({
     params: z.object({
          conversationId: conversationIdParam,
     }),
     body: z
          .object({
               type: z.enum(["TEXT", "PLACE"]).default("TEXT"),
               text: z.string().trim().max(2000).optional(),
               placeId: z.string().trim().min(1).optional(),
          })
          .refine(
               (data) => {
                    if (data.type === "PLACE") return Boolean(data.placeId);
                    return Boolean(data.text && data.text.trim().length > 0);
               },
               { message: "Message text or a valid placeId is required" },
          ),
});

export const conversationParamSchema = z.object({
     params: z.object({
          conversationId: conversationIdParam,
     }),
});

export const deleteMessageSchema = z.object({
     params: z.object({
          conversationId: conversationIdParam,
          messageId: messageIdParam,
     }),
     query: z.object({
          scope: z.enum(["me", "everyone"]).default("me"),
     }),
});
