const {
  hasher,
  checkexpiredOTP,
  comparer,
} = require("../utils/bcryptfunctions");
const { sendMail } = require("../utils/mailer");
const OTP = require("../schemas/otpschema");
const User = require("../schemas/user");
const { signToken, publicUser } = require("../utils/tokens");

// OTP generator
async function OTPgenerator() {
  try {
    return Math.floor(10000 + Math.random() * 9000);
  } catch (error) {
    console.log(error);
  }
}

// send OTP
async function sendOTP({ email, subject, message, duration = 2 }) {
  try {
    // Validate inputs
    if (!(email && subject && message)) {
      throw new Error("Please provide values for email, subject, and message.");
    }

    // Generate a new OTP
    const generatedOTP = await OTPgenerator();
    const mailOptions = {
      from: process.env.MAILER_EMAIL,
      to: email,
      subject,
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <style>
            body { font-family: Arial, sans-serif; background-color: #f9f9f9; margin: 0; padding: 0; }
            .email-container { width: 100%; max-width: 800px; background-color: #ffffff; overflow: hidden; }
            .header { text-align: center; background-color: rgb(184, 5, 151); color: white; padding: 20px; font-size: 24px; font-weight: bold; }
            .content { padding: 20px; text-align: center; color: #333333; }
            .otp { font-size: 36px; font-weight: bold; color: #e63946; margin: 20px 0; }
            .footer { margin-top: 20px; text-align: center; font-size: 14px; color: #888888; }
          </style>
        </head>
        <body>
          <div class="email-container">
            <div class="header">Your OTP Verification Code</div>
            <div class="content">
              <p>${message}</p>
              <div class="otp">${generatedOTP}</div>
              <p style="font-size: 16px; color: #555555;">
                This code expires in <strong>${duration} minutes</strong>.
              </p>
            </div>
            <div class="footer">
              &copy; ${new Date().getFullYear()} nuelmart.com. All rights reserved.
            </div>
          </div>
        </body>
        </html>
      `,
    };

    // Check for existing OTP
    const existingOTP = await OTP.findOne({ email });
    if (existingOTP) {
      const isExpired = checkexpiredOTP(existingOTP); // Ensure this function is implemented properly
      if (!isExpired) {
        throw new Error("An active OTP already exists for this email.");
      }
      // Delete expired OTPs
      await OTP.deleteMany({ email, expiresAt: { $lt: Date.now() } }); // Only delete expired OTPs
    }

    // Send email and save new OTP
    await sendMail(mailOptions);
    const hashedOTP = await hasher(generatedOTP.toString());
    await OTP.create({
      email,          // Only store email in OTP collection
      otp: hashedOTP,  // Store the hashed OTP
      createdAt: Date.now(),
      expiresAt: Date.now() + 60000 * duration,  // Set expiration time
    });

    return {
      success: true,
      message: "OTP sent successfully. Please check your email.",
    };
  } catch (error) {
    console.error("sendOTP Error:", error.message || error);
    throw new Error(error.message || "Failed to send OTP.");
  }
}


async function OTPverification(req, res) {
  try {
    const { otp, email } = req.body;

    // Validate the input
    if (!(otp && email)) {
      return res
        .status(400)
        .json({ message: "Credentials must be valid and not empty" });
    }

    // Find the OTP record for the email
    const checkotp = await OTP.findOne({ email });
    if (!checkotp) {
      return res
        .status(404)
        .json({ message: "No user with this email was found" });
    }

    // Check if the OTP is expired
    const isexpired = checkexpiredOTP(checkotp);
    if (isexpired) {
      return res.status(400).json({ message: "OTP has expired" });
    }

    // Validate the provided OTP
    const validateotp = await comparer(otp, checkotp.otp);
    if (!validateotp) {
      return res.status(401).json({ message: "Invalid OTP" });
    }

    // Find the user and update their record with a token
    const unverifieduser = await User.findOne({ email });
    if (!unverifieduser) {
      return res.status(404).json({ message: "User not found" });
    }

    // Issue a session token and mark the account as verified
    const token = signToken(unverifieduser);
    await unverifieduser.updateOne({ token });

    // A used OTP must not be replayable
    await OTP.deleteMany({ email });

    // Respond with success
    return res.status(200).json({
      message: "User verified successfully",
      token,
      user: publicUser(unverifieduser),
    });
  } catch (error) {
    console.error("Error during OTP verification:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}

async function resendotp(req, res) {
  const { email } = req.body;
  if (!email) {
    res.status(400).json({
      message: "Invalid credentials",
      success: false,
    });
    return;
  }
  try {
    const sent = await sendOTP({
      email,
      message: `Dear ${email},\n\nYour One-Time Password (OTP) is:`,
      subject: "Account Verification",
    });
    if (sent) {
      return res.status(200).json({
        message:
          "A new OTP has been sent to your email. Please check your email to verify your account.",
      });
    }
  } catch (error) {
    res.status(500).json({
      message: "An error occurred. Please try again later.",
    });
    return;
  }
}

module.exports = { sendOTP, OTPverification, resendotp };
