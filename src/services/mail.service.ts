import "dotenv/config";
import nodemailer from "nodemailer";

const smtpPort = Number(process.env.SMTP_PORT || 465);

const transporter = nodemailer.createTransport({
     host: process.env.SMTP_HOST || "smtp.gmail.com",
     port: smtpPort,
     secure: smtpPort === 465,
     auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
     },
});

const getFromAddress = () => {
     const name = process.env.MAIL_FROM_NAME || "LocalLens";
     const user = process.env.SMTP_USER || "";
     return `"${name}" <${user}>`;
};

const renderOtpEmailHtml = ({
     eyebrow,
     heading,
     body,
     otp,
     footerNote,
}: {
     eyebrow: string;
     heading: string;
     body: string;
     otp: string;
     footerNote: string;
}) => `
<!DOCTYPE html>
<html lang="en">
  <body style="margin:0;padding:0;background-color:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;background-color:#ffffff;border:1px solid #e4e4e7;border-radius:20px;overflow:hidden;">
            <tr>
              <td style="padding:28px 28px 8px 28px;">
                <div style="font-size:22px;font-weight:800;letter-spacing:-0.6px;color:#1D4ED8;">LocalLens</div>
                <div style="margin-top:16px;font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:#71717a;">${eyebrow}</div>
                <h1 style="margin:6px 0 0 0;font-size:22px;font-weight:800;letter-spacing:-0.4px;color:#09090b;">${heading}</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:12px 28px 0 28px;font-size:14px;line-height:22px;color:#52525b;">
                ${body}
              </td>
            </tr>
            <tr>
              <td style="padding:22px 28px;">
                <div style="background-color:#f4f4f5;border:1px solid #e4e4e7;border-radius:14px;padding:18px;text-align:center;">
                  <div style="font-size:32px;font-weight:800;letter-spacing:8px;color:#09090b;font-family:'Courier New',Courier,monospace;">${otp}</div>
                  <div style="margin-top:8px;font-size:12px;color:#71717a;">Expires in 10 minutes</div>
                </div>
              </td>
            </tr>
            <tr>
              <td style="padding:0 28px 26px 28px;font-size:12px;line-height:18px;color:#71717a;border-top:1px solid #f4f4f5;padding-top:16px;">
                ${footerNote}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>
`;

export const sendRegisterOtpEmail = async (email: string, otp: string) => {
     const html = renderOtpEmailHtml({
          eyebrow: "Email Verification",
          heading: "Verify your email address",
          body: "Enter this 6-digit code in the LocalLens app to verify your email and finish creating your account.",
          otp,
          footerNote:
               "If you didn't start creating a LocalLens account, you can safely ignore this email.",
     });

     await transporter.sendMail({
          from: getFromAddress(),
          to: email,
          subject: `${otp} is your LocalLens verification code`,
          text: `Your LocalLens verification code is ${otp}. It expires in 10 minutes.`,
          html,
     });
};

export const sendPasswordResetOtpEmail = async (email: string, otp: string) => {
     const html = renderOtpEmailHtml({
          eyebrow: "Password Reset",
          heading: "Reset your password",
          body: "We received a request to reset your LocalLens password. Enter this 6-digit code in the app to choose a new password.",
          otp,
          footerNote:
               "If you didn't request a password reset, no action is needed—your password has not been changed.",
     });

     await transporter.sendMail({
          from: getFromAddress(),
          to: email,
          subject: `${otp} is your LocalLens password reset code`,
          text: `Your LocalLens password reset code is ${otp}. It expires in 10 minutes.`,
          html,
     });
};
