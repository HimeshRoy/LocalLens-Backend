import { Router } from "express";
import { authenticate } from "../../middlewares/auth.middleware.js";
import { validate } from "../../middlewares/validate.middleware.js";
import {
  checkEmail,
  checkUsername,
  forgotPassword,
  login,
  register,
  resetPassword,
  sendRegisterOtp,
  verifyRegisterOtp,
  verifyResetOtp,
} from "./auth.controller.js";
import {
  checkEmailSchema,
  checkUsernameSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  sendRegisterOtpSchema,
  verifyRegisterOtpSchema,
  verifyResetOtpSchema,
} from "./auth.validation.js";

const router = Router();

router.get("/check-username", validate(checkUsernameSchema), checkUsername);
router.get("/check-email", validate(checkEmailSchema), checkEmail);

// Registration with Redis OTP verification
router.post(
  "/register/send-otp",
  validate(sendRegisterOtpSchema),
  sendRegisterOtp,
);
router.post(
  "/register/verify-otp",
  validate(verifyRegisterOtpSchema),
  verifyRegisterOtp,
);
router.post("/register", validate(registerSchema), register);

// Sign in
router.post("/login", validate(loginSchema), login);

// Forgot password with Redis OTP
router.post(
  "/forgot-password",
  validate(forgotPasswordSchema),
  forgotPassword,
);
router.post(
  "/verify-reset-otp",
  validate(verifyResetOtpSchema),
  verifyResetOtp,
);
router.post("/reset-password", validate(resetPasswordSchema), resetPassword);

router.get("/test", authenticate, (_req, res) => {
  res.json({
    success: true,
    message: "Middleware working",
  });
});

export default router;
