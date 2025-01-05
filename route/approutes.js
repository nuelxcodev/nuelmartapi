const { Router } = require("express");
const { register, login, resetpassword_link, resetpassword_validate} = require('../controllers/auth.js');
const { OTPverification, resendotp } = require("../controllers/opt.js");
const { checkOutItems } = require("../controllers/stripe.js");
const { items, getitems } = require("../controllers/items.js");

const router = Router();

// authentication
router.route("/register").post(register);
router.route("/login").post(login);
router.route("/reset-password-link").post(resetpassword_link);
router.route("/reset-password-verification").post(resetpassword_validate);


// OTP
router.route("/Otpverification").post(OTPverification);
router.route("/resendOTP").post(resendotp);

// items
router.route("/additem").post(items);
router.route("/getitem").get(getitems);

// checkout stripe
router.route("/checkout").post(checkOutItems);

// Wrap the Express app with the Netlify handler
module.exports = router
