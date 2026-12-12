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
import Comment from "../models/Comment.js";
import Note from "../models/Note.js";

const MAX_COMMENT_LENGTH = 1000; // same limit as the Comment model
const USER_FIELDS = "fullname username"; // never expose email, password or tokens here

const parseCommentText = (value) => {
  const text = requireString(value, "Comment text");
  if (text.length > MAX_COMMENT_LENGTH) {
    throw new ApiError(
      400,
      `Comment cannot exceed ${MAX_COMMENT_LENGTH} characters`
    );
  }
  return text;
};

// Comments are only allowed on (and visible for) approved notes.
const assertNoteIsApproved = async (noteId) => {
  const note = await Note.findById(noteId).select("status").lean();
  if (!note) {
    throw new ApiError(404, "Note not found");
  }
  if (note.status !== "approved") {
    throw new ApiError(403, "Comments are only available on approved notes");
  }
};

// POST /notes/:noteId/comments   body: { commentText }
const addComment = asyncHandler(async (req, res) => {
  const { noteId } = req.params;
  validateObjectId(noteId, "note ID");
  const commentText = parseCommentText(req.body?.commentText);

  await assertNoteIsApproved(noteId);

  let comment;
  try {
    comment = await Comment.create({
      userId: req.user._id,
      noteId,
      commentText,
    });
  } catch (error) {
    handleWriteError(error);
  }

  await comment.populate("userId", USER_FIELDS);

  return res
    .status(201)
    .json(new ApiResponse(201, comment, "Comment added successfully"));
});

// GET /notes/:noteId/comments?page=&limit=
const getNoteComments = asyncHandler(async (req, res) => {
  const { noteId } = req.params;
  validateObjectId(noteId, "note ID");

  await assertNoteIsApproved(noteId);

  const { page, limit, skip } = getPagination(req.query);
  const filter = { noteId };

  const [comments, total] = await Promise.all([
    Comment.find(filter)
      .populate("userId", USER_FIELDS)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Comment.countDocuments(filter),
  ]);

  return res.status(200).json(
    new ApiResponse(
      200,
      { comments, pagination: buildPagination(total, page, limit) },
      "Comments fetched successfully"
    )
  );
});

// PATCH /comments/:commentId   body: { commentText }   (owner only)
const updateComment = asyncHandler(async (req, res) => {
  const { commentId } = req.params;
  validateObjectId(commentId, "comment ID");
  const commentText = parseCommentText(req.body?.commentText);

  // Ownership is part of the filter. timestamps:true refreshes updatedAt automatically.
  const comment = await Comment.findOneAndUpdate(
    { _id: commentId, userId: req.user._id },
    { $set: { commentText } },
    { returnDocument: "after", runValidators: true }
  ).populate("userId", USER_FIELDS);

  if (!comment) {
    throw new ApiError(404, "Comment not found or you are not allowed to edit it");
  }

  return res
    .status(200)
    .json(new ApiResponse(200, comment, "Comment updated successfully"));
});

// DELETE /comments/:commentId   (owner only)
const deleteComment = asyncHandler(async (req, res) => {
  const { commentId } = req.params;
  validateObjectId(commentId, "comment ID");

  const comment = await Comment.findOneAndDelete({
    _id: commentId,
    userId: req.user._id,
  });
  if (!comment) {
    throw new ApiError(404, "Comment not found or you are not allowed to delete it");
  }

  return res
    .status(200)
    .json(new ApiResponse(200, null, "Comment deleted successfully"));
});

// DELETE /admin/comments/:commentId   (moderation: route MUST be admin-only)
const adminDeleteComment = asyncHandler(async (req, res) => {
  const { commentId } = req.params;
  validateObjectId(commentId, "comment ID");

  const comment = await Comment.findByIdAndDelete(commentId);
  if (!comment) {
    throw new ApiError(404, "Comment not found");
  }

  return res
    .status(200)
    .json(new ApiResponse(200, null, "Comment removed by moderator"));
});

export {
  addComment,
  getNoteComments,
  updateComment,
  deleteComment,
  adminDeleteComment,
};
