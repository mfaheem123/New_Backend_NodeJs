const express = require("express");
const router = express.Router();
const notificationController = require("../controllers/notificationController");

router.get("/get", notificationController.getNotifications);
router.post("/read", notificationController.markAsRead);

module.exports = router;