import mongoose from "mongoose";

const noteSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Title is required"],
      trim: true,
      maxlength: [200, "Title cannot exceed 200 characters"],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [1000, "Description cannot exceed 1000 characters"],
      default: "",
    },
    fileName: {
      type: String,
      required: [true, "File name is required"],
      trim: true,
    },
    fileUrl: {
      type: String,
      required: [true, "File URL is required"],
      trim: true,
      match: [/^https?:\/\/\S+$/, "File URL must be a valid HTTP/HTTPS URL"],
    },
    cloudinaryPublicId: {
      type: String,
      trim: true,
      select: false,
    },
    resourceType: {
      type: String,
      trim: true,
      default: "raw",
      enum: ["raw", "image", "video"],
      select: false,
    },
    fileType: {
      type: String,
      trim: true,
      lowercase: true, // e.g. "pdf", "docx", "pptx"
      enum: {
        values: ["pdf", "doc", "docx", "ppt", "pptx"],
        message: "File type must be pdf, doc, docx, ppt or pptx",
      },
    },
    fileSize: {
      type: Number,
      min: [0, "File size cannot be negative"], // in bytes
    },
    subjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Subject",
      required: [true, "Subject is required"],
      index: true,
    },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
      index: true,
    },
    semesterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Semester",
      index: true,
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Uploader is required"],
      index: true,
    },
    downloadCount: {
      type: Number,
      default: 0,
      min: [0, "Download count cannot be negative"],
    },
    status: {
      type: String,
      enum: {
        values: ["pending", "approved", "rejected"],
        message: "Status must be pending, approved or rejected",
      },
      default: "pending",
      index: true,
    },
  },
  { timestamps: true }
);

noteSchema.index({ status: 1, downloadCount: -1 });
noteSchema.index({ subjectId: 1, status: 1 });
noteSchema.index({ status: 1, createdAt: -1 });

const Note = mongoose.model("Note", noteSchema);

export default Note;
