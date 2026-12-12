import { asyncHandler } from "../utils/async-handler.js";
import { ApiError } from "../utils/api-errors.js";
import { ApiResponse } from "../utils/api-response.js";
import {
  validateObjectId,
  getPagination,
  buildPagination,
  handleWriteError,
} from "../utils/controller-helpers.js";
import Bookmark from "../models/Bookmark.js";
import Note from "../models/Note.js";

// fileUrl is deliberately NOT selected: files are only handed out by downloadNote.
const NOTE_FIELDS =
  "title description fileName fileType fileSize downloadCount status subjectId categoryId semesterId";

// POST /notes/:noteId/bookmark
const addBookmark = asyncHandler(async (req, res) => {
  const { noteId } = req.params;
  validateObjectId(noteId, "note ID");

  const note = await Note.findById(noteId).select("status").lean();
  if (!note) {
    throw new ApiError(404, "Note not found");
  }
  if (note.status !== "approved") {
    throw new ApiError(403, "Only approved notes can be bookmarked");
  }

  // The unique (userId, noteId) index is the duplicate guard, so no pre-check query is needed.
  let bookmark;
  try {
    bookmark = await Bookmark.create({ userId: req.user._id, noteId });
  } catch (error) {
    handleWriteError(error, "You have already bookmarked this note");
  }

  return res
    .status(201)
    .json(new ApiResponse(201, bookmark, "Note bookmarked successfully"));
});

// DELETE /bookmarks/:bookmarkId
const removeBookmark = asyncHandler(async (req, res) => {
  const { bookmarkId } = req.params;
  validateObjectId(bookmarkId, "bookmark ID");

  // Ownership is part of the filter, so another user's bookmark can never be deleted.
  const bookmark = await Bookmark.findOneAndDelete({
    _id: bookmarkId,
    userId: req.user._id,
  });
  if (!bookmark) {
    throw new ApiError(404, "Bookmark not found");
  }

  return res
    .status(200)
    .json(new ApiResponse(200, null, "Bookmark removed successfully"));
});

// GET /bookmarks?page=&limit=&order=asc|desc
const getMyBookmarks = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = { userId: req.user._id };

  const [bookmarks, total] = await Promise.all([
    Bookmark.find(filter)
      .populate({
        path: "noteId",
        select: NOTE_FIELDS,
        populate: [
          { path: "subjectId", select: "subjectName subjectCode" },
          { path: "categoryId", select: "categoryName" },
          { path: "semesterId", select: "semesterNumber semesterName academicYear" },
        ],
      })
      .sort({ createdAt: req.query.order === "asc" ? 1 : -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Bookmark.countDocuments(filter),
  ]);

  return res.status(200).json(
    new ApiResponse(
      200,
      { bookmarks, pagination: buildPagination(total, page, limit) },
      "Bookmarks fetched successfully"
    )
  );
});

// GET /notes/:noteId/bookmark-status
const checkBookmarkStatus = asyncHandler(async (req, res) => {
  const { noteId } = req.params;
  validateObjectId(noteId, "note ID");

  const bookmark = await Bookmark.findOne({ userId: req.user._id, noteId })
    .select("_id")
    .lean();

  return res.status(200).json(
    new ApiResponse(
      200,
      { isBookmarked: Boolean(bookmark), bookmarkId: bookmark?._id ?? null },
      "Bookmark status fetched successfully"
    )
  );
});

export { addBookmark, removeBookmark, getMyBookmarks, checkBookmarkStatus };
