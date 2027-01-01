import { Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma.js";
import {
     type FollowServiceResult,
     type FollowUserCard,
     type RelationshipLabel,
     type RelationshipSummary,
} from "./follow.types.js";
import { sendPushToUser } from "../../services/push.service.js";
import { isBlockedBetween } from "../safety/safety.service.js";


const USER_CARD_SELECT = {
     id: true,
     fullName: true,
     username: true,
     avatar: true,
     bio: true,
     isVerified: true,
     isPrivate: true,
     followersCount: true,
     followingCount: true,
} as const;

const buildRelationship = (
     viewerId: string,
     targetId: string,
     outgoingStatus?: "PENDING" | "ACCEPTED" | null,
     incomingStatus?: "PENDING" | "ACCEPTED" | null,
): RelationshipSummary => {
     if (viewerId === targetId) {
          return {
               status: "SELF",
               isFollowing: false,
               isRequested: false,
               followsYou: false,
               hasIncomingRequest: false,
               isFriend: false,
               canMessage: false,
          };
     }

     const isFollowing = outgoingStatus === "ACCEPTED";
     const isRequested = outgoingStatus === "PENDING";
     const followsYou = incomingStatus === "ACCEPTED";
     const hasIncomingRequest = incomingStatus === "PENDING";
     const isFriend = isFollowing && followsYou;

     let status: RelationshipLabel = "NONE";
     if (isFriend) {
          status = "FRIENDS";
     } else if (isFollowing) {
          status = "FOLLOWING";
     } else if (isRequested) {
          status = "REQUESTED";
     } else if (followsYou) {
          status = "FOLLOWS_YOU";
     }

     return {
          status,
          isFollowing,
          isRequested,
          followsYou,
          hasIncomingRequest,
          isFriend,
          canMessage: isFriend,
     };
};

// Reusable helper for user profile & chat modules
export const getRelationshipBetween = async (
     viewerId: string,
     targetUserId: string,
): Promise<RelationshipSummary> => {
     if (viewerId === targetUserId) {
          return buildRelationship(viewerId, targetUserId);
     }

     const [outgoing, incoming] = await Promise.all([
          prisma.follow.findUnique({
               where: {
                    followerId_followingId: {
                         followerId: viewerId,
                         followingId: targetUserId,
                    },
               },
               select: { status: true },
          }),
          prisma.follow.findUnique({
               where: {
                    followerId_followingId: {
                         followerId: targetUserId,
                         followingId: viewerId,
                    },
               },
               select: { status: true },
          }),
     ]);

     return buildRelationship(
          viewerId,
          targetUserId,
          outgoing?.status ?? null,
          incoming?.status ?? null,
     );
};

type RelationshipMap = Map<string, RelationshipSummary>;

// Batch-fetches viewer's relationship with a page of users (2 indexed queries, 0 N+1)
const getRelationshipsMap = async (
     viewerId: string,
     targetIds: string[],
): Promise<RelationshipMap> => {
     const uniqueIds: string[] = Array.from(
          new Set(targetIds.filter((id: string) => id !== viewerId)),
     );
     const result: RelationshipMap = new Map();

     if (uniqueIds.length === 0) {
          return result;
     }

     const [outgoingRows, incomingRows] = await Promise.all([
          prisma.follow.findMany({
               where: { followerId: viewerId, followingId: { in: uniqueIds } },
               select: { followingId: true, status: true },
          }),
          prisma.follow.findMany({
               where: { followerId: { in: uniqueIds }, followingId: viewerId },
               select: { followerId: true, status: true },
          }),
     ]);

     const outMap = new Map(outgoingRows.map((r) => [r.followingId, r.status]));
     const inMap = new Map(incomingRows.map((r) => [r.followerId, r.status]));

     for (const id of uniqueIds) {
          result.set(
               id,
               buildRelationship(
                    viewerId,
                    id,
                    outMap.get(id) ?? null,
                    inMap.get(id) ?? null,
               ),
          );
     }

     return result;
};


const canViewSocialList = async (
     viewerId: string,
     targetUserId: string,
): Promise<{ allowed: boolean; exists: boolean }> => {
     const target = await prisma.user.findUnique({
          where: { id: targetUserId },
          select: { id: true, isActive: true, isPrivate: true },
     });

     if (!target || !target.isActive) {
          return { allowed: false, exists: false };
     }

     if (viewerId === targetUserId || !target.isPrivate) {
          return { allowed: true, exists: true };
     }

     const relation = await prisma.follow.findUnique({
          where: {
               followerId_followingId: {
                    followerId: viewerId,
                    followingId: targetUserId,
               },
          },
          select: { status: true },
     });

     return { allowed: relation?.status === "ACCEPTED", exists: true };
};

export const followUser = async (
     currentUserId: string,
     targetUserId: string,
): Promise<FollowServiceResult> => {
     if (currentUserId === targetUserId) {
          return {
               statusCode: 400,
               success: false,
               message: "You cannot follow yourself.",
          };
     }

     if (await isBlockedBetween(currentUserId, targetUserId)) {
          return {
               statusCode: 403,
               success: false,
               message: "You cannot follow this user.",
          };
     }


     const target = await prisma.user.findUnique({
          where: { id: targetUserId },
          select: { id: true, isActive: true, isPrivate: true },
     });

     if (!target || !target.isActive) {
          return {
               statusCode: 404,
               success: false,
               message: "User not found.",
          };
     }

     const desiredStatus = target.isPrivate ? "PENDING" : "ACCEPTED";

     try {
          await prisma.$transaction(async (tx) => {
               const existing = await tx.follow.findUnique({
                    where: {
                         followerId_followingId: {
                              followerId: currentUserId,
                              followingId: targetUserId,
                         },
                    },
                    select: { id: true, status: true },
               });

               if (existing) {
                    return;
               }

               await tx.follow.create({
                    data: {
                         followerId: currentUserId,
                         followingId: targetUserId,
                         status: desiredStatus,
                    },
               });

               if (desiredStatus === "ACCEPTED") {
                    await Promise.all([
                         tx.user.update({
                              where: { id: currentUserId },
                              data: { followingCount: { increment: 1 } },
                         }),
                         tx.user.update({
                              where: { id: targetUserId },
                              data: { followersCount: { increment: 1 } },
                         }),
                    ]);
               }
          });
     } catch (error) {
          // Handle simultaneous double-tap gracefully
          if (
               !(error instanceof Prisma.PrismaClientKnownRequestError) ||
               error.code !== "P2002"
          ) {
               throw error;
          }
     }

     const relationship = await getRelationshipBetween(currentUserId, targetUserId);
     const message = relationship.isFriend
          ? "You are now friends!"
          : relationship.isRequested
               ? "Follow request sent."
               : "Following user.";

     void (async () => {
          const actor = await prisma.user.findUnique({
               where: { id: currentUserId },
               select: { fullName: true, username: true },
          });
          if (!actor) return;

          if (relationship.isRequested) {
               await sendPushToUser(targetUserId, {
                    title: "New Follow Request",
                    body: `${actor.fullName} (@${actor.username}) requested to follow you.`,
                    channelId: "social",
                    data: {
                         type: "FOLLOW_REQUEST",
                         username: actor.username,
                    },
               });
          } else if (relationship.isFriend) {
               await sendPushToUser(targetUserId, {
                    title: "You're Now Friends!",
                    body: `${actor.fullName} followed you back — you can message each other now.`,
                    channelId: "social",
                    data: {
                         type: "NEW_FRIEND",
                         username: actor.username,
                    },
               });
          }
     })();

     return {
          statusCode: 200,
          success: true,
          message,
          data: { relationship },
     };
};

export const unfollowUser = async (
     currentUserId: string,
     targetUserId: string,
): Promise<FollowServiceResult> => {
     if (currentUserId === targetUserId) {
          return {
               statusCode: 400,
               success: false,
               message: "Invalid operation.",
          };
     }

     let wasRequested = false;

     await prisma.$transaction(async (tx) => {
          // Delete ACCEPTED follow first so counters only decrement if an accepted row was removed
          const acceptedRemoved = await tx.follow.deleteMany({
               where: {
                    followerId: currentUserId,
                    followingId: targetUserId,
                    status: "ACCEPTED",
               },
          });

          if (acceptedRemoved.count === 1) {
               await Promise.all([
                    tx.user.updateMany({
                         where: { id: currentUserId, followingCount: { gt: 0 } },
                         data: { followingCount: { decrement: 1 } },
                    }),
                    tx.user.updateMany({
                         where: { id: targetUserId, followersCount: { gt: 0 } },
                         data: { followersCount: { decrement: 1 } },
                    }),
               ]);
               return;
          }

          const pendingRemoved = await tx.follow.deleteMany({
               where: {
                    followerId: currentUserId,
                    followingId: targetUserId,
                    status: "PENDING",
               },
          });

          wasRequested = pendingRemoved.count > 0;
     });

     const relationship = await getRelationshipBetween(currentUserId, targetUserId);

     return {
          statusCode: 200,
          success: true,
          message: wasRequested ? "Follow request cancelled." : "Unfollowed user.",
          data: { relationship },
     };
};

export const removeFollower = async (
     currentUserId: string,
     followerId: string,
): Promise<FollowServiceResult> => {
     if (currentUserId === followerId) {
          return {
               statusCode: 400,
               success: false,
               message: "Invalid operation.",
          };
     }

     await prisma.$transaction(async (tx) => {
          const removed = await tx.follow.deleteMany({
               where: {
                    followerId,
                    followingId: currentUserId,
                    status: "ACCEPTED",
               },
          });

          if (removed.count === 1) {
               await Promise.all([
                    tx.user.updateMany({
                         where: { id: followerId, followingCount: { gt: 0 } },
                         data: { followingCount: { decrement: 1 } },
                    }),
                    tx.user.updateMany({
                         where: { id: currentUserId, followersCount: { gt: 0 } },
                         data: { followersCount: { decrement: 1 } },
                    }),
               ]);
          }
     });

     const relationship = await getRelationshipBetween(currentUserId, followerId);

     return {
          statusCode: 200,
          success: true,
          message: "Follower removed.",
          data: { relationship },
     };
};

export const acceptFollowRequest = async (
     currentUserId: string,
     followerId: string,
): Promise<FollowServiceResult> => {
     const accepted = await prisma.$transaction(async (tx) => {
          const updated = await tx.follow.updateMany({
               where: {
                    followerId,
                    followingId: currentUserId,
                    status: "PENDING",
               },
               data: { status: "ACCEPTED" },
          });

          if (updated.count === 0) {
               return false;
          }

          await Promise.all([
               tx.user.update({
                    where: { id: followerId },
                    data: { followingCount: { increment: 1 } },
               }),
               tx.user.update({
                    where: { id: currentUserId },
                    data: { followersCount: { increment: 1 } },
               }),
          ]);

          return true;
     });

     if (!accepted) {
          return {
               statusCode: 404,
               success: false,
               message: "Follow request not found or already handled.",
          };
     }

     const relationship = await getRelationshipBetween(currentUserId, followerId);

     void (async () => {
          const approver = await prisma.user.findUnique({
               where: { id: currentUserId },
               select: { fullName: true, username: true },
          });
          if (!approver) return;

          await sendPushToUser(followerId, {
               title: "Follow Request Accepted",
               body: `${approver.fullName} (@${approver.username}) accepted your follow request.`,
               channelId: "social",
               data: {
                    type: "FOLLOW_ACCEPTED",
                    username: approver.username,
               },
          });
     })();

     return {
          statusCode: 200,
          success: true,
          message: relationship.isFriend
               ? "Request accepted — you are now friends!"
               : "Follow request accepted.",
          data: { relationship },
     };
};

export const rejectFollowRequest = async (
     currentUserId: string,
     followerId: string,
): Promise<FollowServiceResult> => {
     const deleted = await prisma.follow.deleteMany({
          where: {
               followerId,
               followingId: currentUserId,
               status: "PENDING",
          },
     });

     if (deleted.count === 0) {
          return {
               statusCode: 404,
               success: false,
               message: "Follow request not found.",
          };
     }

     const relationship = await getRelationshipBetween(currentUserId, followerId);

     return {
          statusCode: 200,
          success: true,
          message: "Follow request declined.",
          data: { relationship },
     };
};

export const getIncomingFollowRequests = async (
     currentUserId: string,
     cursor?: string,
     limit = 20,
): Promise<FollowServiceResult> => {
     const rows = await prisma.follow.findMany({
          where: {
               followingId: currentUserId,
               status: "PENDING",
               follower: { isActive: true },
          },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: limit + 1,
          ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
          select: {
               id: true,
               createdAt: true,
               follower: { select: USER_CARD_SELECT },
          },
     });

     const hasMore = rows.length > limit;
     const pageRows = hasMore ? rows.slice(0, limit) : rows;
     const nextCursor = hasMore ? pageRows[pageRows.length - 1]?.id ?? null : null;

     const relMap = await getRelationshipsMap(
          currentUserId,
          pageRows.map((r) => r.follower.id),
     );

     const items: FollowUserCard[] = pageRows.map((row) => ({
          ...row.follower,
          followedAt: row.createdAt,
          relationship:
               relMap.get(row.follower.id) ??
               buildRelationship(currentUserId, row.follower.id),
     }));

     return {
          statusCode: 200,
          success: true,
          message: "Follow requests fetched.",
          data: { items, nextCursor, hasMore },
     };
};

export const getFollowStatus = async (
     currentUserId: string,
     targetUserId: string,
): Promise<FollowServiceResult> => {
     const relationship = await getRelationshipBetween(currentUserId, targetUserId);
     return {
          statusCode: 200,
          success: true,
          message: "Relationship fetched.",
          data: { relationship },
     };
};

export const getUserFollowers = async (
     viewerId: string,
     targetUserId: string,
     cursor?: string,
     limit = 20,
): Promise<FollowServiceResult> => {
     const access = await canViewSocialList(viewerId, targetUserId);
     if (!access.exists) {
          return { statusCode: 404, success: false, message: "User not found." };
     }
     if (!access.allowed) {
          return {
               statusCode: 403,
               success: false,
               message: "This account is private.",
          };
     }

     const rows = await prisma.follow.findMany({
          where: {
               followingId: targetUserId,
               status: "ACCEPTED",
               follower: { isActive: true },
          },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: limit + 1,
          ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
          select: {
               id: true,
               createdAt: true,
               follower: { select: USER_CARD_SELECT },
          },
     });

     const hasMore = rows.length > limit;
     const pageRows = hasMore ? rows.slice(0, limit) : rows;
     const nextCursor = hasMore ? pageRows[pageRows.length - 1]?.id ?? null : null;

     const relMap = await getRelationshipsMap(
          viewerId,
          pageRows.map((r) => r.follower.id),
     );

     const items: FollowUserCard[] = pageRows.map((row) => ({
          ...row.follower,
          followedAt: row.createdAt,
          relationship:
               relMap.get(row.follower.id) ??
               buildRelationship(viewerId, row.follower.id),
     }));

     return {
          statusCode: 200,
          success: true,
          message: "Followers fetched.",
          data: { items, nextCursor, hasMore },
     };
};

export const getUserFollowing = async (
     viewerId: string,
     targetUserId: string,
     cursor?: string,
     limit = 20,
): Promise<FollowServiceResult> => {
     const access = await canViewSocialList(viewerId, targetUserId);
     if (!access.exists) {
          return { statusCode: 404, success: false, message: "User not found." };
     }
     if (!access.allowed) {
          return {
               statusCode: 403,
               success: false,
               message: "This account is private.",
          };
     }

     const rows = await prisma.follow.findMany({
          where: {
               followerId: targetUserId,
               status: "ACCEPTED",
               following: { isActive: true },
          },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: limit + 1,
          ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
          select: {
               id: true,
               createdAt: true,
               following: { select: USER_CARD_SELECT },
          },
     });

     const hasMore = rows.length > limit;
     const pageRows = hasMore ? rows.slice(0, limit) : rows;
     const nextCursor = hasMore ? pageRows[pageRows.length - 1]?.id ?? null : null;

     const relMap = await getRelationshipsMap(
          viewerId,
          pageRows.map((r) => r.following.id),
     );

     const items: FollowUserCard[] = pageRows.map((row) => ({
          ...row.following,
          followedAt: row.createdAt,
          relationship:
               relMap.get(row.following.id) ??
               buildRelationship(viewerId, row.following.id),
     }));

     return {
          statusCode: 200,
          success: true,
          message: "Following fetched.",
          data: { items, nextCursor, hasMore },
     };
};

export const getUserFriends = async (
     viewerId: string,
     targetUserId: string,
     cursor?: string,
     limit = 20,
): Promise<FollowServiceResult> => {
     const access = await canViewSocialList(viewerId, targetUserId);
     if (!access.exists) {
          return { statusCode: 404, success: false, message: "User not found." };
     }
     if (!access.allowed) {
          return {
               statusCode: 403,
               success: false,
               message: "This account is private.",
          };
     }

     // Mutual accepted follows = Friends
     const rows = await prisma.follow.findMany({
          where: {
               followerId: targetUserId,
               status: "ACCEPTED",
               following: {
                    isActive: true,
                    following: {
                         some: {
                              followingId: targetUserId,
                              status: "ACCEPTED",
                         },
                    },
               },
          },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: limit + 1,
          ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
          select: {
               id: true,
               createdAt: true,
               following: { select: USER_CARD_SELECT },
          },
     });

     const hasMore = rows.length > limit;
     const pageRows = hasMore ? rows.slice(0, limit) : rows;
     const nextCursor = hasMore ? pageRows[pageRows.length - 1]?.id ?? null : null;

     const relMap = await getRelationshipsMap(
          viewerId,
          pageRows.map((r) => r.following.id),
     );

     const items: FollowUserCard[] = pageRows.map((row) => ({
          ...row.following,
          followedAt: row.createdAt,
          relationship:
               relMap.get(row.following.id) ??
               buildRelationship(viewerId, row.following.id),
     }));

     return {
          statusCode: 200,
          success: true,
          message: "Friends fetched.",
          data: { items, nextCursor, hasMore },
     };
};
