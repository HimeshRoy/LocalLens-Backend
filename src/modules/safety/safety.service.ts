import { isChatDbReady } from "../../config/chat-db.js";
import { prisma } from "../../config/prisma.js";
import { redis } from "../../config/redis.js";
import { ChatConversation, ChatMessage } from "../chat/chat.models.js";

export interface SafetyServiceResult<T = unknown> {
     statusCode: number;
     success: boolean;
     message: string;
     data?: T;
}

export const isBlockedBetween = async (
     userA: string,
     userB: string,
): Promise<boolean> => {
     if (userA === userB) return false;

     const existing = await prisma.block.findFirst({
          where: {
               OR: [
                    { blockerId: userA, blockedId: userB },
                    { blockerId: userB, blockedId: userA },
               ],
          },
          select: { id: true },
     });

     return Boolean(existing);
};

export const blockUser = async (
     blockerId: string,
     blockedId: string,
): Promise<SafetyServiceResult> => {
     if (blockerId === blockedId) {
          return {
               statusCode: 400,
               success: false,
               message: "You cannot block yourself.",
          };
     }

     const target = await prisma.user.findUnique({
          where: { id: blockedId },
          select: { id: true, isActive: true },
     });

     if (!target || !target.isActive) {
          return { statusCode: 404, success: false, message: "User not found." };
     }

     await prisma.$transaction(async (tx) => {
          await tx.block.upsert({
               where: { blockerId_blockedId: { blockerId, blockedId } },
               update: {},
               create: { blockerId, blockedId },
          });

          const [outAccepted, inAccepted] = await Promise.all([
               tx.follow.deleteMany({
                    where: {
                         followerId: blockerId,
                         followingId: blockedId,
                         status: "ACCEPTED",
                    },
               }),
               tx.follow.deleteMany({
                    where: {
                         followerId: blockedId,
                         followingId: blockerId,
                         status: "ACCEPTED",
                    },
               }),
          ]);

          await tx.follow.deleteMany({
               where: {
                    OR: [
                         { followerId: blockerId, followingId: blockedId },
                         { followerId: blockedId, followingId: blockerId },
                    ],
               },
          });

          if (outAccepted.count === 1) {
               await Promise.all([
                    tx.user.updateMany({
                         where: { id: blockerId, followingCount: { gt: 0 } },
                         data: { followingCount: { decrement: 1 } },
                    }),
                    tx.user.updateMany({
                         where: { id: blockedId, followersCount: { gt: 0 } },
                         data: { followersCount: { decrement: 1 } },
                    }),
               ]);
          }

          if (inAccepted.count === 1) {
               await Promise.all([
                    tx.user.updateMany({
                         where: { id: blockedId, followingCount: { gt: 0 } },
                         data: { followingCount: { decrement: 1 } },
                    }),
                    tx.user.updateMany({
                         where: { id: blockerId, followersCount: { gt: 0 } },
                         data: { followersCount: { decrement: 1 } },
                    }),
               ]);
          }
     });

     return {
          statusCode: 200,
          success: true,
          message: "User blocked.",
          data: { blockedId },
     };
};

export const unblockUser = async (
     blockerId: string,
     blockedId: string,
): Promise<SafetyServiceResult> => {
     await prisma.block.deleteMany({
          where: { blockerId, blockedId },
     });

     return {
          statusCode: 200,
          success: true,
          message: "User unblocked.",
          data: { blockedId },
     };
};

export const listBlockedUsers = async (
     userId: string,
): Promise<SafetyServiceResult> => {
     const rows = await prisma.block.findMany({
          where: { blockerId: userId },
          orderBy: { createdAt: "desc" },
          select: {
               createdAt: true,
               blocked: {
                    select: {
                         id: true,
                         fullName: true,
                         username: true,
                         avatar: true,
                    },
               },
          },
     });

     const items = rows.map((row) => ({
          ...row.blocked,
          blockedAt: row.createdAt,
     }));

     return {
          statusCode: 200,
          success: true,
          message: "Blocked users fetched.",
          data: items,
     };
};

export const submitReport = async (
     reporterId: string,
     payload: {
          targetType: "USER" | "PLACE" | "REVIEW" | "MESSAGE";
          targetId: string;
          reason:
          | "SPAM"
          | "HARASSMENT"
          | "INAPPROPRIATE_CONTENT"
          | "FAKE_OR_MISLEADING"
          | "CHILD_SAFETY"
          | "OTHER";
          details?: string;
     },
): Promise<SafetyServiceResult> => {
     if (payload.targetType === "USER" && payload.targetId === reporterId) {
          return {
               statusCode: 400,
               success: false,
               message: "You cannot report yourself.",
          };
     }

     const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
     const recentDuplicate = await prisma.report.findFirst({
          where: {
               reporterId,
               targetType: payload.targetType,
               targetId: payload.targetId,
               createdAt: { gte: since },
          },
          select: { id: true },
     });

     if (recentDuplicate) {
          return {
               statusCode: 200,
               success: true,
               message: "We already received your report and are reviewing it.",
               data: { reportId: recentDuplicate.id },
          };
     }

     const created = await prisma.report.create({
          data: {
               reporterId,
               targetType: payload.targetType,
               targetId: payload.targetId,
               reason: payload.reason,
               details: payload.details?.trim() || null,
          },
          select: { id: true, status: true, createdAt: true },
     });

     return {
          statusCode: 201,
          success: true,
          message: "Thank you. Your report has been submitted for review.",
          data: { reportId: created.id },
     };
};

export const deleteUserAccountPermanently = async (
     userId: string,
): Promise<SafetyServiceResult> => {
     const user = await prisma.user.findUnique({
          where: { id: userId },
          select: { id: true },
     });

     if (!user) {
          return { statusCode: 404, success: false, message: "Account not found." };
     }

     await prisma.$transaction(async (tx) => {
          const [followingRows, followerRows] = await Promise.all([
               tx.follow.findMany({
                    where: { followerId: userId, status: "ACCEPTED" },
                    select: { followingId: true },
               }),
               tx.follow.findMany({
                    where: { followingId: userId, status: "ACCEPTED" },
                    select: { followerId: true },
               }),
          ]);

          const followingIds = followingRows.map((r) => r.followingId);
          const followerIds = followerRows.map((r) => r.followerId);

          if (followingIds.length > 0) {
               await tx.user.updateMany({
                    where: { id: { in: followingIds }, followersCount: { gt: 0 } },
                    data: { followersCount: { decrement: 1 } },
               });
          }

          if (followerIds.length > 0) {
               await tx.user.updateMany({
                    where: { id: { in: followerIds }, followingCount: { gt: 0 } },
                    data: { followingCount: { decrement: 1 } },
               });
          }

          await Promise.all([
               tx.pushToken.deleteMany({ where: { userId } }),
               tx.follow.deleteMany({
                    where: { OR: [{ followerId: userId }, { followingId: userId }] },
               }),
               tx.block.deleteMany({
                    where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
               }),
               tx.report.deleteMany({ where: { reporterId: userId } }),
               tx.favorite.deleteMany({ where: { userId } }),
               tx.review.deleteMany({ where: { userId } }),
               tx.collection.deleteMany({ where: { userId } }),
               tx.businessClaim.deleteMany({ where: { userId } }),
          ]);

          await tx.place.deleteMany({ where: { createdById: userId } });
          await tx.user.delete({ where: { id: userId } });
     });

     if (isChatDbReady()) {
          try {
               const convs = await ChatConversation.find(
                    { participants: userId },
                    { _id: 1 },
               ).lean();
               const convIds = convs.map((c) => c._id);

               if (convIds.length > 0) {
                    await Promise.all([
                         ChatMessage.deleteMany({ conversationId: { $in: convIds } }),
                         ChatConversation.deleteMany({ _id: { $in: convIds } }),
                    ]);
               }
          } catch (err: any) {
               console.error("Chat DB Account Cleanup Error:", err?.message ?? err);
          }
     }

     await redis.del(`chat:sockets:${userId}`).catch(() => { });

     return {
          statusCode: 200,
          success: true,
          message: "Your account and associated data have been permanently deleted.",
     };
};
