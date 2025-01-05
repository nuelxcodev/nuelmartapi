const User = require("../schemas/user");
const OTP = require("../schemas/otpschema");
const {
  hasher,
  comparer,
  checkexpiredOTP,
} = require("../utils/bcryptfunctions.js");
const { sendOTP } = require("./opt.js");
const user = require("../schemas/user");
const jwt = require("jsonwebtoken");
const { sendMail } = require("../utils/mailer.js");

async function register(req, res) {
  const { username, email, password } = req.body;

  const existingUser = await User.findOne({ username: username.trim() });

  if (existingUser) {
    return res.status(400).json({
      message: 'Username is not available. Please choose another one.',
    });
  }
  
  // If no user exists with that username, proceed with registration
  

  // Check if all fields are provided
  if (!(username && email && password)) {
    return res.status(400).json({
      success: false,
      message: "Missing credentials. Please provide all required fields.",
    });
  }

  try {
    // Check if the user already exists
    const existingUser = await User.findOne({ email });

    if (existingUser) {
      if (!existingUser.token) {
        // Generate and send a new OTP for account verification
        try {
          const sent = await sendOTP({
            email,
            message: `Dear ${existingUser.username},\n\nYour One-Time Password (OTP) is:`,
            subject: "Account Verification",
            username,
          });
          if (sent) {
            res.status(200).json({
              success: true,
              message:
                "A new OTP has been sent to your email. Please check your email to verify your account.",
              nextStep: "Verify Account",
              email,
            });
            return;
          } else {
            res.status(500).json({
              success: false,
              message: "Failed to send OTP. Please try again later.",
            });
            return;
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
      message: `Dear ${username},\n\nThank you for using our service. Please verify your account using the One-Time Password (OTP) below:`,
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
      // Handle case where OTP was not successfully sent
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
    res.status(400).json({ message: "Missing credentials" });
  }
  try {
    const user = await User.findOne({ email });
    if (!user) {
      res.status(400).json({ message: "user does not exist" });
      return;
    }
    comparer(password, user.password)
      .then(async () => {
        if (user.token) {
          res.status(200).json({ token: user.token });
          console.log("ok");
          return;
        } else {
          res.status(400).json("user does not exist");
          await User.deleteOne({ email });
          console.log("delected");
        }
      })
      .catch((error) => {
        res.status(400).json({
          massege: "error occurred",
          error,
        });
        return;
      });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "An error occurred during sigIn. Please try again later.",
    });
  }
}

async function resetpassword_link(req, res) {
  const { email } = req.body;

  console.log(email);

  if (!email) {
    res.status(400).json({ message: "Please provide a valid email address." });
    return;
  }

  try {
    const userFound = await User.findOne({ email });
    if (!userFound) {
      res.status(404).json({ message: "No user with this email was found." });
      return;
    }

    // Generate reset link or token
    const resetToken = jwt.sign(
      { id: userFound._id },
      process.env.SECRET_JWT_KEY,
      {
        expiresIn: "1h",
      }
    );

    const baseURL = process.env.CLEINT_URL; // Read the base URL from environment variables
    const resetLink = `${baseURL}/reset-password?token=${resetToken}`;

    // Email content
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
      res.status(200).json({
        message:
          "A reset option has been sent to your email. Please check to continue.",
      });
    }
  } catch (error) {
    console.error("Error sending reset email:", error);
    res
      .status(500)
      .json({ message: "An error occurred. Please try again later." });
  }
}

async function resetpassword_validate(req, res) {
  const { password, token } = req.body;

  if (!(password, token)) {
    res.status(400).json({
      message: " invalid credentials",
    });
    return;
  }

  try {
    const decode = jwt.verify(token, process.env.SECRET_JWT_KEY);
    const data = decode.id;

    const find_user = await User.findById(data);
    if (!user) {
      res.status(404).json({
        message: "user user found. please creat new user",
      });
    }
    const hashedPassword = await hasher(password);
    await User.updateOne({ password: hashedPassword });
    res.status(200).json({
      message: 'Successfully changed password',
      nextStep: 'login'
    })
  } catch (error) {
    res.status(500).json({
      message: " an unexpected error just occured",
    });
  }
}

module.exports = {
  register,
  login,
  resetpassword_link,
  resetpassword_validate,
};
