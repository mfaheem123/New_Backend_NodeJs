// const CallEventModel = require("../models/callEventModel");
// const { notifyCLIOpen } = require("../sockets/cliWebSocket");
// // const { getIO } = require("../sockets/io");
// // const io = getIO();

// function normalizeStatus(status) {
//   if (!status) return null;

//   switch (status.toUpperCase()) {
//     case "RINGING":
//       return "Ringing";
//     case "IN_USE":
//     case "IN USE":
//       return "In use";
//     case "IDLE":
//       return "Idle";
//     default:
//       return null;
//   }
// }

// exports.receiveCallEvents = async (req, res) => {
//   try {
//     const { token, events } = req.body;
//     console.log(
//       "🚀 INCOMING CALL EVENT BODY:",
//       JSON.stringify(req.body, null, 2),
//     );

//     if (!token || !Array.isArray(events)) {
//       return res.status(400).json({
//         message: "Invalid payload. Token and events array are required.",
//       });
//     }

//     // 1️⃣ Create batch
//     const batchId = await CallEventModel.createBatch(token);

//     // 2️⃣ Process events one by one
//     for (const event of events) {
//       const normalizedStatus = normalizeStatus(event.status);

//       if (!normalizedStatus) {
//         console.warn("❌ Invalid status received:", event.status);
//         continue; // skip invalid event
//       }

//       // ✅ COMPANY FIND BY DIALED NUMBER
//       const companyId = await CallEventModel.getCompanyIdByCallEvent(
//         event.dialledNumber,
//       );

//       if (!companyId) {
//         console.warn("❌ Company not found:", event.dialledNumber);
//         continue;
//       }

//       // 🔹 Save event and get saved record
//       const savedEvent = await CallEventModel.insertSingleEvent(batchId, {
//         ...event,
//         status: normalizedStatus,
//       });

//       // 🔥 CLI ONLY ON FIRST IN_USE
//       if (normalizedStatus === "In use" && savedEvent.cli_triggered === false) {
//         //WITHOUT COMPANY ID
//         // notifyCLIOpen(event.extension, {
//         //   callId: event.callId,
//         //   callerId: event.callerId,
//         //   extension: event.extension,
//         // });

//         //WITH COMPANY ID
//         notifyCLIOpen(
//           companyId, // company filter
//           event.extension,
//           {
//             callId: event.callId,
//             callerId: event.callerId,
//             extension: event.extension,
//             dialledNumber: event.dialledNumber,
//           },
//         );

//         // 3️⃣ Mark as triggered
//         await CallEventModel.markCliTriggered(savedEvent.id);
//       }
//     }

//     res.status(200).json({
//       message: "Call Events Saved Successfully.",
//       batchId,
//     });
//   } catch (error) {
//     console.error("receiveCallEvents error:", error);
//     res.status(500).json({ message: "Internal Server Error" });
//   }
// };

// exports.getCallEvents = async (req, res) => {
//   try {
//     const { token } = req.query;

//     if (!token) {
//       return res.status(400).json({ message: "Token is required." });
//     }

//     const events = await CallEventModel.getEventsByToken(token);

//     if (events.length === 0) {
//       return res.status(404).json({
//         message: "No call events found for this token.",
//       });
//     }

//     res.status(200).json({
//       message: "Call events retrieved successfully.",
//       data: events,
//     });
//   } catch (error) {
//     console.error("getCallEvents error:", error);
//     res.status(500).json({ message: "Internal Server Error" });
//   }
// };

// exports.deleteCallEvents = async (req, res) => {
//   try {
//     const { token } = req.query;

//     if (!token) {
//       return res.status(400).json({ message: "Token is Required." });
//     }

//     const deleted = await CallEventModel.deleteEventsByToken(token);

//     if (deleted === 0) {
//       return res.status(404).json({
//         message: "No call events found for this token.",
//       });
//     }

//     res.status(200).json({
//       message: "Call Events Deleted Successfully.",
//     });
//   } catch (error) {
//     console.error("deleteCallEvents error:", error);
//     res.status(500).json({ message: "Internal Server Error" });
//   }
// };

////////////////////////////////////////////////////////////////////////////////////////////////////////////////////

//NEW CODE WITH CALL LOGS AND COMPANY ID WORKING
const CallEventModel = require("../models/callEventModel");
const { notifyCLIOpen, notifyCLICallEnded } = require("../sockets/cliWebSocket");

function normalizeStatus(status) {
  if (!status) return null;

  switch (status.toUpperCase()) {
    case "RINGING":
      return "Ringing";
    case "IN_USE":
    case "IN USE":
      return "In use";
    case "IDLE":
      return "Idle";
    default:
      return null;
  }
}

// ---------------------------------------------------------
// RECEIVE CALL EVENTS FROM VIP VOIP
// ---------------------------------------------------------
exports.receiveCallEvents = async (req, res) => {
  try {
    const { token, events } = req.body;
    console.log(
      "🚀 INCOMING CALL EVENT BODY:",
      JSON.stringify(req.body, null, 2),
    );

    if (!token || !Array.isArray(events)) {
      return res.status(400).json({
        message: "Invalid payload. Token and events array are required.",
      });
    }

    // 1. Create batch
    const batchId = await CallEventModel.createBatch(token);

    // 2. Process events one by one
    for (const event of events) {
      const normalizedStatus = normalizeStatus(event.status);

      if (!normalizedStatus) {
        console.warn("❌ Invalid status received:", event.status);
        continue;
      }

      // Company find by dialed number
      const companyId = await CallEventModel.getCompanyIdByCallEvent(
        event.dialledNumber,
      );

      if (!companyId) {
        console.warn("❌ Company not found:", event.dialledNumber);
        continue;
      }

      const normalizedEvent = {
        ...event,
        status: normalizedStatus,
      };

      // Save raw event with company_id
      const savedEvent = await CallEventModel.insertSingleEvent(
        batchId,
        companyId,
        normalizedEvent,
      );

      // Update consolidated call_logs row
      await CallEventModel.upsertCallLogFromEvent(companyId, normalizedEvent);

      // CLI only on first IN_USE
      // if (normalizedStatus === "In use" && savedEvent.cli_triggered === false) {
      //   notifyCLIOpen(companyId, event.extension, {
      //     callId: event.callId,
      //     callerId: event.callerId,
      //     extension: event.extension,
      //     dialledNumber: event.dialledNumber,
      //   });

      //   await CallEventModel.markCliTriggered(savedEvent.id);
      // }

      // NEW CODE FOR MULTIPLE CLI
      if (normalizedStatus === "In use" && savedEvent.cli_triggered === false) {
        const effectiveCallId =
          event.callId ||
          `ext-${event.extension}-${event.callerId || "anon"}-${event.time || Date.now()}`;

        notifyCLIOpen(companyId, event.extension, {
          sessionKey: `${event.extension}:${effectiveCallId}`,
          callId: effectiveCallId,
          callerId: event.callerId,
          extension: event.extension,
          dialledNumber: event.dialledNumber,
          status: "In use",
        });

        await CallEventModel.markCliTriggered(savedEvent.id);
      } else if (normalizedStatus === "Idle") {
        const effectiveCallId =
          event.callId ||
          `ext-${event.extension}-${event.callerId || "anon"}-${event.time || Date.now()}`;

        notifyCLICallEnded(companyId, event.extension, {
          sessionKey: `${event.extension}:${effectiveCallId}`,
          callId: effectiveCallId,
          extension: event.extension,
          status: "Idle",
        });
      }
    }

    res.status(200).json({
      message: "Call Events Saved Successfully.",
      batchId,
    });
  } catch (error) {
    console.error("receiveCallEvents error:", error);
    res.status(500).json({ message: "Internal Server Error" });
  }
};

// ---------------------------------------------------------
// GET CALL LOGS BY STATUS (WITH OPTIONAL FILTERS)
// ---------------------------------------------------------
exports.getCallLogs = async (req, res) => {
  try {
    const {
      company_id,
      companyId,
      status,
      mobile,
      from,
      to,
      offset = 0,
      limit = 100,
    } = req.query;

    const resolvedCompanyId = company_id || companyId || req.user?.companyId;

    const { count, call_logs } = await CallEventModel.getCallLogsByStatus({
      companyId: resolvedCompanyId,
      status,
      mobile,
      from,
      to,
      offset,
      limit,
    });

    return res.status(200).json({
      status: true,
      count,
      call_logs,
    });
  } catch (error) {
    console.error("getCallLogs error:", error);
    return res.status(500).json({
      status: false,
      count: 0,
      call_logs: [],
      message: "Internal Server Error",
    });
  }
};

// ---------------------------------------------------------
// GET CALL EVENTS BY TOKEN
// ---------------------------------------------------------
exports.getCallEvents = async (req, res) => {
  try {
    const { token } = req.query;

    if (!token) {
      return res.status(400).json({ message: "Token is required." });
    }

    const events = await CallEventModel.getEventsByToken(token);

    if (events.length === 0) {
      return res.status(404).json({
        message: "No call events found for this token.",
      });
    }

    res.status(200).json({
      message: "Call events retrieved successfully.",
      data: events,
    });
  } catch (error) {
    console.error("getCallEvents error:", error);
    res.status(500).json({ message: "Internal Server Error" });
  }
};

// ---------------------------------------------------------
// DELETE CALL EVENTS BY TOKEN
// ---------------------------------------------------------
exports.deleteCallEvents = async (req, res) => {
  try {
    const { token } = req.query;

    if (!token) {
      return res.status(400).json({ message: "Token is Required." });
    }

    const deleted = await CallEventModel.deleteEventsByToken(token);

    if (deleted === 0) {
      return res.status(404).json({
        message: "No call events found for this token.",
      });
    }

    res.status(200).json({
      message: "Call Events Deleted Successfully.",
    });
  } catch (error) {
    console.error("deleteCallEvents error:", error);
    res.status(500).json({ message: "Internal Server Error" });
  }
};

// ---------------------------------------------------------
// GET LIVE CALLS BY EXTENSION
// ---------------------------------------------------------
exports.getLiveCalls = async (req, res) => {
  try {
    const { extension, company_id, companyId } = req.query;

    if (!extension || String(extension).trim() === "") {
      return res.status(400).json({
        status: false,
        count: 0,
        live_calls: [],
        message: "Extension query parameter is required.",
      });
    }

    const resolvedCompanyId = company_id || companyId || req.user?.companyId;

    const liveCalls = await CallEventModel.getLiveCallsByExtension({
      extension,
      companyId: resolvedCompanyId,
    });

    return res.status(200).json({
      status: true,
      count: liveCalls.length,
      live_calls: liveCalls,
    });
  } catch (error) {
    console.error("getLiveCalls error:", error);
    return res.status(500).json({
      status: false,
      count: 0,
      live_calls: [],
      message: "Internal Server Error",
    });
  }
};
