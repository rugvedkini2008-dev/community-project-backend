import path from "path";
import { asyncHandler } from "../utils/async-handler.js";
import { ApiError } from "../utils/api-errors.js";
import { ApiResponse } from "../utils/api-response.js";
import {
  validateObjectId,
  requireString,
  optionalString,
  buildSearchFilter,
  getPagination,
  buildPagination,
  handleWriteError,
} from "../utils/controller-helpers.js";
import Note from "../models/Note.js";
import Subject from "../models/Subject.js";
import Category from "../models/Category.js";
import Semester from "../models/Semester.js";
import Download from "../models/Download.js";
import Bookmark from "../models/Bookmark.js";
import Comment from "../models/Comment.js";
import {
  uploadBufferToCloudinary,
  deleteFromCloudinary,
} from "../services/cloudinary.service.js";
import {
  notifyNoteApproved,
  notifyNoteRejected,
  notifyNewNote,
} from "../services/notification.service.js";

const PUBLIC_NOTE_FIELDS = "-fileUrl -cloudinaryPublicId -resourceType";

const NOTE_POPULATE = [
  { path: "subjectId", select: "subjectName subjectCode departmentId semesterId" },
  { path: "categoryId", select: "categoryName" },
  { path: "semesterId", select: "semesterNumber semesterName academicYear" },
  { path: "uploadedBy", select: "fullname username role" },
];

const isAdminUser = (user) => String(user?.role || "").toLowerCase() === "admin";
const isOwner = (note, user) => String(note.uploadedBy?._id ?? note.uploadedBy) === String(user._id);

const assertReferencesExist = async ({ subjectId, categoryId, semesterId }) => {
  const checks = [];
  if (subjectId !== undefined) {
    validateObjectId(subjectId, "subject ID");
    checks.push(
      Subject.findById(subjectId)
        .select("semesterId")
        .lean()
        .then((subject) => {
          if (!subject) throw new ApiError(404, "Subject not found");
          return subject;
        })
    );
  }
  if (categoryId !== undefined && categoryId !== "") {
    validateObjectId(categoryId, "category ID");
    checks.push(
      Category.exists({ _id: categoryId }).then((exists) => {
        if (!exists) throw new ApiError(404, "Category not found");
      })
    );
  }
  if (semesterId !== undefined && semesterId !== "") {
    validateObjectId(semesterId, "semester ID");
    checks.push(
      Semester.exists({ _id: semesterId }).then((exists) => {
        if (!exists) throw new ApiError(404, "Semester not found");
      })
    );
  }

  const results = await Promise.all(checks);
  return subjectId !== undefined ? results[0] : null;
};

// POST /api/v1/notes (multipart/form-data with field "file")
const uploadNote = asyncHandler(async (req, res) => {
  const { title, description, subjectId, categoryId, semesterId } = req.body ?? {};

  const cleanTitle = requireString(title, "Title");
  const cleanDescription = optionalString(description, "Description") ?? "";

  if (!req.file) {
    throw new ApiError(400, "Note file is required");
  }

  const subject = await assertReferencesExist({ subjectId, categoryId, semesterId });

  const fileExt = path.extname(req.file.originalname || "").replace(".", "").toLowerCase();
  const uploaded = await uploadBufferToCloudinary(req.file.buffer, {
    folder: "student-notes",
    fileName: req.file.originalname,
  });

  let note;
  try {
    note = await Note.create({
      title: cleanTitle,
      description: cleanDescription,
      fileName: req.file.originalname,
      fileUrl: uploaded.secureUrl,
      cloudinaryPublicId: uploaded.publicId,
      resourceType: uploaded.resourceType,
      fileType: fileExt || undefined,
      fileSize: uploaded.bytes ?? req.file.size,
      subjectId,
      categoryId: categoryId || undefined,
      semesterId: semesterId || subject?.semesterId || undefined,
      uploadedBy: req.user._id,
      status: isAdminUser(req.user) ? "approved" : "pending",
    });
  } catch (error) {
    // Avoid orphaned cloud files when DB save fails.
    await deleteFromCloudinary(uploaded.publicId, uploaded.resourceType);
    handleWriteError(error);
  }

  await note.populate(NOTE_POPULATE);
  const responseNote = note.toObject();
  delete responseNote.cloudinaryPublicId;
  delete responseNote.resourceType;

  return res
    .status(201)
    .json(new ApiResponse(201, responseNote, "Note uploaded successfully"));
});

// GET /api/v1/notes?page=&limit=&subjectId=&categoryId=&semesterId=&search=&sort=newest|popular&status=
const getAllNotes = asyncHandler(async (req, res) => {
  const { subjectId, categoryId, semesterId, search, sort, status } = req.query;
  const { page, limit, skip } = getPagination(req.query);

  const filter = buildSearchFilter(search, ["title", "description", "fileName"]);

  if (subjectId) {
    validateObjectId(subjectId, "subject ID");
    filter.subjectId = subjectId;
  }
  if (categoryId) {
    validateObjectId(categoryId, "category ID");
    filter.categoryId = categoryId;
  }
  if (semesterId) {
    validateObjectId(semesterId, "semester ID");
    filter.semesterId = semesterId;
  }

  if (isAdminUser(req.user) && status) {
    if (status !== "all") {
      if (!["pending", "approved", "rejected"].includes(status)) {
        throw new ApiError(400, "Invalid status filter");
      }
      filter.status = status;
    }
  } else {
    filter.status = "approved";
  }

  const sortOrder = sort === "popular" ? { downloadCount: -1, createdAt: -1 } : { createdAt: -1 };

  const [notes, total] = await Promise.all([
    Note.find(filter)
      .select(PUBLIC_NOTE_FIELDS)
      .populate(NOTE_POPULATE)
      .sort(sortOrder)
      .skip(skip)
      .limit(limit)
      .lean(),
    Note.countDocuments(filter),
  ]);

  return res.status(200).json(
    new ApiResponse(
      200,
      { notes, pagination: buildPagination(total, page, limit) },
      "Notes fetched successfully"
    )
  );
});

// GET /api/v1/notes/my?page=&limit=&status=
const getMyNotes = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = { uploadedBy: req.user._id };

  if (req.query.status) {
    if (!["pending", "approved", "rejected"].includes(req.query.status)) {
      throw new ApiError(400, "Invalid status filter");
    }
    filter.status = req.query.status;
  }

  const [notes, total] = await Promise.all([
    Note.find(filter)
      .select("-cloudinaryPublicId -resourceType")
      .populate(NOTE_POPULATE)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Note.countDocuments(filter),
  ]);

  return res.status(200).json(
    new ApiResponse(
      200,
      { notes, pagination: buildPagination(total, page, limit) },
      "Your notes fetched successfully"
    )
  );
});

// GET /api/v1/notes/:id
const getNoteById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  validateObjectId(id, "note ID");

  const note = await Note.findById(id)
    .select(PUBLIC_NOTE_FIELDS)
    .populate(NOTE_POPULATE)
    .lean();

  if (!note) {
    throw new ApiError(404, "Note not found");
  }

  if (note.status !== "approved" && !isAdminUser(req.user) && !isOwner(note, req.user)) {
    throw new ApiError(403, "This note is not available");
  }

  return res
    .status(200)
    .json(new ApiResponse(200, note, "Note fetched successfully"));
});

// PATCH /api/v1/notes/:id (owner or admin; optional replacement file)
const updateNote = asyncHandler(async (req, res) => {
  const { id } = req.params;
  validateObjectId(id, "note ID");

  const { title, description, subjectId, categoryId, semesterId } = req.body ?? {};
  const hasMetadata = [title, description, subjectId, categoryId, semesterId].some(
    (v) => v !== undefined
  );

  if (!hasMetadata && !req.file) {
    throw new ApiError(400, "Provide at least one field or file to update");
  }

  const note = await Note.findById(id);
  if (!note) {
    throw new ApiError(404, "Note not found");
  }

  if (!isAdminUser(req.user) && !isOwner(note, req.user)) {
    throw new ApiError(403, "You are not allowed to update this note");
  }

  await assertReferencesExist({ subjectId, categoryId, semesterId });

  if (title !== undefined) note.title = requireString(title, "Title");
  if (description !== undefined) {
    note.description = optionalString(description, "Description") ?? "";
  }
  if (subjectId !== undefined) note.subjectId = subjectId;
  if (categoryId !== undefined) note.categoryId = categoryId || undefined;
  if (semesterId !== undefined) note.semesterId = semesterId || undefined;

  let oldFile = null;
  let newUpload = null;
  if (req.file) {
    oldFile = {
      publicId: note.cloudinaryPublicId,
      resourceType: note.resourceType,
    };
    const fileExt = path.extname(req.file.originalname || "").replace(".", "").toLowerCase();
    newUpload = await uploadBufferToCloudinary(req.file.buffer, {
      folder: "student-notes",
      fileName: req.file.originalname,
    });
    note.fileName = req.file.originalname;
    note.fileUrl = newUpload.secureUrl;
    note.cloudinaryPublicId = newUpload.publicId;
    note.resourceType = newUpload.resourceType;
    note.fileType = fileExt || undefined;
    note.fileSize = newUpload.bytes ?? req.file.size;
  }

  try {
    await note.save();
  } catch (error) {
    if (newUpload) {
      await deleteFromCloudinary(newUpload.publicId, newUpload.resourceType);
    }
    handleWriteError(error);
  }

  if (oldFile?.publicId) {
    await deleteFromCloudinary(oldFile.publicId, oldFile.resourceType);
  }

  await note.populate(NOTE_POPULATE);
  const responseNote = note.toObject();
  delete responseNote.cloudinaryPublicId;
  delete responseNote.resourceType;

  return res
    .status(200)
    .json(new ApiResponse(200, responseNote, "Note updated successfully"));
});

// DELETE /api/v1/notes/:id (owner or admin)
const deleteNote = asyncHandler(async (req, res) => {
  const { id } = req.params;
  validateObjectId(id, "note ID");

  const note = await Note.findById(id).select("uploadedBy cloudinaryPublicId resourceType");
  if (!note) {
    throw new ApiError(404, "Note not found");
  }

  if (!isAdminUser(req.user) && !isOwner(note, req.user)) {
    throw new ApiError(403, "You are not allowed to delete this note");
  }

  await Promise.all([
    Note.deleteOne({ _id: id }),
    Download.deleteMany({ noteId: id }),
    Bookmark.deleteMany({ noteId: id }),
    Comment.deleteMany({ noteId: id }),
  ]);

  if (note.cloudinaryPublicId) {
    await deleteFromCloudinary(note.cloudinaryPublicId, note.resourceType);
  }

  return res
    .status(200)
    .json(new ApiResponse(200, null, "Note deleted successfully"));
});

// PATCH /api/v1/notes/:id/status (admin only) body: { status: "approved"|"rejected", reason? }
const updateNoteStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  validateObjectId(id, "note ID");

  const { status, reason } = req.body ?? {};
  if (!["approved", "rejected"].includes(status)) {
    throw new ApiError(400, "Status must be either 'approved' or 'rejected'");
  }

  const note = await Note.findById(id);
  if (!note) {
    throw new ApiError(404, "Note not found");
  }

  const previousStatus = note.status;
  note.status = status;
  await note.save();

  if (previousStatus !== status) {
    if (status === "approved") {
      await Promise.all([notifyNoteApproved(note), notifyNewNote(note)]);
    } else if (status === "rejected") {
      await notifyNoteRejected(note, optionalString(reason, "Reason"));
    }
  }

  await note.populate(NOTE_POPULATE);
  const responseNote = note.toObject();
  delete responseNote.cloudinaryPublicId;
  delete responseNote.resourceType;

  return res
    .status(200)
    .json(new ApiResponse(200, responseNote, `Note ${status} successfully`));
});

export {
  uploadNote,
  getAllNotes,
  getMyNotes,
  getNoteById,
  updateNote,
  deleteNote,
  updateNoteStatus,
};
