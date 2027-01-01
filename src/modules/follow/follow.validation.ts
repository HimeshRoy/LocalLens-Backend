import { z } from "zod";

const idParam = z.string().trim().min(1, "User ID is required");

const paginationQuery = z.object({
     cursor: z.string().trim().min(1).optional(),
     limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const targetUserParamSchema = z.object({
     params: z.object({
          targetUserId: idParam,
     }),
});

export const followerParamSchema = z.object({
     params: z.object({
          followerId: idParam,
     }),
});

export const userListSchema = z.object({
     params: z.object({
          userId: idParam,
     }),
     query: paginationQuery,
});

export const requestsListSchema = z.object({
     query: paginationQuery,
});
