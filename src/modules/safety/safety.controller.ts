import { type Request, type Response } from "express";
import ApiResponse from "../../utils/ApiResponse.js";
import {
     blockUser,
     deleteUserAccountPermanently,
     listBlockedUsers,
     type SafetyServiceResult,
     submitReport,
     unblockUser,
} from "./safety.service.js";

const sendResult = (res: Response, result: SafetyServiceResult) => {
     res
          .status(result.statusCode)
          .json(new ApiResponse(result.success, result.message, result.data));
};

export const block = async (req: Request, res: Response): Promise<void> => {
     try {
          const result = await blockUser(
               req.user.userId,
               String(req.params.targetUserId),
          );
          sendResult(res, result);
     } catch (error) {
          console.error("Block Error:", error);
          res.status(500).json({ success: false, message: "Internal Server Error" });
     }
};

export const unblock = async (req: Request, res: Response): Promise<void> => {
     try {
          const result = await unblockUser(
               req.user.userId,
               String(req.params.targetUserId),
          );
          sendResult(res, result);
     } catch (error) {
          console.error("Unblock Error:", error);
          res.status(500).json({ success: false, message: "Internal Server Error" });
     }
};

export const getBlocked = async (
     req: Request,
     res: Response,
): Promise<void> => {
     try {
          const result = await listBlockedUsers(req.user.userId);
          sendResult(res, result);
     } catch (error) {
          console.error("List Blocked Error:", error);
          res.status(500).json({ success: false, message: "Internal Server Error" });
     }
};

export const report = async (req: Request, res: Response): Promise<void> => {
     try {
          const result = await submitReport(req.user.userId, req.body);
          sendResult(res, result);
     } catch (error) {
          console.error("Report Error:", error);
          res.status(500).json({ success: false, message: "Internal Server Error" });
     }
};

export const deleteMyAccount = async (
     req: Request,
     res: Response,
): Promise<void> => {
     try {
          const result = await deleteUserAccountPermanently(req.user.userId);
          sendResult(res, result);
     } catch (error) {
          console.error("Delete Account Error:", error);
          res.status(500).json({ success: false, message: "Internal Server Error" });
     }
};
