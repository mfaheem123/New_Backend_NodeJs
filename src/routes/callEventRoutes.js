const express = require("express");
const router = express.Router();
const callEventController = require("../controllers/callEventController");
const verifyVipVoipToken = require("../middlewares/verifyVipVoipToken");

router.post(
  "/receivecallevents",
  verifyVipVoipToken,
  callEventController.receiveCallEvents,
);

// Call logs endpoint (matches reference query params: offset, limit, status, + optional company_id, mobile, from, to)
router.get("/call-logs-by-status", callEventController.getCallLogs);
router.get("/live", callEventController.getLiveCalls);
router.get("/getcallevents", callEventController.getCallEvents);
router.delete("/deletecallevents", callEventController.deleteCallEvents);

module.exports = router;
