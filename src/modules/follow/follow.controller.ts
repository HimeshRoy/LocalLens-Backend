import { type Request, type Response } from "express";
import ApiResponse from "../../utils/ApiResponse.js";
import {
     acceptFollowRequest,
     followUser,
     getFollowStatus,
     getIncomingFollowRequests,
     getUserFollowers,
     getUserFollowing,
     getUserFriends,
     rejectFollowRequest,
     removeFollower,
     unfollowUser,
} from "./follow.service.js";
import { type FollowServiceResult } from "./follow.types.js";

const getAuthUserId = (req: Request): string | null => {
     const user = req.user as { userId?: string; id?: string } | undefined;
     return user?.userId ?? user?.id ?? null;
};

const sendResult = (res: Response, result: FollowServiceResult) => {
     res
          .status(result.statusCode)
          .json(new ApiResponse(result.success, result.message, result.data));
};

const parsePagination = (req: Request) => {
     const cursor =
          typeof req.query.cursor === "string" && req.query.cursor.trim()
               ? req.query.cursor.trim()
               : undefined;
     const parsedLimit = Number(req.query.limit);
     const limit =
          Number.isFinite(parsedLimit) && parsedLimit >= 1
               ? Math.min(parsedLimit, 50)
               : 20;
     return { cursor, limit };
};

export const follow = async (req: Request, res: Response): Promise<void> => {
     try {
          const currentUserId = getAuthUserId(req);
          if (!currentUserId) {
               res.status(401).json({ success: false, message: "Unauthorized" });
               return;
          }

          const result = await followUser(
               currentUserId,
               String(req.params.targetUserId),
          );
          sendResult(res, result);
     } catch (error) {
          console.error("Follow Error:", error);
          res.status(500).json({ success: false, message: "Internal Server Error" });
     }
};

export const unfollow = async (req: Request, res: Response): Promise<void> => {
     try {
          const currentUserId = getAuthUserId(req);
          if (!currentUserId) {
               res.status(401).json({ success: false, message: "Unauthorized" });
               return;
          }

          const result = await unfollowUser(
               currentUserId,
               String(req.params.targetUserId),
          );
          sendResult(res, result);
     } catch (error) {
          console.error("Unfollow Error:", error);
          res.status(500).json({ success: false, message: "Internal Server Error" });
     }
};

export const removeUserFollower = async (
     req: Request,
     res: Response,
): Promise<void> => {
     try {
          const currentUserId = getAuthUserId(req);
          if (!currentUserId) {
               res.status(401).json({ success: false, message: "Unauthorized" });
               return;
          }

          const result = await removeFollower(
               currentUserId,
               String(req.params.followerId),
          );
          sendResult(res, result);
     } catch (error) {
          console.error("Remove Follower Error:", error);
          res.status(500).json({ success: false, message: "Internal Server Error" });
     }
};

export const listIncomingRequests = async (
     req: Request,
     res: Response,
): Promise<void> => {
     try {
          const currentUserId = getAuthUserId(req);
          if (!currentUserId) {
               res.status(401).json({ success: false, message: "Unauthorized" });
               return;
          }

          const { cursor, limit } = parsePagination(req);
          const result = await getIncomingFollowRequests(currentUserId, cursor, limit);
          sendResult(res, result);
     } catch (error) {
          console.error("List Requests Error:", error);
          res.status(500).json({ success: false, message: "Internal Server Error" });
     }
};

export const acceptRequest = async (
     req: Request,
     res: Response,
): Promise<void> => {
     try {
          const currentUserId = getAuthUserId(req);
          if (!currentUserId) {
               res.status(401).json({ success: false, message: "Unauthorized" });
               return;
          }

          const result = await acceptFollowRequest(
               currentUserId,
               String(req.params.followerId),
          );
          sendResult(res, result);
     } catch (error) {
          console.error("Accept Request Error:", error);
          res.status(500).json({ success: false, message: "Internal Server Error" });
     }
};

export const rejectRequest = async (
     req: Request,
     res: Response,
): Promise<void> => {
     try {
          const currentUserId = getAuthUserId(req);
          if (!currentUserId) {
               res.status(401).json({ success: false, message: "Unauthorized" });
               return;
          }

          const result = await rejectFollowRequest(
               currentUserId,
               String(req.params.followerId),
          );
          sendResult(res, result);
     } catch (error) {
          console.error("Reject Request Error:", error);
          res.status(500).json({ success: false, message: "Internal Server Error" });
     }
};

export const status = async (req: Request, res: Response): Promise<void> => {
     try {
          const currentUserId = getAuthUserId(req);
          if (!currentUserId) {
               res.status(401).json({ success: false, message: "Unauthorized" });
               return;
          }

          const result = await getFollowStatus(
               currentUserId,
               String(req.params.targetUserId),
          );
          sendResult(res, result);
     } catch (error) {
          console.error("Follow Status Error:", error);
          res.status(500).json({ success: false, message: "Internal Server Error" });
     }
};

export const listFollowers = async (
     req: Request,
     res: Response,
): Promise<void> => {
     try {
          const currentUserId = getAuthUserId(req);
          if (!currentUserId) {
               res.status(401).json({ success: false, message: "Unauthorized" });
               return;
          }

          const { cursor, limit } = parsePagination(req);
          const result = await getUserFollowers(
               currentUserId,
               String(req.params.userId),
               cursor,
               limit,
          );
          sendResult(res, result);
     } catch (error) {
          console.error("List Followers Error:", error);
          res.status(500).json({ success: false, message: "Internal Server Error" });
     }
};

export const listFollowing = async (
     req: Request,
     res: Response,
): Promise<void> => {
     try {
          const currentUserId = getAuthUserId(req);
          if (!currentUserId) {
               res.status(401).json({ success: false, message: "Unauthorized" });
               return;
          }

          const { cursor, limit } = parsePagination(req);
          const result = await getUserFollowing(
               currentUserId,
               String(req.params.userId),
               cursor,
               limit,
          );
          sendResult(res, result);
     } catch (error) {
          console.error("List Following Error:", error);
          res.status(500).json({ success: false, message: "Internal Server Error" });
     }
};

export const listFriends = async (
     req: Request,
     res: Response,
): Promise<void> => {
     try {
          const currentUserId = getAuthUserId(req);
          if (!currentUserId) {
               res.status(401).json({ success: false, message: "Unauthorized" });
               return;
          }

          const { cursor, limit } = parsePagination(req);
          const result = await getUserFriends(
               currentUserId,
               String(req.params.userId),
               cursor,
               limit,
          );
          sendResult(res, result);
     } catch (error) {
          console.error("List Friends Error:", error);
          res.status(500).json({ success: false, message: "Internal Server Error" });
     }
};
