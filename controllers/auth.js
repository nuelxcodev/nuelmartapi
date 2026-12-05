const User = require("../schemas/user");
const OTP = require("../schemas/otpschema");
const {
  hasher,
  comparer,
  checkexpiredOTP,
} = require("../utils/bcryptfunctions.js");
const { sendOTP } = require("./opt.js");
const jwt = require("jsonwebtoken");
const { sendMail } = require("../utils/mailer.js");
const { signToken, publicUser } = require("../utils/tokens.js");

async function register(req, res) {
  const { username, email, password } = req.body;

  // Check if all fields are provided
  if (!(username && email && password)) {
    return res.status(400).json({
      success: false,
      message: "Missing credentials. Please provide all required fields.",
    });
  }

  if (String(password).length < 6) {
    return res.status(400).json({
      success: false,
      message: "Password must be at least 6 characters.",
    });
  }

  try {
    const existingUser = await User.findOne({ username: username.trim() });

    if (existingUser) {
      return res.status(400).json({
        message: 'Username is not available. Please choose another one.',
      });
    }

    // Check if the user already exists with the email
    const userWithEmail = await User.findOne({ email });

    if (userWithEmail) {
      if (!userWithEmail.token) {
        // Generate and send a new OTP for account verification
        try {
          const sent = await sendOTP({
            email,
            message: `Dear ${email},\n\nYour One-Time Password (OTP) is:`,
            subject: "Account Verification",
          });
          if (sent) {
            return res.status(200).json({
              success: true,
              message:
                "A new OTP has been sent to your email. Please check your email to verify your account.",
              nextStep: "Verify Account",
              email,
            });
          } else {
            return res.status(500).json({
              success: false,
              message: "Failed to send OTP. Please try again later.",
            });
          }
        } catch (error) {
          return res.status(500).json({
            success: false,
            message: "Failed to send OTP. Please try again later.",
          });
        }
      } else {
        return res.status(409).json({
          success: false,
          message: "User already exists. Please log in.",
        });
      }
    }

    // Create a new user
    const hashedPassword = await hasher(password);
    const newUser = new User({
      username,
      email,
      password: hashedPassword,
    });

    // Save user to the database
    await newUser.save();

    // Send OTP to the new user
    const sent = await sendOTP({
      email,
      message: `Dear ${email},\n\nThank you for using our service. Please verify your account using the One-Time Password (OTP) below:`,
      subject: "Account Verification",
    });
    if (sent) {
      return res.status(201).json({
        success: true,
        message: "Please enter the OTP sent to your email to continue.",
        nextStep: "Enter OTP",
        email,
      });
    } else {
      return res.status(500).json({
        success: false,
        message: "Failed to send OTP. Please try again later.",
      });
    }
  } catch (error) {
    console.error("Registration Error:", error);

    return res.status(500).json({
      success: false,
      message: "An error occurred during registration. Please try again later.",
    });
  }
}

async function login(req, res) {
  const { email, password } = req.body;
  if (!(email && password)) {
    return res.status(400).json({ message: "Missing credentials" });
  }
  try {
    const user = await User.findOne({ email });
    // One generic message for "no such user" and "wrong password" – no account enumeration.
    const valid = user ? await comparer(String(password), user.password) : false;
    if (!valid) {
      return res.status(401).json({ message: "Incorrect email or password." });
    }
    // `token` is only set once the e-mail OTP has been verified.
    if (!user.token) {
      return res.status(403).json({
        message: "Please verify your email first – register again with this address to receive a new code.",
      });
    }

    const token = signToken(user);
    await User.updateOne({ _id: user._id }, { token });
    return res.status(200).json({ token, user: publicUser(user) });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "An error occurred during sign-in. Please try again later.",
    });
  }
}

async function resetpassword_link(req, res) {
  const { email } = req.body;

  if (!email) {
    return res.status(400).json({ message: "Please provide a valid email address." });
  }

  try {
    const userFound = await User.findOne({ email });
    if (!userFound) {
      return res.status(404).json({ message: "No user with this email was found." });
    }

    // Generate reset link or token
    const resetToken = jwt.sign(
      { id: userFound._id },
      process.env.SECRET_JWT_KEY,
      { expiresIn: "1h" }
    );

    const baseURL = process.env.CLEINT_URL;
    const resetLink = `${baseURL}/reset-password?token=${resetToken}`;

    // Send reset link via email
    const mailOptions = {
      from: process.env.MAILER_EMAIL,
      to: email,
      subject: "Password Reset Request",
      html: `
        <p>Hello,</p>
        <p>You requested to reset your password. Please click the link below to proceed:</p>
        <a href="${resetLink}" target="_blank">Reset Password</a>
        <p>If you did not request this, please ignore this email.</p>
        <p>Thank you!</p>
      `,
    };

    const sender = await sendMail(mailOptions);
    if (sender) {
      return res.status(200).json({
        message: "A reset option has been sent to your email. Please check to continue.",
      });
    }
  } catch (error) {
    console.error("Error sending reset email:", error);
    return res.status(500).json({ message: "An error occurred. Please try again later." });
  }
}

async function resetpassword_validate(req, res) {
  const { password, token } = req.body;

  if (!(password && token)) {
    return res.status(400).json({
      message: "Invalid credentials",
    });
  }

  if (String(password).length < 6) {
    return res.status(400).json({ message: "Password must be at least 6 characters." });
  }

  try {
    const decoded = jwt.verify(token, process.env.SECRET_JWT_KEY);
    const userId = decoded.id;

    const find_user = await User.findById(userId);
    if (!find_user) {
      return res.status(404).json({
        message: "User not found. Please create a new user.",
      });
    }

    const hashedPassword = await hasher(password);
    await User.updateOne({ _id: userId }, { password: hashedPassword });
    return res.status(200).json({
      message: 'Successfully changed password',
      nextStep: 'Login',
    });
  } catch (error) {
    return res.status(500).json({
      message: "An unexpected error occurred.",
    });
  }
}

module.exports = {
  register,
  login,
  resetpassword_link,
  resetpassword_validate,
};
