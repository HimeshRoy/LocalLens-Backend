import { type Request, type Response } from "express";
import { Expo } from "expo-server-sdk";
import { prisma } from "../../config/prisma.js";
import ApiResponse from "../../utils/ApiResponse.js";

export const registerPushToken = async (
     req: Request,
     res: Response,
): Promise<void> => {
     try {
          const userId = req.user.userId;
          const { token, platform } = req.body as {
               token: string;
               platform: "android" | "ios";
          };

          if (!Expo.isExpoPushToken(token)) {
               res
                    .status(400)
                    .json(new ApiResponse(false, "Invalid Expo push token format."));
               return;
          }

          // Reassigns the token if another account previously used this physical device
          await prisma.pushToken.upsert({
               where: { token },
               update: { userId, platform },
               create: { userId, token, platform },
          });

          res.status(200).json(new ApiResponse(true, "Push token registered."));
     } catch (error) {
          console.error("Register Push Token Error:", error);
          res.status(500).json({ success: false, message: "Internal Server Error" });
     }
};

export const unregisterPushToken = async (
     req: Request,
     res: Response,
): Promise<void> => {
     try {
          const userId = req.user.userId;
          const { token } = req.body as { token: string };

          await prisma.pushToken.deleteMany({
               where: { token, userId },
          });

          res.status(200).json(new ApiResponse(true, "Push token removed."));
     } catch (error) {
          console.error("Unregister Push Token Error:", error);
          res.status(500).json({ success: false, message: "Internal Server Error" });
     }
};
