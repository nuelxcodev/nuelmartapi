require("dotenv").config();
const mongoose = require("mongoose");

const Dbconnection = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log("MongoDB connected");
  } catch (error) {
    console.error("MongoDB connection error:", error);
    throw error; // previously swallowed – the API would start "healthy" with no database
  }
};

module.exports = Dbconnection;
