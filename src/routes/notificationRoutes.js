const express = require("express");
const router = express.Router();
const notificationController = require("../controllers/notificationController");

// Agar auth middleware hai to yahan lagayen: router.use(authMiddleware);
router.get("/get", notificationController.getNotifications);
router.post("/read", notificationController.markAsRead);

module.exports = router;