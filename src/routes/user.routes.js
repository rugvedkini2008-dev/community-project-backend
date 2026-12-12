import { Router } from "express";
import { verifyJwt } from "../middlewares/auth.middleware.js";
import { verifyAdmin } from "../middlewares/admin.middleware.js";
import {
  registerUser,
  loginUser,
  logoutUser,
  refreshAccessToken,
  getCurrentUser,
  updateUserProfile,
  changePassword,
  getAllUsers,
  getUserById,
  updateUserStatus,
  deleteUser,
} from "../controllers/user.controller.js";

const router = Router();

// Public
router.post("/register", registerUser);
router.post("/login", loginUser);
router.post("/refresh-token", refreshAccessToken);

// Authenticated
router.post("/logout", verifyJwt, logoutUser);
router.get("/me", verifyJwt, getCurrentUser);
router.patch("/me", verifyJwt, updateUserProfile);
router.patch("/change-password", verifyJwt, changePassword);

// Admin only
router.get("/", verifyJwt, verifyAdmin, getAllUsers);
router.get("/:id", verifyJwt, verifyAdmin, getUserById);
router.patch("/:id/status", verifyJwt, verifyAdmin, updateUserStatus);
router.delete("/:id", verifyJwt, verifyAdmin, deleteUser);

export default router;
