import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import apiRouter from "./routes/index.js";
import { ApiError } from "./utils/api-errors.js";
import { errorHandler } from "./middlewares/error.middleware.js";

const app = express();

app.use(
  cors({
    origin: process.env.ORIGIN_CORS || process.env.CORS || false,
    credentials: true,
  })
);

app.use(express.json({ limit: "16kb" }));
app.use(express.urlencoded({ extended: true, limit: "16kb" }));
app.use(express.static("public"));
app.use(cookieParser());

// API Routes
app.use("/api/v1", apiRouter);

// Health check
app.get("/health", (_req, res) => {
  res.status(200).json({ success: true, message: "Server is running" });
});

// 404 handler
app.use((req, _res, next) => {
  next(
    new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`)
  );
});

// Global error handler
app.use(errorHandler);

export { app };
