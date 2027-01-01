import { type Request, type Response } from "express";

import ApiResponse from "../../utils/ApiResponse.js";
import { verifyToken } from "../../utils/jwt.js";
import {
  getMyCollections,
  getMyFavorites,
  getMyPlaces,
  getMyProfile,
  getMyReviews,
  getPublicProfile,
  searchUsers,
  updateProfile,
  uploadAvatar,
} from "./user.service.js";

const getOptionalViewerId = (req: Request): string | null => {
  const existing = (req.user as { userId?: string } | undefined)?.userId;
  if (existing) return existing;

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null;
  }

  try {
    const token = authHeader.split(" ")[1];
    const decoded = verifyToken(token);
    return decoded?.userId ?? null;
  } catch {
    return null;
  }
};

export const getMe = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user.userId;
    const result = await getMyProfile(userId);
    const statusCode = result.success ? 200 : 404;
    res
      .status(statusCode)
      .json(new ApiResponse(result.success, result.message, result.data));
  } catch (error) {
    console.error("Get Me Error:", error);
    res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

export const updateMe = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user.userId;
    const result = await updateProfile(userId, req.body);
    const statusCode = result.success ? 200 : 400;
    res
      .status(statusCode)
      .json(new ApiResponse(result.success, result.message, result.data));
  } catch (error) {
    console.error("Update Me Error:", error);
    res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

export const uploadMyAvatar = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const userId = req.user.userId;
    const result = await uploadAvatar(userId, req.file as Express.Multer.File);
    const statusCode = result.success ? 200 : 400;
    res
      .status(statusCode)
      .json(new ApiResponse(result.success, result.message, result.data));
  } catch (error) {
    console.error("Upload Avatar Error:", error);
    res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

export const search = async (req: Request, res: Response): Promise<void> => {
  try {
    const viewerId = req.user.userId;
    const q = String(req.query.q ?? "");
    const limit = Number(req.query.limit) || 15;
    const result = await searchUsers(viewerId, q, limit);
    res
      .status(200)
      .json(new ApiResponse(result.success, result.message, result.data));
  } catch (error) {
    console.error("Search Users Error:", error);
    res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

export const getProfile = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const username = String(req.params.username ?? "");
    const viewerId = getOptionalViewerId(req);
    const result = await getPublicProfile(username, viewerId);
    const statusCode = result.success ? 200 : 404;
    res
      .status(statusCode)
      .json(new ApiResponse(result.success, result.message, result.data));
  } catch (error) {
    console.error("Get Public Profile Error:", error);
    res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

export const getPlaces = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const userId = req.user.userId;
    const result = await getMyPlaces(userId);
    res
      .status(result.success ? 200 : 400)
      .json(new ApiResponse(result.success, result.message, result.data));
  } catch (error) {
    console.error("Get Places Error:", error);
    res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

export const getReviews = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const userId = req.user.userId;
    const result = await getMyReviews(userId);
    res
      .status(result.success ? 200 : 400)
      .json(new ApiResponse(result.success, result.message, result.data));
  } catch (error) {
    console.error("Get Reviews Error:", error);
    res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

export const getCollections = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const userId = req.user.userId;
    const result = await getMyCollections(userId);
    res
      .status(result.success ? 200 : 400)
      .json(new ApiResponse(result.success, result.message, result.data));
  } catch (error) {
    console.error("Get Collections Error:", error);
    res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

export const getFavorites = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const userId = req.user.userId;
    const result = await getMyFavorites(userId);
    res
      .status(result.success ? 200 : 400)
      .json(new ApiResponse(result.success, result.message, result.data));
  } catch (error) {
    console.error("Get Favorites Error:", error);
    res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};
