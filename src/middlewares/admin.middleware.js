import { ApiError } from "../utils/api-errors.js";

const authorizeRoles = (...allowedRoles) => {
  const normalized = allowedRoles.map((role) => String(role).toLowerCase());
  return (req, _res, next) => {
    if (!req.user) {
      return next(new ApiError(401, "Unauthorized access"));
    }
    const userRole = String(req.user.role || "").toLowerCase();
    if (!normalized.includes(userRole)) {
      return next(
        new ApiError(403, "Forbidden: you do not have permission for this action")
      );
    }
    return next();
  };
};

const verifyAdmin = authorizeRoles("admin");

export { verifyAdmin, authorizeRoles };
