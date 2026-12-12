import { asyncHandler } from "../utils/async-handler.js";
import { ApiError } from "../utils/api-errors.js";
import { ApiResponse } from "../utils/api-response.js";
import {
  validateObjectId,
  getPagination,
  buildPagination,
} from "../utils/controller-helpers.js";
import Download from "../models/Download.js";
import Note from "../models/Note.js";

const NOTE_FIELDS =
  "title description fileName fileType fileSize downloadCount status subjectId categoryId";

const getSortOrder = (query) => (query.order === "asc" ? 1 : -1);

const daysAgo = (days) => new Date(Date.now() - days * 24 * 60 * 60 * 1000);

// POST /notes/:noteId/download
const downloadNote = asyncHandler(async (req, res) => {
  const { noteId } = req.params;
  validateObjectId(noteId, "note ID");

  const note = await Note.findById(noteId).select(
    "title fileName fileUrl fileType status"
  );
  if (!note) {
    throw new ApiError(404, "Note not found");
  }
  if (note.status !== "approved") {
    throw new ApiError(403, "This note is not available for download");
  }
  if (!note.fileUrl) {
    throw new ApiError(404, "File not found for this note");
  }

  // Nothing is recorded unless every check above has passed.
  const download = await Download.create({
    userId: req.user._id,
    noteId: note._id,
  });

  try {
    await Note.updateOne({ _id: note._id }, { $inc: { downloadCount: 1 } });
  } catch (error) {
    // Keep the log and the counter in sync: undo the log entry if the counter failed.
    await Download.deleteOne({ _id: download._id }).catch(() => {});
    throw error;
  }

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        noteId: note._id,
        title: note.title,
        fileName: note.fileName,
        fileType: note.fileType,
        downloadUrl: note.fileUrl,
      },
      "Download recorded successfully"
    )
  );
});

// GET /downloads/me?page=&limit=&order=asc|desc
const getMyDownloads = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = { userId: req.user._id };

  const [downloads, total] = await Promise.all([
    Download.find(filter)
      .populate({
        path: "noteId",
        select: NOTE_FIELDS,
        populate: [
          { path: "subjectId", select: "subjectName subjectCode" },
          { path: "categoryId", select: "categoryName" },
        ],
      })
      .sort({ downloadedAt: getSortOrder(req.query) })
      .skip(skip)
      .limit(limit),
    Download.countDocuments(filter),
  ]);

  return res.status(200).json(
    new ApiResponse(
      200,
      { downloads, pagination: buildPagination(total, page, limit) },
      "Download history fetched successfully"
    )
  );
});

// Admin only (enforced at route level): GET /notes/:noteId/downloads
const getNoteDownloadHistory = asyncHandler(async (req, res) => {
  const { noteId } = req.params;
  validateObjectId(noteId, "note ID");

  const note = await Note.findById(noteId).select("title downloadCount status");
  if (!note) {
    throw new ApiError(404, "Note not found");
  }

  const { page, limit, skip } = getPagination(req.query);
  const filter = { noteId };

  const [downloads, total] = await Promise.all([
    Download.find(filter)
      .populate("userId", "fullname username email")
      .sort({ downloadedAt: getSortOrder(req.query) })
      .skip(skip)
      .limit(limit),
    Download.countDocuments(filter),
  ]);

  return res.status(200).json(
    new ApiResponse(
      200,
      { note, downloads, pagination: buildPagination(total, page, limit) },
      "Note download history fetched successfully"
    )
  );
});

// Admin only (enforced at route level): GET /downloads/stats
const getTotalDownloads = asyncHandler(async (req, res) => {
  const [
    totalDownloads,
    last7Days,
    last30Days,
    uniqueDownloaderResult,
    topNotes,
  ] = await Promise.all([
    Download.countDocuments(),
    Download.countDocuments({ downloadedAt: { $gte: daysAgo(7) } }),
    Download.countDocuments({ downloadedAt: { $gte: daysAgo(30) } }),
    Download.aggregate([{ $group: { _id: "$userId" } }, { $count: "count" }]),
    Note.find({ status: "approved", downloadCount: { $gt: 0 } })
      .select("title downloadCount")
      .sort({ downloadCount: -1 })
      .limit(5),
  ]);

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        totalDownloads,
        last7Days,
        last30Days,
        uniqueDownloaders: uniqueDownloaderResult[0]?.count ?? 0,
        topNotes,
      },
      "Download statistics fetched successfully"
    )
  );
});

export {
  downloadNote,
  getMyDownloads,
  getNoteDownloadHistory,
  getTotalDownloads,
};
