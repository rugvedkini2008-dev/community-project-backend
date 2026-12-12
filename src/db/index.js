import mongoose from "mongoose";
import { DB_NAME } from "../constant.js";

const connectDB = async () => {
  const mongoUri = process.env.MONGODB_URI;
  if (!mongoUri) {
    throw new Error("MONGODB_URI is not defined in environment variables");
  }

  const connectionInstance = await mongoose.connect(mongoUri, {
    dbName: DB_NAME,
  });

  console.log(
    `MongoDB connected! DB HOST: ${connectionInstance.connection.host}`
  );
  return connectionInstance;
};

export default connectDB;
