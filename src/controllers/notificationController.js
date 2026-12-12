import { asyncHandler } from "../utils/async-handler.js";
import { ApiError } from "../utils/api-errors.js";
import { ApiResponse } from "../utils/api-response.js";
import {
  validateObjectId,
  requireString,
  getPagination,
  buildPagination,
  handleWriteError,
} from "../utils/controller-helpers.js";
import Notification from "../models/Notification.js";
import { User } from "../models/user.js";
import {
  NOTIFICATION_TYPES,
  MAX_RECIPIENTS,
  normalizeNotificationType,
  sendBulkNotifications,
} from "../services/notification.service.js";

const parseBooleanQuery = (value, label) => {
  if (value === undefined || value === "") return undefined;
  if (value === "true") return true;
  if (value === "false") return false;
  throw new ApiError(400, `${label} must be "true" or "false"`);
};

// Admin only (route level): POST /notifications
// body: { userId | userIds[], title, message, notificationType? }
const createNotification = asyncHandler(async (req, res) => {
  const { userId, userIds, title, message, notificationType } = req.body ?? {};

  const recipients = userIds !== undefined ? userIds : [userId];
  if (!Array.isArray(recipients) || recipients.length === 0 || recipients[0] === undefined) {
    throw new ApiError(400, "userId (or a non-empty userIds array) is required");
  }
  if (recipients.length > MAX_RECIPIENTS) {
    throw new ApiError(400, `You can notify at most ${MAX_RECIPIENTS} users at once`);
  }
  recipients.forEach((id) => validateObjectId(id, "user ID"));
  const uniqueRecipients = [...new Set(recipients.map((id) => id.toLowerCase()))];

  const cleanTitle = requireString(title, "Title");
  const cleanMessage = requireString(message, "Message");

  const type = normalizeNotificationType(notificationType ?? "GENERAL");
  if (!type) {
    throw new ApiError(
      400,
      `notificationType must be one of: ${Object.keys(NOTIFICATION_TYPES).join(", ")}`
    );
  }

  // Never notify accounts that do not exist.
  const existingCount = await User.countDocuments({ _id: { $in: uniqueRecipients } });
  if (existingCount !== uniqueRecipients.length) {
    throw new ApiError(404, "One or more recipient users were not found");
  }

  let notifications;
  try {
    notifications = await sendBulkNotifications({
      userIds: uniqueRecipients,
      title: cleanTitle,
      message: cleanMessage,
      notificationType: type,
    });
  } catch (error) {
    handleWriteError(error);
  }

  return res.status(201).json(
    new ApiResponse(
      201,
      { created: notifications.length, notifications },
      "Notification created successfully"
    )
  );
});

// GET /notifications?page=&limit=&isRead=true|false&notificationType=
const getMyNotifications = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = { userId: req.user._id };

  const isRead = parseBooleanQuery(req.query.isRead, "isRead");
  if (isRead !== undefined) filter.isRead = isRead;

  if (req.query.notificationType) {
    const type = normalizeNotificationType(req.query.notificationType);
    if (!type) {
      throw new ApiError(400, "Invalid notificationType");
    }
    filter.notificationType = type;
  }

  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ userId: req.user._id, isRead: false }),
  ]);

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        notifications,
        unreadCount,
        pagination: buildPagination(total, page, limit),
      },
      "Notifications fetched successfully"
    )
  );
});

// GET /notifications/:id
const getNotificationById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  validateObjectId(id, "notification ID");

  const notification = await Notification.findOne({
    _id: id,
    userId: req.user._id,
  }).lean();
  if (!notification) {
    throw new ApiError(404, "Notification not found");
  }

  return res
    .status(200)
    .json(new ApiResponse(200, notification, "Notification fetched successfully"));
});

// PATCH /notifications/:id/read
const markNotificationAsRead = asyncHandler(async (req, res) => {
  const { id } = req.params;
  validateObjectId(id, "notification ID");

  const notification = await Notification.findOneAndUpdate(
    { _id: id, userId: req.user._id },
    { $set: { isRead: true } },
    { returnDocument: "after" }
  );
  if (!notification) {
    throw new ApiError(404, "Notification not found");
  }

  return res
    .status(200)
    .json(new ApiResponse(200, notification, "Notification marked as read"));
});

// PATCH /notifications/read-all
const markAllNotificationsAsRead = asyncHandler(async (req, res) => {
  const result = await Notification.updateMany(
    { userId: req.user._id, isRead: false },
    { $set: { isRead: true } }
  );

  return res.status(200).json(
    new ApiResponse(
      200,
      { updatedCount: result.modifiedCount },
      "All notifications marked as read"
    )
  );
});

// DELETE /notifications/:id
const deleteNotification = asyncHandler(async (req, res) => {
  const { id } = req.params;
  validateObjectId(id, "notification ID");

  const result = await Notification.deleteOne({ _id: id, userId: req.user._id });
  if (result.deletedCount === 0) {
    throw new ApiError(404, "Notification not found");
  }

  return res
    .status(200)
    .json(new ApiResponse(200, null, "Notification deleted successfully"));
});

// DELETE /notifications
const deleteAllNotifications = asyncHandler(async (req, res) => {
  const result = await Notification.deleteMany({ userId: req.user._id });

  return res.status(200).json(
    new ApiResponse(
      200,
      { deletedCount: result.deletedCount },
      "All notifications deleted successfully"
    )
  );
});

export {
  createNotification,
  getMyNotifications,
  getNotificationById,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  deleteNotification,
  deleteAllNotifications,
};
