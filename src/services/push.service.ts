import { Expo, type ExpoPushMessage } from "expo-server-sdk";
import { prisma } from "../config/prisma.js";

const expo = new Expo({
     ...(process.env.EXPO_ACCESS_TOKEN
          ? { accessToken: process.env.EXPO_ACCESS_TOKEN }
          : {}),
});

export interface PushNotificationPayload {
     title: string;
     body: string;
     channelId?: "messages" | "social";
     data?: Record<string, string>;
}

export const sendPushToUser = async (
     userId: string,
     payload: PushNotificationPayload,
): Promise<void> => {
     try {
          const tokenRows = await prisma.pushToken.findMany({
               where: { userId },
               select: { token: true },
          });

          if (tokenRows.length === 0) return;

          const validTokens: string[] = [];
          const invalidTokens: string[] = [];

          for (const row of tokenRows) {
               if (Expo.isExpoPushToken(row.token)) {
                    validTokens.push(row.token);
               } else {
                    invalidTokens.push(row.token);
               }
          }

          if (invalidTokens.length > 0) {
               await prisma.pushToken.deleteMany({
                    where: { token: { in: invalidTokens } },
               });
          }

          if (validTokens.length === 0) return;

          const messages: ExpoPushMessage[] = validTokens.map((to) => ({
               to,
               sound: "default",
               title: payload.title,
               body: payload.body,
               channelId: payload.channelId ?? "messages",
               priority: "high",
               data: payload.data ?? {},
          }));

          const chunks = expo.chunkPushNotifications(messages);
          const deadTokens: string[] = [];

          for (const chunk of chunks) {
               const tickets = await expo.sendPushNotificationsAsync(chunk);

               tickets.forEach((ticket, index) => {
                    if (
                         ticket.status === "error" &&
                         ticket.details?.error === "DeviceNotRegistered"
                    ) {
                         const failedToken = chunk[index]?.to;
                         if (typeof failedToken === "string") {
                              deadTokens.push(failedToken);
                         }
                    }
               });
          }

          if (deadTokens.length > 0) {
               await prisma.pushToken.deleteMany({
                    where: { token: { in: deadTokens } },
               });
          }
     } catch (error: any) {
          console.error("Push Send Error:", error?.message ?? error);
     }
};
