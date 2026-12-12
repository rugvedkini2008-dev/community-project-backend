import Notification from "../models/Notification.js";
import Note from "../models/Note.js";
import Bookmark from "../models/Bookmark.js";

// The Notification model lowercases notificationType before saving,
// so the stored values are lowercase. Keys stay UPPERCASE for readability.
const NOTIFICATION_TYPES = Object.freeze({
  NOTE_APPROVED: "note_approved",
  NOTE_REJECTED: "note_rejected",
  NEW_NOTE: "new_note",
  GENERAL: "general",
});

const MAX_RECIPIENTS = 500;

// Accepts "NOTE_APPROVED" or "note_approved". Returns the stored value, or null if invalid.
const normalizeNotificationType = (type = "GENERAL") => {
  const value = String(type).trim().toLowerCase();
  return Object.values(NOTIFICATION_TYPES).includes(value) ? value : null;
};

// Core function used by the controller and by every helper below.
// Callers must already have validated and authorised the recipients.
const sendBulkNotifications = async ({
  userIds,
  title,
  message,
  notificationType = NOTIFICATION_TYPES.GENERAL,
}) => {
  const uniqueIds = [...new Set(userIds.map(String))];
  if (uniqueIds.length === 0) return [];

  return Notification.insertMany(
    uniqueIds.map((userId) => ({ userId, title, message, notificationType }))
  );
};

// Notification problems must never break the main action (e.g. approving a note).
const safely = async (label, task) => {
  try {
    return await task();
  } catch (error) {
    console.error(`[notification] ${label} failed:`, error.message);
    return null;
  }
};

// Call ONLY when the status actually changed to "approved". That is what
// prevents duplicate notifications for repeated approval requests.
const notifyNoteApproved = (note) =>
  safely("note approved", () =>
    sendBulkNotifications({
      userIds: note.uploadedBy ? [note.uploadedBy] : [],
      title: "Your note was approved",
      message: `"${note.title}" has been approved and is now visible to students.`,
      notificationType: NOTIFICATION_TYPES.NOTE_APPROVED,
    })
  );

// Call ONLY when the status actually changed to "rejected".
const notifyNoteRejected = (note, reason) =>
  safely("note rejected", () =>
    sendBulkNotifications({
      userIds: note.uploadedBy ? [note.uploadedBy] : [],
      title: "Your note was rejected",
      message: reason
        ? `"${note.title}" was rejected. Reason: ${String(reason).slice(0, 200)}`
        : `"${note.title}" was rejected by an administrator.`,
      notificationType: NOTIFICATION_TYPES.NOTE_REJECTED,
    })
  );

// Call when a note becomes approved. Recipients are students who bookmarked another
// note in the same subject (capped), never the uploader.
const notifyNewNote = (note) =>
  safely("new note", async () => {
    const relatedNoteIds = await Note.distinct("_id", {
      subjectId: note.subjectId,
      _id: { $ne: note._id },
    });
    if (relatedNoteIds.length === 0) return [];

    const interestedUserIds = await Bookmark.distinct("userId", {
      noteId: { $in: relatedNoteIds },
    });

    const recipients = interestedUserIds
      .filter((id) => String(id) !== String(note.uploadedBy))
      .slice(0, MAX_RECIPIENTS);

    return sendBulkNotifications({
      userIds: recipients,
      title: "New note available",
      message: `A new note "${note.title}" was added to a subject you follow.`,
      notificationType: NOTIFICATION_TYPES.NEW_NOTE,
    });
  });

export {
  NOTIFICATION_TYPES,
  MAX_RECIPIENTS,
  normalizeNotificationType,
  sendBulkNotifications,
  notifyNoteApproved,
  notifyNoteRejected,
  notifyNewNote,
};
