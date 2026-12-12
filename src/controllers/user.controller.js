import crypto from "crypto";
import jwt from "jsonwebtoken";
import { asyncHandler } from "../utils/async-handler.js";
import { ApiError } from "../utils/api-errors.js";
import { ApiResponse } from "../utils/api-response.js";
import {
  validateObjectId,
  requireString,
  buildSearchFilter,
  getPagination,
  buildPagination,
  handleWriteError,
} from "../utils/controller-helpers.js";
import { User, hashToken } from "../models/user.js";

const getCookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
});

const sanitizeUser = (userDoc) => {
  const userObj = userDoc.toObject ? userDoc.toObject() : { ...userDoc };
  delete userObj.password;
  delete userObj.refreshToken;
  return userObj;
};

const generateAccessAndRefreshToken = async (user) => {
  const accessToken = user.generateAccessToken();
  const refreshToken = user.generateRefreshToken();

  user.refreshToken = hashToken(refreshToken);
  await user.save({ validateBeforeSave: false });

  return { accessToken, refreshToken };
};

const tokensMatch = (storedHash, incomingToken) => {
  if (typeof storedHash !== "string" || typeof incomingToken !== "string") {
    return false;
  }
  const incomingHash = hashToken(incomingToken);
  const a = Buffer.from(storedHash, "utf8");
  const b = Buffer.from(incomingHash, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
};

const registerUser = asyncHandler(async (req, res) => {
  const body = req.body ?? {};
  const fullname = requireString(body.fullname, "Full name");
  const email = requireString(body.email, "Email").toLowerCase();
  const password = requireString(body.password, "Password");
  const username = requireString(body.username, "Username").toLowerCase();

  const existedUser = await User.exists({
    $or: [{ email }, { username }],
  });

  if (existedUser) {
    throw new ApiError(409, "User with same email or username already exists");
  }

  let user;
  try {
    user = await User.create({
      fullname,
      email,
      password,
      username,
    });
  } catch (error) {
    handleWriteError(error, "User with same email or username already exists");
  }

  return res
    .status(201)
    .json(
      new ApiResponse(201, sanitizeUser(user), "User registered successfully")
    );
});

const loginUser = asyncHandler(async (req, res) => {
  const body = req.body ?? {};
  const rawEmail = body.email;
  const rawUsername = body.username;
  const password = requireString(body.password, "Password");

  const email =
    rawEmail !== undefined ? requireString(rawEmail, "Email").toLowerCase() : null;
  const username =
    rawUsername !== undefined
      ? requireString(rawUsername, "Username").toLowerCase()
      : null;

  if (!email && !username) {
    throw new ApiError(400, "Email or username is required");
  }

  const queryConditions = [];
  if (email) queryConditions.push({ email });
  if (username) queryConditions.push({ username });

  const user = await User.findOne({ $or: queryConditions }).select("+password");

  if (!user || !(await user.isPasswordCorrect(password))) {
    throw new ApiError(401, "Invalid credentials");
  }
  if (user.isActive === false) {
    throw new ApiError(403, "Account is deactivated");
  }

  const { accessToken, refreshToken } = await generateAccessAndRefreshToken(user);
  const cookieOptions = getCookieOptions();

  return res
    .status(200)
    .cookie("accessToken", accessToken, {
      ...cookieOptions,
      maxAge: 24 * 60 * 60 * 1000, // 1 day
    })
    .cookie("refreshToken", refreshToken, {
      ...cookieOptions,
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    })
    .json(
      new ApiResponse(
        200,
        { user: sanitizeUser(user) },
        "User logged in successfully"
      )
    );
});

const logoutUser = asyncHandler(async (req, res) => {
  await User.findByIdAndUpdate(req.user._id, { $unset: { refreshToken: 1 } });
  const cookieOptions = getCookieOptions();

  return res
    .status(200)
    .clearCookie("accessToken", cookieOptions)
    .clearCookie("refreshToken", cookieOptions)
    .json(new ApiResponse(200, null, "User logged out successfully"));
});

const refreshAccessToken = asyncHandler(async (req, res) => {
  const incomingToken = req.cookies?.refreshToken || req.body?.refreshToken;
  if (typeof incomingToken !== "string" || !incomingToken.trim()) {
    throw new ApiError(401, "Unauthorized request");
  }

  let decoded;
  try {
    decoded = jwt.verify(incomingToken, process.env.REFRESH_TOKEN_SECRET);
  } catch {
    throw new ApiError(401, "Invalid or expired refresh token");
  }

  const user = await User.findById(decoded._id).select("+refreshToken");
  if (!user || !tokensMatch(user.refreshToken, incomingToken)) {
    throw new ApiError(401, "Refresh token is invalid or already used");
  }

  const { accessToken, refreshToken } = await generateAccessAndRefreshToken(user);
  const cookieOptions = getCookieOptions();

  return res
    .status(200)
    .cookie("accessToken", accessToken, {
      ...cookieOptions,
      maxAge: 24 * 60 * 60 * 1000,
    })
    .cookie("refreshToken", refreshToken, {
      ...cookieOptions,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    })
    .json(new ApiResponse(200, null, "Access token refreshed"));
});

const getCurrentUser = asyncHandler(async (req, res) => {
  return res
    .status(200)
    .json(new ApiResponse(200, req.user, "Current user fetched successfully"));
});

const updateUserProfile = asyncHandler(async (req, res) => {
  const body = req.body ?? {};
  const updates = {};

  if (body.fullname !== undefined) {
    updates.fullname = requireString(body.fullname, "Full name");
  }
  if (body.username !== undefined) {
    const username = requireString(body.username, "Username").toLowerCase();
    if (
      await User.exists({ username, _id: { $ne: req.user._id } })
    ) {
      throw new ApiError(409, "Username is already taken");
    }
    updates.username = username;
  }

  if (Object.keys(updates).length === 0) {
    throw new ApiError(400, "Provide at least one field to update");
  }

  let updatedUser;
  try {
    updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      { $set: updates },
      { returnDocument: "after", runValidators: true }
    ).select("-password -refreshToken");
  } catch (error) {
    handleWriteError(error, "Username is already taken");
  }

  return res
    .status(200)
    .json(new ApiResponse(200, updatedUser, "Profile updated successfully"));
});

const changePassword = asyncHandler(async (req, res) => {
  const body = req.body ?? {};
  const currentPassword = requireString(body.currentPassword, "Current password");
  const newPassword = requireString(body.newPassword, "New password");

  if (currentPassword === newPassword) {
    throw new ApiError(400, "New password must be different from current password");
  }

  const user = await User.findById(req.user._id).select("+password");
  if (!user || !(await user.isPasswordCorrect(currentPassword))) {
    throw new ApiError(401, "Current password is incorrect");
  }

  user.password = newPassword;
  await user.save();

  return res
    .status(200)
    .json(new ApiResponse(200, null, "Password changed successfully"));
});

// Admin only: GET /api/v1/users?page=&limit=&search=&role=&isActive=
const getAllUsers = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = buildSearchFilter(req.query.search, [
    "fullname",
    "username",
    "email",
  ]);

  if (req.query.role) {
    filter.role = String(req.query.role).toLowerCase();
  }
  if (req.query.isActive !== undefined && req.query.isActive !== "") {
    if (req.query.isActive === "true") filter.isActive = true;
    else if (req.query.isActive === "false") filter.isActive = false;
    else throw new ApiError(400, 'isActive must be "true" or "false"');
  }

  const [users, total] = await Promise.all([
    User.find(filter)
      .select("-password -refreshToken")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  return res.status(200).json(
    new ApiResponse(
      200,
      { users, pagination: buildPagination(total, page, limit) },
      "Users fetched successfully"
    )
  );
});

// Admin only: GET /api/v1/users/:id
const getUserById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  validateObjectId(id, "user ID");

  const user = await User.findById(id).select("-password -refreshToken").lean();
  if (!user) {
    throw new ApiError(404, "User not found");
  }

  return res
    .status(200)
    .json(new ApiResponse(200, user, "User fetched successfully"));
});

// Admin only: PATCH /api/v1/users/:id/status  body: { isActive: boolean }
const updateUserStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  validateObjectId(id, "user ID");

  const { isActive } = req.body ?? {};
  if (typeof isActive !== "boolean") {
    throw new ApiError(400, "isActive must be a boolean");
  }

  if (String(id) === String(req.user._id) && isActive === false) {
    throw new ApiError(400, "You cannot deactivate your own admin account");
  }

  const updates = { isActive };
  const updateQuery = isActive
    ? { $set: updates }
    : { $set: updates, $unset: { refreshToken: 1 } };

  const user = await User.findByIdAndUpdate(id, updateQuery, {
    returnDocument: "after",
  }).select("-password -refreshToken");

  if (!user) {
    throw new ApiError(404, "User not found");
  }

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        user,
        `User ${isActive ? "activated" : "deactivated"} successfully`
      )
    );
});

// Admin only: DELETE /api/v1/users/:id
const deleteUser = asyncHandler(async (req, res) => {
  const { id } = req.params;
  validateObjectId(id, "user ID");

  if (String(id) === String(req.user._id)) {
    throw new ApiError(400, "You cannot delete your own admin account");
  }

  const user = await User.findByIdAndDelete(id).select("-password -refreshToken");
  if (!user) {
    throw new ApiError(404, "User not found");
  }

  return res
    .status(200)
    .json(new ApiResponse(200, null, "User deleted successfully"));
});

export {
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
};
