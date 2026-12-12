import mongoose from "mongoose";

const downloadSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: [true, "User is required"],
    index: true,
  },
  noteId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Note",
    required: [true, "Note is required"],
    index: true,
  },
  downloadedAt: {
    type: Date,
    default: Date.now,
    index: true,
  },
});

downloadSchema.index({ userId: 1, downloadedAt: -1 });
downloadSchema.index({ noteId: 1, downloadedAt: -1 });

const Download = mongoose.model("Download", downloadSchema);

export default Download;
