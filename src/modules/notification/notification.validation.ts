import { z } from "zod";

export const registerPushTokenSchema = z.object({
     body: z.object({
          token: z.string().trim().min(10, "Valid Expo push token is required"),
          platform: z.enum(["android", "ios"]).default("android"),
     }),
});

export const unregisterPushTokenSchema = z.object({
     body: z.object({
          token: z.string().trim().min(10, "Push token is required"),
     }),
});
