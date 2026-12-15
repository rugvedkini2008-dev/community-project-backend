import { v2 as cloudinary } from "cloudinary";
import { ApiError } from "../utils/api-errors.js";

let isConfigured = false;

const ensureCloudinaryConfigured = () => {
  if (isConfigured) return;

  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } =
    process.env;

  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    throw new ApiError(
      500,
      "Cloudinary is not configured. Missing CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, or CLOUDINARY_API_SECRET."
    );
  }

  cloudinary.config({
    cloud_name: CLOUDINARY_CLOUD_NAME,
    api_key: CLOUDINARY_API_KEY,
    api_secret: CLOUDINARY_API_SECRET,
    secure: true,
  });

  isConfigured = true;
};

const uploadBufferToCloudinary = (buffer, { folder = "student-notes", fileName } = {}) => {
  ensureCloudinaryConfigured();

  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: "raw",
        use_filename: Boolean(fileName),
        unique_filename: true,
        filename_override: fileName,
      },
      (error, result) => {
        if (error) {
          return reject(
            new ApiError(502, `Cloud file upload failed: ${error.message}`)
          );
        }
        resolve({
          secureUrl: result.secure_url,
          publicId: result.public_id,
          resourceType: result.resource_type || "raw",
          bytes: result.bytes,
        });
      }
    );

    uploadStream.end(buffer);
  });
};

const deleteFromCloudinary = async (publicId, resourceType = "raw") => {
  if (!publicId) return null;
  ensureCloudinaryConfigured();

  try {
    return await cloudinary.uploader.destroy(publicId, {
      resource_type: resourceType,
    });
  } catch (error) {
    console.error(`[cloudinary] Failed to delete ${publicId}:`, error.message);
    return null;
  }
};

const getSignedDownloadUrl = ({
  publicId,
  resourceType = "raw",
  format = "",
}) => {
  if (!publicId) return null;
  ensureCloudinaryConfigured();

  const resolvedFormat = resourceType === "raw" ? "" : format;
  return cloudinary.utils.private_download_url(publicId, resolvedFormat, {
    resource_type: resourceType,
    type: "upload",
    expires_at: Math.floor(Date.now() / 1000) + 300,
  });
};

export { uploadBufferToCloudinary, deleteFromCloudinary, getSignedDownloadUrl };
