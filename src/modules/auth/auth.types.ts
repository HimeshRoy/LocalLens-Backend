export interface RegisterUserInput {
  fullName: string;
  username: string;
  email: string;
  password: string;
  verificationToken: string;
}

export interface LoginUserInput {
  identifier: string;
  password: string;
}

export interface EmailOtpInput {
  email: string;
}

export interface VerifyOtpInput {
  email: string;
  otp: string;
}

export interface ResetPasswordInput {
  email: string;
  resetToken: string;
  newPassword: string;
}

export interface AuthServiceResult<T = unknown> {
  statusCode: number;
  success: boolean;
  message: string;
  data?: T;
}
