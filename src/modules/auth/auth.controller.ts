import { type Request, type Response } from "express";
import ApiResponse from "../../utils/ApiResponse.js";
import {
  checkEmailAvailability,
  checkUsernameAvailability,
  loginUser,
  registerUser,
  resetUserPassword,
  sendPasswordResetOtp,
  sendRegistrationOtp,
  verifyPasswordResetOtp,
  verifyRegistrationOtp,
} from "./auth.service.js";
import { type AuthServiceResult } from "./auth.types.js";

const sendServiceResponse = (res: Response, result: AuthServiceResult) => {
  res
    .status(result.statusCode)
    .json(new ApiResponse(result.success, result.message, result.data));
};

export const sendRegisterOtp = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const result = await sendRegistrationOtp(req.body);
    sendServiceResponse(res, result);
  } catch (error) {
    console.error("Send Register OTP Error:", error);
    res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

export const verifyRegisterOtp = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const result = await verifyRegistrationOtp(req.body);
    sendServiceResponse(res, result);
  } catch (error) {
    console.error("Verify Register OTP Error:", error);
    res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

export const register = async (req: Request, res: Response): Promise<void> => {
  try {
    const result = await registerUser(req.body);
    sendServiceResponse(res, result);
  } catch (error) {
    console.error("Register Error:", error);
    res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

export const login = async (req: Request, res: Response): Promise<void> => {
  try {
    const result = await loginUser(req.body);
    sendServiceResponse(res, result);
  } catch (error) {
    console.error("Login Error:", error);
    res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

export const forgotPassword = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const result = await sendPasswordResetOtp(req.body);
    sendServiceResponse(res, result);
  } catch (error) {
    console.error("Forgot Password Error:", error);
    res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

export const verifyResetOtp = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const result = await verifyPasswordResetOtp(req.body);
    sendServiceResponse(res, result);
  } catch (error) {
    console.error("Verify Reset OTP Error:", error);
    res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

export const resetPassword = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const result = await resetUserPassword(req.body);
    sendServiceResponse(res, result);
  } catch (error) {
    console.error("Reset Password Error:", error);
    res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

export const checkUsername = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const username = req.query.username as string;
    const result = await checkUsernameAvailability(username);
    sendServiceResponse(res, result);
  } catch (error) {
    console.error("Check Username Error:", error);
    res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

export const checkEmail = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const email = req.query.email as string;
    const result = await checkEmailAvailability(email);
    sendServiceResponse(res, result);
  } catch (error) {
    console.error("Check Email Error:", error);
    res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};
