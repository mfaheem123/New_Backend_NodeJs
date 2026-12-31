const pool = require("../db");
const bookingService = require("../services/bookingService");
const { sendBookingSMS, sendViaArrivalSMS } = require("../utils/sendBookingSMS");
const {
  getTodayBookings,
  // getAllBookings,
  getRecentBookings,
  getCompletedBookings,
  getWebBookings,
  getQuotedBookings,
  getIvrBookings,
  getAppBookings,
  getPreBookings,
  getBookingsByTab,
  getBookingByIdEnriched,
  findBookingById,
  trashBooking,
  findExistingBookings,
  trashMultipleBookings,
  updateBookingStatus,
  updateBookingFares,
  getBookingByDriverId,
  updateBookingonRoute,
  getBookingByDriverCommission,
  getBookingStatusById,
  getBookingByDriverIdAndStatus,
  hasActiveBookingToday,
  getDriverCurrentJob,
  updateBookingFareCharges,
  getDriverTotalEarning,
  getBookingByCustomerId,
  getBookingByCustomerMobile,
  getScheduleBookingByCustomerId,
  checkDriverFobBooking,
  getFOBBookingHIstoryByDriverId,
  completeBoookingByController,
  updateDashboardBookingFares,
  recoverDashboardBooking,
  getCompletedBookingLogsByDriverId,
  getDriverEarningsStatistics,
  getBookingStatisticsData,
  getBookingStatisticsGraphData,
  getIncomeReportData,
  getDriverTodayEarning,
  getBookingsForCustomerInvoice,
  getBookingByReferenceNumber,
  getClearBookings,
  clearSelectedBookings,
  clearAllBookings,
  getDriverEarningsBookings,
  noPickupDashboardBooking,
  getFutureBookingHIstoryByDriverId,
  deleteBookingByIdModel,
  findBookingforDelete,
  getSearchBookingsData,
  getDriverBookingStatisticsData,
  cancelBookingById,
  getBookingDriverCustomerById,
  getAllMultiBookings,
  fetchBookingsByMultiBookingId,
  getBookingsForCustomerPreInvoice,
  getDriverPcoReport,
  getVehiclePcoReport,
  confirmBookingById,
} = require("../models/bookingModel");
const Driver = require("../models/driverModel");
const {
  notifyBusyDriverUpdate,
  notifyDriverBookingStatusWeb,
} = require("../sockets/driverWebSocket");
const {
  notifyDriverBookingStatus,
  notifyBookingStatusToCustomer,
} = require("../sockets/driverTrackingSocket");
const {
  sendBookingNotification,
  sendRideAcceptedNotification,
  sendRecoverBookingNotification,
  sendDriverRecoverBookingNotification,
  sendRejectRecoverBookingNotification,
  sendDriverNoPickupBookingNotification,
  sendRejectNoPickupBookingNotification,
  sendNoPickupBookingNotification,
  sendNoShowBookingNotification,
  sendCompleteBookingFromWebNotification,
} = require("../services/notificationService");
const DriverShiftHistory = require("../models/driverShiftHistoryModel");
const SinbinService = require("../services/sinbinService");
const AuditModel = require("../models/auditModel");
const { syncDriverState } = require("../services/driverStateService");

function parseJSONFields(row) {
  if (!row) return row;
  // Agar array hai to har booking ko individually parse karo
  if (Array.isArray(row)) {
    return row.map((item) => parseJSONFields(item));
  }
  const jsonFields = [
    "viapoints",
    "restricted_drivers",
    "notes",
    "child_seat",
    "skipped_bookings",
    "driver_attributes",
  ];

  const parsed = { ...row };

  jsonFields.forEach((field) => {
    if (parsed[field] && typeof parsed[field] === "string") {
      try {
        parsed[field] = JSON.parse(parsed[field]);
      } catch (e) {
        console.log(`JSON parse failed for field: ${field}`);
      }
    }
  });

  return parsed;
}

// Helper: Parse booking_status_id from array, JSON string "[11,12]", or comma string "11,12"
function parseStatusIds(rawStatusIds) {
  if (!rawStatusIds) return [11, 12];

  if (Array.isArray(rawStatusIds)) {
    return rawStatusIds.map(Number).filter((n) => !isNaN(n));
  }

  if (typeof rawStatusIds === "string") {
    const trimmed = rawStatusIds.trim();
    if (trimmed.startsWith("[")) {
      const parsed = JSON.parse(trimmed);
      if (!Array.isArray(parsed)) return null;
      return parsed.map(Number).filter((n) => !isNaN(n));
    }
    return trimmed
      .split(",")
      .map((s) => Number(s.trim()))
      .filter((n) => !isNaN(n));
  }

  return null;
}

// Shared validation & status resolution helper for PCO reports
function resolvePcoQuery(req) {
  const {
    from_date,
    to_date,
    subsidiary_id,
    booking_status_id,
    job_type,
    company_id,
  } = req.query;

  if (!from_date || !to_date) {
    return {
      error: {
        status: 400,
        body: {
          status: false,
          message: "from_date and to_date are required",
        },
      },
    };
  }

  if (new Date(from_date) > new Date(to_date)) {
    return {
      error: {
        status: 400,
        body: {
          status: false,
          message: "from_date cannot be later than to_date",
        },
      },
    };
  }

  let parsedCompanyId = null;
  if (
    company_id !== undefined &&
    company_id !== null &&
    String(company_id).trim() !== ""
  ) {
    parsedCompanyId = Number(company_id);
    if (Number.isNaN(parsedCompanyId) || parsedCompanyId <= 0) {
      return {
        error: {
          status: 400,
          body: {
            status: false,
            message: "company_id must be a valid positive number",
          },
        },
      };
    }
  }

  let statusIds;

  // Support explicit job_type ("all" | "completed" | "cancelled") alongside booking_status_id
  if (job_type) {
    const normalized = String(job_type).trim().toLowerCase();
    if (normalized === "completed") statusIds = [11];
    else if (normalized === "cancelled") statusIds = [12];
    else if (normalized === "all") statusIds = [11, 12];
  }

  if (!statusIds) {
    statusIds = parseStatusIds(booking_status_id);
  }

  if (!statusIds || statusIds.length === 0) {
    return {
      error: {
        status: 400,
        body: {
          status: false,
          message:
            "booking_status_id must be a valid array or IDs (e.g. [11,12], [11], or [12])",
        },
      },
    };
  }

  return {
    filters: {
      from_date,
      to_date,
      subsidiary_id: subsidiary_id ? Number(subsidiary_id) : null,
      booking_status_ids: statusIds,
      company_id: parsedCompanyId,
    },
  };
}

// Helper Function: Driver Vehicle Type Match Check
const validateDriverVehicle = async (
  driverId,
  requiredVehicleTypeId,
  label = "Driver",
) => {
  if (!driverId) return null;

  // Extra whitespace trimming (jaise payload mein " 167" aa raha hai)
  const cleanDriverId = String(driverId).trim();
  if (!cleanDriverId) return null;

  const driver = await Driver.getById(cleanDriverId);

  if (!driver) {
    return `${label} not found`;
  }

  if (driver.session_status === "logged_out") {
    return `${label} is Logged Out`;
  }

  const driverVehicleTypeId =
    driver.vehicle?.vehicle_type?.id || driver.vehicle?.vehicle_type_id;

  if (!driverVehicleTypeId) {
    return `${label} has no vehicle or vehicle type assigned`;
  }

  if (String(requiredVehicleTypeId).trim() !== String(driverVehicleTypeId)) {
    return `${label} Vehicle Does Not Match Required Booking Vehicle`;
  }

  return null; // Sab kuch correct hai
};

// Helper: "YYYY-MM-DD HH:mm:ss" format (ya frontend se aayi string)
function formatDbDateTime(date = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  );
}

// Helper: Via points JSON string mein arrived / passenger_on_board update karna
async function updateViaPointTimestamp({
  bookingId,
  rawViapoints,
  viaIndex,
  field, // "arrived" | "passenger_on_board"
  timestamp,
  dbQuery, // aapka pg pool/client query wrapper
}) {
  if (!rawViapoints) return { updated: false, reason: "NO_VIAPOINTS" };

  let viaList;
  try {
    viaList =
      typeof rawViapoints === "string"
        ? JSON.parse(rawViapoints)
        : rawViapoints;
  } catch (e) {
    console.error("❌ Invalid viapoints JSON:", e);
    return { updated: false, reason: "INVALID_JSON" };
  }

  if (!Array.isArray(viaList) || viaList.length === 0) {
    return { updated: false, reason: "EMPTY_VIAPOINTS" };
  }

  // Agar via_index nahi aaya to pehla via jisme wo field empty/null ho
  let targetIndex =
    typeof viaIndex === "number" && viaIndex >= 0 ? viaIndex : -1;

  if (targetIndex === -1) {
    if (field === "arrived") {
      targetIndex = viaList.findIndex((v) => !v.arrived);
    } else {
      targetIndex = viaList.findIndex(
        (v) => v.arrived && !v.passenger_on_board,
      );
      if (targetIndex === -1) {
        targetIndex = viaList.findIndex((v) => !v.passenger_on_board);
      }
    }
  }

  if (targetIndex < 0 || targetIndex >= viaList.length) {
    return {
      updated: false,
      reason: "INVALID_VIA_INDEX",
    };
  }

  const finalTimestamp =
    typeof timestamp === "string" && timestamp.trim()
      ? timestamp.trim()
      : formatDbDateTime();

  viaList[targetIndex] = {
    ...viaList[targetIndex],
    [field]: finalTimestamp,
    ...(field === "passenger_on_board" ? { active: true } : {}),
  };

  const updatedJsonString = JSON.stringify(viaList);

  await dbQuery(`UPDATE bookings SET viapoints = $1 WHERE id = $2`, [
    updatedJsonString,
    bookingId,
  ]);

  return {
    updated: true,
    viaIndex: targetIndex,
    field,
    timestamp: finalTimestamp,
    viapoints: viaList,
  };
}

// Helper: Booking Audit Log
async function logBookingAudit({
  req,
bookingData,
bookingId,
driverId,
activityMessage,
}) {
if (!activityMessage) return;
try {
await AuditModel.createAuditLog({
type: "booking",
operation: "activity",
previous: [],
next: [activityMessage],
employee_id: req.user?.id || bookingData.employee_id || null,
booking_id: bookingId,
driver_id: driverId || null,
company_id: bookingData.company_id || 1,
});
} catch (auditErr) {
console.error("❌ Audit Log Error on Status Update:", auditErr);
}
  }

// ---------------------------------------------------------
// CREATE BOOKINGS CONTROLLER
// ---------------------------------------------------------
exports.createBooking = async (req, res) => {
  try {
    console.log(
      "🚀 INCOMING ADD BOOKING BODY:",
      JSON.stringify(req.body, null, 2),
    );

    const payload = req.body;

    // 1️⃣ Primary / Outbound Booking Driver Validation
    if (payload.driver_id) {
      const driverError = await validateDriverVehicle(
        payload.driver_id,
        payload.vehicle_type_id,
        "Driver",
      );
      if (driverError) {
        return res.status(400).json({ status: false, message: driverError });
      }
    }

    // 2️⃣ Return Journey Validation (Journey Type 3 OR Return Driver Present)
    const isReturnJourney =
      String(payload.journey_type_id).trim() === "3" ||
      Boolean(payload.return_driver_id);

    if (isReturnJourney && payload.return_driver_id) {
      // Return booking ke vehicle_type_id agar alag pass na hua ho tou fallback main vehicle_type_id hoga
      const targetReturnVehicleTypeId =
        payload.return_vehicle_type_id || payload.vehicle_type_id;

      const returnDriverError = await validateDriverVehicle(
        payload.return_driver_id,
        targetReturnVehicleTypeId,
        "Return Driver",
      );

      if (returnDriverError) {
        return res
          .status(400)
          .json({ status: false, message: returnDriverError });
      }
    }

    // Process Booking
    const result = await bookingService.create(payload);

    // Parse JSON fields inside results before sending
    if (result.bookings) {
      result.bookings = result.bookings.map(parseJSONFields);
    }
    if (result.return_booking) {
      result.return_booking = result.return_booking.map(parseJSONFields);
    }

    return res.status(200).json({ status: true, ...result });
  } catch (err) {
    console.error("createBooking error", err);
    res
      .status(500)
      .json({ status: false, error: err.message || "Internal error" });
  }
};

// ---------------------------------------------------------
// GET BOOKINGS SECTIONS
// ---------------------------------------------------------
exports.getBookingSections = async (req, res) => {
  try {
    const tabId = parseInt(req.params.id);

    let bookings = [];
    let tabName = "";

    switch (tabId) {
      case 1:
        tabName = "TODAY BOOKINGS";
        bookings = (await getTodayBookings()).map(parseJSONFields);
        break;

      case 2:
        tabName = "PRE BOOKINGS";
        bookings = (await getPreBookings()).map(parseJSONFields);
        break;

      case 3:
        tabName = "RECENT BOOKINGS";
        bookings = (await getRecentBookings()).map(parseJSONFields);
        break;

      case 4:
        tabName = "COMPLETED BOOKINGS";
        bookings = (await getCompletedBookings()).map(parseJSONFields);
        break;

      case 5:
        tabName = "QUOTED BOOKINGS";
        bookings = (await getQuotedBookings()).map(parseJSONFields);
        break;

      case 6:
        tabName = "IVR BOOKINGS";
        bookings = (await getIvrBookings()).map(parseJSONFields);
        break;

      case 7:
        tabName = "WEB BOOKINGS";
        bookings = (await getWebBookings()).map(parseJSONFields);
        break;

      case 8:
        tabName = "APP BOOKINGS";
        bookings = (await getAppBookings()).map(parseJSONFields);
        break;

      default:
        return res.status(400).json({
          success: false,
          message: "Invalid booking tab id",
        });
    }

    return res.status(200).json({
      success: true,
      tab_id: tabId,
      tab_name: tabName,
      booking_count: bookings.length,
      data: bookings,
    });
  } catch (error) {
    console.error("Error loading Booking Section:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

// ---------------------------------------------------------
// GET BOOKINGS BY TABS (PAGINATION + SEARCHING)
// ---------------------------------------------------------
exports.getBookingByTabs = async (req, res) => {
  try {
    const tabId = parseInt(req.params.id);
    const jobDue =
      Number.isInteger(parseInt(req.query.job_due)) &&
        parseInt(req.query.job_due) > 0
        ? parseInt(req.query.job_due)
        : null;

    let {
      page = 1,
      limit = 20,
      reference_number,
      pickup_date,
      pickup_time,
      name,
      pickup,
      dropoff,
      account_name,
      driver_name,
      vehicle_type_name,
      notes,
      fares,
      booking_status,
      journey_type,
      payment_type,
      company_id,
    } = req.query;

    page = parseInt(page);
    limit = parseInt(limit);
    const offset = (page - 1) * limit;

    let tabWhere = "";
    let tabName = "";

    // Default Fallback Ordering
    let orderBy = `(b.pickup_date::date + TRIM(b.pickup_time)::time) ASC`;

    switch (tabId) {
      case 1:
        tabName = "TODAY BOOKINGS";
        tabWhere = `
          DATE(b.pickup_date) = (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/London')::date
          AND b.booking_status_id IN (1, 4, 5, 13, 8, 2)
          AND b.trash = false
          AND b.quotation = false
        `;
        orderBy = `
          TRIM(b.pickup_time)::time ASC,
          b.id ASC
        `;
        break;
      case 2:
        tabName = "PRE BOOKINGS";
        tabWhere = `
        DATE(b.pickup_date) > (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/London')::date
        AND b.booking_status_id NOT IN (11) 
        AND b.trash = false 
        AND b.quotation = false`;
        orderBy = `(b.pickup_date::date + TRIM(b.pickup_time)::time) ASC`;
        break;

      case 3:
        tabName = "RECENT BOOKINGS";
        tabWhere = `
        b.booking_status_id NOT IN (1, 11, 4, 5, 13, 14, 12, 7, 8, 16) 
        AND b.trash = false
        `;
        orderBy = `
          (b.pickup_date::date + TRIM(b.pickup_time)::time) DESC
        `;
        break;

      case 4:
        tabName = "COMPLETED BOOKINGS";
        tabWhere = `
        b.booking_status_id = 11 
        AND b.trash = false
        `;
        orderBy = `
          (b.pickup_date::date + TRIM(b.pickup_time)::time) DESC
        `;
        break;

      case 5:
        tabName = "QUOTED BOOKINGS";
        tabWhere = `
        b.quotation = true 
        AND b.trash = false
        `;
        orderBy = `
          (b.pickup_date::date + TRIM(b.pickup_time)::time) DESC
        `;
        break;

      case 6:
        tabName = "IVR BOOKINGS";
        tabWhere = `
        b.booking_source = 'ivr' 
        AND b.trash = false
        `;
        orderBy = `
          (b.pickup_date::date + TRIM(b.pickup_time)::time) DESC
        `;
        break;

      case 7:
        tabName = "WEB BOOKINGS";
        tabWhere = `
        b.booking_source = 'web' 
        AND b.trash = false
        `;
        orderBy = `
          (b.pickup_date::date + TRIM(b.pickup_time)::time) ASC
        `;
        break;

      case 8:
        tabName = "APP BOOKINGS";
        tabWhere = `
        b.booking_source = 'app' 
        AND b.trash = false
        `;
        orderBy = `
          (b.pickup_date::date + TRIM(b.pickup_time)::time) DESC
        `;
        break;

      case 9:
        tabName = "MULTI BOOKINGS";
        tabWhere = `
        b.booking_type_id = 2 
        AND b.trash = false
        `;
        orderBy = `
          (b.pickup_date::date + TRIM(b.pickup_time)::time) DESC
        `;
        break;

      case 10:
        tabName = "PENDING BOOKINGS";
        tabWhere = `
        b.booking_status_id != 11 
        AND b.trash = false
        `;
        orderBy = `
          (b.pickup_date::date + TRIM(b.pickup_time)::time) DESC
        `;
        break;

      case 11:
        tabName = "TRASH BOOKINGS";
        tabWhere = `
        b.trash = true
        `;
        orderBy = `
          (b.pickup_date::date + TRIM(b.pickup_time)::time) DESC
        `;
        break;

      default:
        return res.status(400).json({ success: false, message: "Invalid tab" });
    }

    if (jobDue && tabId === 1) {
      tabName = `DUE IN ${jobDue} MIN`;

      tabWhere += `
    AND (
      b.pickup_date::date + TRIM(b.pickup_time)::time
    ) BETWEEN (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/London')::timestamp
          AND ((CURRENT_TIMESTAMP AT TIME ZONE 'Europe/London') + make_interval(mins => ${jobDue}))::timestamp
  `;

      orderBy = `
        (b.pickup_date::date + TRIM(b.pickup_time)::time) ASC
      `;
    }

    const { rows, total } = await getBookingsByTab({
      tabWhere,
      offset,
      limit,
      orderBy,
      filters: {
        reference_number,
        pickup_date,
        pickup_time,
        name,
        pickup,
        dropoff,
        account_name,
        driver_name,
        vehicle_type_name,
        notes,
        fares,
        booking_status,
        journey_type,
        payment_type,
        company_id,
      },
    });

    const data = rows.map(parseJSONFields);

    res.json({
      success: true,
      tab_id: tabId,
      tab_name: tabName,
      page,
      limit,
      total,
      total_pages: Math.ceil(total / limit),
      count: data.length,
      data,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  }
};

// ---------------------------------------------------------
// GET BOOKING BY ID
// ---------------------------------------------------------
exports.getBookingById = async (req, res) => {
  const booking_id = parseInt(req.params.id);
  console.log(
    "🚀 INCOMING GET BOOKING BODY:",
    JSON.stringify(req.params, null, 2),
  );

  const booking = await getBookingByIdEnriched(booking_id);

  if (!booking) {
    return res.status(404).json({
      success: false,
      message: "Booking not found",
    });
  }

  // ---------------------------------------------------------
  // ALWAYS PARSE AS ARRAY (Single object ya Array handle karne ke liye)
  // ---------------------------------------------------------
  const normalizedBooking = Array.isArray(booking) ? booking : [booking];

  const data = parseJSONFields(normalizedBooking);

  res.status(200).json({
    success: true,
    booking: data,
  });
};

// ---------------------------------------------------------
// UPDATE BOOKINGS BY ID
// ---------------------------------------------------------
exports.updateBooking = async (req, res) => {
  try {
    const bookingId = parseInt(req.params.id);
    console.log(
      "🚀 INCOMING UPDATE BOOKING BODY:",
      JSON.stringify(req.body, null, 2),
    );

    if (!bookingId) {
      return res.status(400).json({
        success: false,
        message: "Invalid booking id",
      });
    }

    const updated = await bookingService.updateBookingService(
      bookingId,
      req.body,
    );

    if (!updated) {
      return res.status(404).json({
        success: false,
        message: "Booking not found",
      });
    }

    // ---------------------------------------------------------
    // ARRAY FORMAT NORMALIZATION FOR RESPONSE
    // ---------------------------------------------------------
    let bookingArray = [];

    if (Array.isArray(updated)) {
      bookingArray = updated;
    } else if (Array.isArray(updated.bookings)) {
      bookingArray = updated.bookings;
    } else if (updated.booking && updated.return_booking) {
      bookingArray = [updated.booking, updated.return_booking].filter(Boolean);
    } else if (updated.booking) {
      if (Array.isArray(updated.booking)) {
        bookingArray = updated.booking;
      } else if (typeof updated.booking === "object") {
        // Agar numeric-keyed map ("0": {...}, "1": {...}) hai toh values lo,
        // warna single booking object ko array mein wrap karo
        const keys = Object.keys(updated.booking);
        const isNumericMap =
          keys.length > 0 && keys.every((k) => /^\d+$/.test(k));
        bookingArray = isNumericMap
          ? Object.values(updated.booking)
          : [updated.booking];
      }
    } else {
      bookingArray = [updated];
    }

    // JSON String fields parse karein
    const formattedBookings = bookingArray
      .filter((item) => item && typeof item === "object")
      .map(parseJSONFields);

    return res.status(200).json({
      success: true,
      booking: formattedBookings,
    });
  } catch (err) {
    console.error("updateBooking error:", err);
    res.status(500).json({
      success: false,
      message: err.message || "Internal server error",
    });
  }
};

// ---------------------------------------------------------
// DELETE SINGLE BOOKING BY ID (TRASH MOVE)
// ---------------------------------------------------------
exports.deleteBooking = async (req, res) => {
  try {
    const bookingId = parseInt(req.params.id);

    const booking = await findBookingById(bookingId);

    if (booking.rowCount === 0) {
      return res.status(404).json({
        status: false,
        message: "Booking not found",
      });
    }

    await trashBooking(bookingId);

    return res.status(200).json({
      status: true,
      message: "Booking Deleted Successfully",
    });
  } catch (error) {
    console.error("Delete Booking Error:", error);
    return res.status(500).json({
      status: false,
      message: "Internal Server Error",
    });
  }
};

// ---------------------------------------------------------
// BULK DELETE BOOKINGS (TRASH MOVE)
// ---------------------------------------------------------
exports.deleteMultipleBookings = async (req, res) => {
  try {
    let { id } = req.body;

    // parse stringified array
    if (typeof id === "string") {
      id = JSON.parse(id);
    }

    // force numbers
    id = id.map(Number);

    if (!Array.isArray(id) || id.length === 0) {
      return res.status(400).json({
        status: false,
        message: "id must be a non-empty array",
      });
    }

    const existing = await findExistingBookings(id);

    // convert DB ids to numbers
    const existingIds = existing.rows.map((row) => Number(row.id));

    const missingIds = id.filter((item) => !existingIds.includes(item));

    await trashMultipleBookings(existingIds);

    if (missingIds.length > 0) {
      return res.status(207).json({
        status: false,
        message: "Some bookings not found",
        deleted_ids: existingIds,
        missing_ids: missingIds,
      });
    }

    return res.status(200).json({
      status: true,
      message: "Bookings Deleted Successfully",
    });
  } catch (error) {
    console.error("Multiple Delete Error:", error);
    return res.status(500).json({
      status: false,
      message: "Internal Server Error",
    });
  }
};

// ---------------------------------------------------------
// UPDATE BOOKING STATUS
// ---------------------------------------------------------
// exports.updateBookingStatus = async (req, res) => {
//   try {
//     const bookingId = parseInt(req.params.id);
//     const { booking_status_id, driver_web_complete } = req.body;
//     console.log(
//       "🚀 INCOMING UPDATE BOOKING STATUS BODY:",
//       JSON.stringify(req.body, null, 2),
//     );

//     if (!booking_status_id) {
//       return res.status(400).json({
//         status: false,
//         message: "booking_status_id is required",
//       });
//     }

//     const booking = await findBookingById(bookingId);
//     console.log("Booking Details: ", booking.rows[0]);
//     if (booking.rowCount === 0) {
//       return res.status(404).json({
//         status: false,
//         message: "Booking not found",
//       });
//     }

//     const bookingData = booking.rows[0];
//     const driverId = bookingData.driver_id;
//     const customerId = bookingData.customer_id;
//     const booking_source = bookingData.booking_source;
//     console.log("Booking Source: ", booking_source);

//     // 1. ARRIVED (Status 6) — 2 Hours Future Check
//     if (booking_status_id == 6) {
//       const pickupDate = bookingData.pickup_date;
//       const pickupTime = bookingData.pickup_time;

//       const now = new Date();

//       // Parse booking date
//       const [bookingYear, bookingMonth, bookingDay] = pickupDate
//         .split("-")
//         .map(Number);

//       // Parse booking time
//       const [hours, minutes, seconds = 0] = pickupTime.split(":").map(Number);

//       // Actual pickup date & time
//       const pickupDateTime = new Date(
//         bookingYear,
//         bookingMonth - 1,
//         bookingDay,
//         hours,
//         minutes,
//         seconds,
//       );

//       // Difference in hours
//       const diffHours =
//         (pickupDateTime.getTime() - now.getTime()) / (1000 * 60 * 60);

//       console.log("Current Time:", now);
//       console.log("Pickup Time:", pickupDateTime);
//       console.log("Hours Remaining:", diffHours);

//       // More than 2 hours remaining
//       if (bookingData.future == true && diffHours > 2) {
//         return res.status(400).json({
//           status: false,
//           message:
//             "You cannot mark Arrived more than 2 hours before the pickup time.",
//         });
//       }

//       //Update Last Booking Status in Driver Table
//       await Driver.updateDriverLastBooking(driverId, bookingId);

//       // Update Booking on Route Status
//       await updateBookingonRoute(bookingId, false, false, true, false);
//     }

//     // 2. RIDE ACCEPTED (Status 15)
//     if (booking_status_id == 15) {
//       // Agar FOB booking nahi hai toh last booking update karein
//       if (!bookingData.fob) {
//         await Driver.updateDriverLastBooking(driverId, bookingId);
//       }
//       if (booking_source == "app") {
//         await sendRideAcceptedNotification(customerId, bookingData);
//       }
//     }

//     // 3. ON ROUTE (Status 3)
//     if (booking_status_id == 3) {
//       await updateBookingonRoute(bookingId, true, false, true, true);
//       await Driver.updateDriverLastBooking(driverId, bookingId);
//     }

//     // 4. COMPLETED (Status 11)
//     if (booking_status_id == 11) {
//       await updateBookingonRoute(bookingId, false, true, true, true);

//       // Check karein ke next accepted FOB booking hai ya nahi (fob flag true hi rahega)
//       const nextFob = await checkDriverFobBooking(driverId);
//       console.log("FOB CHECK: ", nextFob);

//       if (nextFob) {
//         await Driver.updateDriverLastBooking(driverId, nextFob.id);
//       }

//       if (driver_web_complete == true || driver_web_complete == "true") {
//         await sendCompleteBookingFromWebNotification(driverId, bookingId);
//       }

//       await DriverShiftHistory.addBookingToShift(driverId, bookingId);
//     }

//     // 5. NO SHOW (Status 7)
//     if (booking_status_id == 7) {
//       let message = "This Booking has been marked as No Show.";
//       // Send No Show Notification to Driver
//       await sendNoShowBookingNotification(driverId, bookingId, message);
//     }

//     //6. PASSENGER ON BOARD (Status 9)
//     if (booking_status_id == 9) {
//       await updateBookingonRoute(bookingId, false, false, true, true);
//     }

//     // 7. PEHLE BOOKING STATUS DB MEIN UPDATE KAREIN (Taake syncDriverState ko fresh status mile)
//     await updateBookingStatus(bookingId, booking_status_id);

//     // 8. SIN BIN CHECK FOR REJECT (5) & MISSED (4)
//     if (booking_status_id == 5) {
//       await SinbinService.checkAndApplySinbin(
//         bookingData.company_id,
//         driverId,
//         "REJECT",
//       );
//     } else if (booking_status_id == 4) {
//       await SinbinService.checkAndApplySinbin(
//         bookingData.company_id,
//         driverId,
//         "MISSED",
//       );
//     }

//     // 9. CENTRALIZED STATE SYNC (Available / Busy / FOB / Future / SinBin sab handle karega)
//     if (driverId) {
//       await syncDriverState(driverId);
//     }

//     // 9B. SOCKET NOTIFY — CUSTOMER & DASHBOARD
//     try {
//       await notifyBookingStatusToCustomer(bookingId, Number(booking_status_id));
//       if (driverId) {
//         await notifyDriverBookingStatus(driverId);
//       }
//     } catch (wsErr) {
//       console.error("❌ Socket Status Notify Error:", wsErr);
//     }

//     // =========================================================
//     // 📝 AUDIT LOG GENERATION BASED ON STATUS ID
//     // =========================================================
//     let activityMessage = "";

//     // RIDE ACCEPTED
//     if (booking_status_id == 15) {
//       activityMessage = "driver accepted the booking";
//     }
//     // ON ROUTE
//     else if (booking_status_id == 3) {
//       activityMessage = "driver on route";
//     }
//     // ARRIVED
//     else if (booking_status_id == 6) {
//       activityMessage = "driver arrived at booking";
//     }
//     // COMPLETED
//     else if (booking_status_id == 11) {
//       // Check karein ke controller ne complete kiya ya driver ne
//       activityMessage = "driver completed the booking";
//     }
//     // REJECTED
//     else if (booking_status_id == 5) {
//       activityMessage = "driver rejected the booking";
//     }
//     // MISSED
//     else if (booking_status_id == 4) {
//       activityMessage = "driver missed the booking";
//     }
//     // NO SHOW
//     else if (booking_status_id == 7) {
//       activityMessage = "booking marked as no show";
//     }
//     // PASSENGER ON BOARD
//     else if (booking_status_id == 9) {
//       activityMessage = "driver pob the booking";
//     }

//     // Agar activity message mil jaye toh Audit Log insert karein
//     if (activityMessage) {
//       try {
//         await AuditModel.createAuditLog({
//           type: "booking",
//           operation: "activity",
//           previous: [],
//           next: [activityMessage],
//           employee_id: req.user?.id || bookingData.employee_id || null, // Request user ya existing employee id
//           booking_id: bookingId,
//           driver_id: driverId || null,
//           company_id: bookingData.company_id || 1,
//         });
//       } catch (auditErr) {
//         console.error("❌ Audit Log Error on Status Update:", auditErr);
//       }
//     }

//     // 10. SEND ARRIVED SMS
//     if (booking_status_id == 6) {
//       const freshBooking = await findBookingById(bookingId);
//       console.log("📩 Sending ARRIVED SMS...");
//       await sendBookingSMS(freshBooking.rows[0]);
//     }

//     return res.status(200).json({
//       status: true,
//       message: "Booking status updated successfully",
//     });
//   } catch (error) {
//     console.error("Update Booking Status Error:", error);

//     return res.status(500).json({
//       status: false,
//       message: "Internal Server Error",
//     });
//   }
// };

// ---------------------------------------------------------
// UPDATE BOOKING STATUS WITH VIA POINTS (ARRIVED / POB)
// ---------------------------------------------------------
exports.updateBookingStatus = async (req, res) => {
  try {
    const bookingId = parseInt(req.params.id, 10);
    const {
      booking_status_id,
      driver_web_complete,
      via_index,
      via_timestamp,
      update_via_only,
    } = req.body;

    console.log(
      "🚀 INCOMING UPDATE BOOKING STATUS BODY:",
      JSON.stringify(req.body, null, 2),
    );

    if (Number.isNaN(bookingId)) {
      return res.status(400).json({
        status: false,
        message: "Invalid booking id",
      });
    }

    if (!booking_status_id) {
      return res.status(400).json({
        status: false,
        message: "booking_status_id is required",
      });
    }

    const booking = await findBookingById(bookingId);
    console.log("Booking Details: ", booking.rows[0]);
    if (booking.rowCount === 0) {
      return res.status(404).json({
        status: false,
        message: "Booking not found",
      });
    }

    const bookingData = booking.rows[0];
    const driverId = bookingData.driver_id;
    const customerId = bookingData.customer_id;
    const booking_source = bookingData.booking_source;
    console.log("Booking Source: ", booking_source);

    const hasViaPoints =
      typeof bookingData.viapoints === "string" &&
      bookingData.viapoints.trim() !== "" &&
      bookingData.viapoints.trim() !== "[]";

    const dbQuery = (text, params) => pool.query(text, params);

    // =========================================================
    // VIA-ONLY ARRIVED (6) YA POB (9) UPDATE
    // =========================================================
    if (
      update_via_only &&
      (booking_status_id == 6 || booking_status_id == 9)
    ) {
      if (!hasViaPoints) {
        return res.status(400).json({
          status: false,
          message: "Booking has no via points to update",
        });
      }

      const field = booking_status_id == 6 ? "arrived" : "passenger_on_board";
      const parsedIndex =
        via_index !== undefined && via_index !== null && via_index !== ""
          ? Number(via_index)
          : undefined;

      if (parsedIndex !== undefined && Number.isNaN(parsedIndex)) {
        return res.status(400).json({
          status: false,
          message: "Invalid via_index",
        });
      }

      const result = await updateViaPointTimestamp({
        bookingId,
        rawViapoints: bookingData.viapoints,
        viaIndex: parsedIndex,
        field,
        timestamp: via_timestamp,
        dbQuery,
      });

      if (!result.updated) {
        return res.status(400).json({
          status: false,
          message: `Could not update via ${field}: ${result.reason}`,
        });
      }

      // ✅ Booking status DB mein update karein (6 = arrived, 9 = pob)
await updateBookingStatus(bookingId, Number(booking_status_id));

// ✅ Driver state & sockets sync karein
if (driverId) {
  await syncDriverState(driverId);
}
try {
  await notifyBookingStatusToCustomer(bookingId, Number(booking_status_id));
  if (driverId) {
    await notifyDriverBookingStatus(driverId);
  }
} catch (wsErr) {
  console.error("❌ Socket Via Notify Error:", wsErr);
}

      const viaLabel = `via #${result.viaIndex + 1} (index ${result.viaIndex})`;
      const viaActivity =
        field === "arrived"
          ? `driver arrived at ${viaLabel} at ${result.timestamp}`
          : `driver pob at ${viaLabel} at ${result.timestamp}`;

      await logBookingAudit({
        req,
        bookingData,
        bookingId,
        driverId,
        activityMessage: viaActivity,
      });

      if (field === "arrived") {
        await sendViaArrivalSMS(
          {
            ...bookingData,
            viapoints: JSON.stringify(result.viapoints),
          },
          {
            viaIndex: result.viaIndex,
            viaPoint: result.viapoints[result.viaIndex],
          },
        );
      }

      return res.status(200).json({
        status: true,
        message: `Via ${field} updated successfully`,
        via_update: result,
      });
    }

    let viaArrivedResult = null;
    let viaPobResult = null;

    // 1. ARRIVED (Status 6) — 2 Hours Future Check
    if (booking_status_id == 6) {
      const pickupDate = bookingData.pickup_date;
      const pickupTime = bookingData.pickup_time;

      const now = new Date();

      const [bookingYear, bookingMonth, bookingDay] = pickupDate
        .split("-")
        .map(Number);
      const [hours, minutes, seconds = 0] = pickupTime.split(":").map(Number);

      const pickupDateTime = new Date(
        bookingYear,
        bookingMonth - 1,
        bookingDay,
        hours,
        minutes,
        seconds,
      );

      const diffHours =
        (pickupDateTime.getTime() - now.getTime()) / (1000 * 60 * 60);

      console.log("Current Time:", now);
      console.log("Pickup Time:", pickupDateTime);
      console.log("Hours Remaining:", diffHours);

      if (bookingData.future == true && diffHours > 2) {
        return res.status(400).json({
          status: false,
          message:
            "You cannot mark Arrived more than 2 hours before the pickup time.",
        });
      }

      await Driver.updateDriverLastBooking(driverId, bookingId);
      await updateBookingonRoute(bookingId, false, false, true, false);

      if (hasViaPoints) {
        const parsedIndex =
          via_index !== undefined && via_index !== null && via_index !== ""
            ? Number(via_index)
            : undefined;
        viaArrivedResult = await updateViaPointTimestamp({
          bookingId,
          rawViapoints: bookingData.viapoints,
          viaIndex: Number.isNaN(parsedIndex) ? undefined : parsedIndex,
          field: "arrived",
          timestamp: via_timestamp,
          dbQuery,
        });
      }
    }

    // 2. RIDE ACCEPTED (Status 15)
    if (booking_status_id == 15) {
      if (!bookingData.fob) {
        await Driver.updateDriverLastBooking(driverId, bookingId);
      }
      if (booking_source == "app") {
        await sendRideAcceptedNotification(customerId, bookingData);
      }
    }

    // 3. ON ROUTE (Status 3)
    if (booking_status_id == 3) {
      await updateBookingonRoute(bookingId, true, false, true, true);
      await Driver.updateDriverLastBooking(driverId, bookingId);
    }

    // 4. COMPLETED (Status 11)
    if (booking_status_id == 11) {
      await updateBookingonRoute(bookingId, false, true, true, true);

      const nextFob = await checkDriverFobBooking(driverId);
      console.log("FOB CHECK: ", nextFob);

      if (nextFob) {
        await Driver.updateDriverLastBooking(driverId, nextFob.id);
      }

      if (driver_web_complete == true || driver_web_complete == "true") {
        await sendCompleteBookingFromWebNotification(driverId, bookingId);
      }

      await DriverShiftHistory.addBookingToShift(driverId, bookingId);
    }

    // 5. NO SHOW (Status 7)
    if (booking_status_id == 7) {
      const message = "This Booking has been marked as No Show.";
      await sendNoShowBookingNotification(driverId, bookingId, message);
    }

    // 6. PASSENGER ON BOARD (Status 9)
    if (booking_status_id == 9) {
      await updateBookingonRoute(bookingId, false, false, true, true);

      if (hasViaPoints) {
        const parsedIndex =
          via_index !== undefined && via_index !== null && via_index !== ""
            ? Number(via_index)
            : undefined;
        viaPobResult = await updateViaPointTimestamp({
          bookingId,
          rawViapoints: bookingData.viapoints,
          viaIndex: Number.isNaN(parsedIndex) ? undefined : parsedIndex,
          field: "passenger_on_board",
          timestamp: via_timestamp,
          dbQuery,
        });
      }
    }

    // 7. PEHLE BOOKING STATUS DB MEIN UPDATE KAREIN
    await updateBookingStatus(bookingId, booking_status_id);

    // 8. SIN BIN CHECK FOR REJECT (5) & MISSED (4)
    if (booking_status_id == 5) {
      await SinbinService.checkAndApplySinbin(
        bookingData.company_id,
        driverId,
        "REJECT",
      );
    } else if (booking_status_id == 4) {
      await SinbinService.checkAndApplySinbin(
        bookingData.company_id,
        driverId,
        "MISSED",
      );
    }

    // 9. CENTRALIZED STATE SYNC
    if (driverId) {
      await syncDriverState(driverId);
    }

    // 9B. SOCKET NOTIFY — CUSTOMER & DASHBOARD
    try {
      await notifyBookingStatusToCustomer(bookingId, Number(booking_status_id));
      if (driverId) {
        await notifyDriverBookingStatus(driverId);
      }
    } catch (wsErr) {
      console.error("❌ Socket Status Notify Error:", wsErr);
    }

    // =========================================================
    // 📝 AUDIT LOG GENERATION BASED ON STATUS ID
    // =========================================================
    let activityMessage = "";

    if (booking_status_id == 15) {
      activityMessage = "driver accepted the booking";
    } else if (booking_status_id == 3) {
      activityMessage = "driver on route";
    } else if (booking_status_id == 6) {
      activityMessage = viaArrivedResult?.updated
        ? `driver arrived at booking (via #${viaArrivedResult.viaIndex + 1}, index ${viaArrivedResult.viaIndex})`
        : "driver arrived at booking";
    } else if (booking_status_id == 11) {
      activityMessage = "driver completed the booking";
    } else if (booking_status_id == 5) {
      activityMessage = "driver rejected the booking";
    } else if (booking_status_id == 4) {
      activityMessage = "driver missed the booking";
    } else if (booking_status_id == 7) {
      activityMessage = "booking marked as no show";
    } else if (booking_status_id == 9) {
      activityMessage = viaPobResult?.updated
        ? `driver pob the booking (via #${viaPobResult.viaIndex + 1}, index ${viaPobResult.viaIndex})`
        : "driver pob the booking";
    }

    await logBookingAudit({
      req,
      bookingData,
      bookingId,
      driverId,
      activityMessage,
    });

    // 10. SEND ARRIVED SMS
    if (booking_status_id == 6) {
      const freshBooking = (await findBookingById(bookingId)).rows[0];
      console.log("📩 Sending ARRIVED SMS...");

      if (hasViaPoints) {
        const viaIdx = viaArrivedResult?.viaIndex ?? 0;
        const viaObj = viaArrivedResult?.viapoints?.[viaIdx];
        await sendViaArrivalSMS(freshBooking, {
          viaIndex: viaIdx,
          viaPoint: viaObj,
        });
      } else {
        await sendBookingSMS(freshBooking);
      }
    }

    return res.status(200).json({
      status: true,
      message: "Booking status updated successfully",
    });
  } catch (error) {
    console.error("Update Booking Status Error:", error);

    return res.status(500).json({
      status: false,
      message: "Internal Server Error",
    });
  }
};

// ---------------------------------------------------------
// UPDATE BOOKING FARES
// ---------------------------------------------------------
exports.updateBookingFares = async (req, res) => {
  try {
    const bookingId = parseInt(req.params.id);
    const {
      fares,
      parking_charges,
      waiting_charges,
      extra_drop_charges,
      total_charges,
    } = req.body;

    if (!fares) {
      return res.status(400).json({
        status: false,
        message: "fares is required",
      });
    }

    const booking = await findBookingById(bookingId);

    if (booking.rowCount === 0) {
      return res.status(404).json({
        status: false,
        message: "Booking not found",
      });
    }

    await updateBookingFares(
      bookingId,
      fares,
      parking_charges,
      waiting_charges,
      extra_drop_charges,
      total_charges,
    );

    return res.status(200).json({
      status: true,
      message: "Booking Fares updated successfully",
      fares: fares,
    });
  } catch (error) {
    console.error("Update Booking Fares Error:", error);
    return res.status(500).json({
      status: false,
      message: "Internal Server Error",
    });
  }
};

// ---------------------------------------------------------
// GET BOOKING BY DRIVER ID
// ---------------------------------------------------------
exports.getBookingByDriverId = async (req, res) => {
  const driver_id = parseInt(req.params.id);
  const lastdays = req.query.lastdays ? parseInt(req.query.lastdays) : null;
  // Validate that driverId is actually a valid integer
  if (isNaN(driver_id) || driver_id <= 0) {
    return res.status(400).json({
      success: false,
      message: "Invalid driver ID provided.",
    });
  }
  const bookings = await getBookingByDriverId(driver_id, lastdays);

  if (!bookings || bookings.length === 0) {
    return res.status(404).json({
      success: false,
      message: "Booking Not Found",
    });
  }

  const data = bookings.map((b) => parseJSONFields(b));

  res.status(200).json({
    success: true,
    count: bookings.length,
    bookings: data,
  });
};

// ---------------------------------------------------------
// GET BOOKING BY DRIVER COMMISSION
// ---------------------------------------------------------
// exports.getBookingByDriverCommission = async (req, res) => {
//   const { driver_id, payment_type_id, from_date, to_date } = req.query;

//   if (!driver_id || !payment_type_id || !from_date || !to_date) {
//     return res.status(400).json({
//       success: false,
//       message: "driver_id, payment_type_id, from_date and to_date are required",
//     });
//   }

//   let paymentTypeArray;

//   try {
//     // handle both single and multiple values
//     paymentTypeArray = Array.isArray(payment_type_id)
//       ? payment_type_id.map(Number)
//       : JSON.parse(payment_type_id).map(Number);
//   } catch (err) {
//     return res.status(400).json({
//       success: false,
//       message: "payment_type_id must be valid array like [1,3]",
//     });
//   }

//   const bookings = await getBookingByDriverCommission(
//     Number(driver_id),
//     paymentTypeArray,
//     from_date,
//     to_date,
//   );

//   if (!bookings.length) {
//     return res.status(404).json({
//       success: false,
//       message: "No bookings found in given date range",
//     });
//   }

//   const data = bookings.map(parseJSONFields);

//   res.status(200).json({
//     success: true,
//     count: data.length,
//     bookings: data,
//   });
// };

// ---------------------------------------------------------
// GET BOOKING BY DRIVER COMMISSION (WITH DYNAMIC SEARCH FILTERS)
// ---------------------------------------------------------
exports.getBookingByDriverCommission = async (req, res) => {
  const {
    driver_id,
    payment_type_id,
    from_date,
    to_date,
    ref_number,
    datetime,
    pickup,
    dropoff,
    vehicle,
    account,
    journey_type,
    payment_type,
    fare,
    parking_charges,
    waiting_charges,
    extra_drop_charges,
    congestion_charges,
    commission_status,
    commission,
    total_charges,
  } = req.query;

  if (!driver_id || !payment_type_id || !from_date || !to_date) {
    return res.status(400).json({
      success: false,
      message: "driver_id, payment_type_id, from_date and to_date are required",
    });
  }

  let paymentTypeArray;

  try {
    // handle both single and multiple values
    paymentTypeArray = Array.isArray(payment_type_id)
      ? payment_type_id.map(Number)
      : JSON.parse(payment_type_id).map(Number);
  } catch (err) {
    return res.status(400).json({
      success: false,
      message: "payment_type_id must be valid array like [1,3]",
    });
  }

  const bookings = await getBookingByDriverCommission(
    Number(driver_id),
    paymentTypeArray,
    from_date,
    to_date,
    {
      ref_number,
      datetime,
      pickup,
      dropoff,
      vehicle,
      account,
      journey_type,
      payment_type,
      fare,
      parking_charges,
      waiting_charges,
      extra_drop_charges,
      congestion_charges,
      commission_status,
      commission,
      total_charges,
    },
  );

  if (!bookings.length) {
    return res.status(404).json({
      success: false,
      message: "No bookings found in given date range",
    });
  }

  const data = bookings.map(parseJSONFields);

  res.status(200).json({
    success: true,
    count: data.length,
    bookings: data,
  });
};

// ---------------------------------------------------------
// CLONE ONE WAY BOOKING
// ---------------------------------------------------------
exports.cloneOneWayBooking = async (req, res) => {
  try {
    const {
      booking_id,
      vehicle_type_id,
      pickup_date,
      pickup_time,
      driver_id,
      company_id,
    } = req.body;

    console.log(
      "🚀 INCOMING ADD CLI BOOKING BODY:",
      JSON.stringify(req.body, null, 2),
    );

    if (!booking_id || !vehicle_type_id || !pickup_date || !pickup_time) {
      return res.status(400).json({
        success: false,
        message:
          "booking_id, vehicle_type_id, pickup_date and pickup_time are required",
      });
    }

    // ---------------------------------------------------------
    // 🚗 VEHICLE TYPE MATCHING VALIDATION (IF DRIVER IS PROVIDED)
    // ---------------------------------------------------------
    if (driver_id) {
      const driver = await Driver.getById(driver_id);

      if (!driver) {
        return res.status(404).json({
          success: false,
          message: "Driver not found",
        });
      }

      if (driver.session_status === "logged_out") {
        return res.status(400).json({
          success: false,
          message: "Driver is Logged Out",
        });
      }

      const driverVehicleTypeId =
        driver.vehicle?.vehicle_type?.id || driver.vehicle?.vehicle_type_id;

      if (!driverVehicleTypeId) {
        return res.status(400).json({
          success: false,
          message: "Driver has no vehicle or vehicle type assigned",
        });
      }

      // Payload ka new vehicle_type_id compare karein
      if (String(vehicle_type_id) !== String(driverVehicleTypeId)) {
        return res.status(400).json({
          success: false,
          message: "Driver Vehicle Does Not Match Required Booking Vehicle",
        });
      }
    }

    const result = await bookingService.cloneOneWayBookingService({
      booking_id,
      vehicle_type_id,
      pickup_date,
      pickup_time,
      driver_id,
      company_id,
    });

    return res.status(200).json({
      success: true,
      booking: result,
    });
  } catch (err) {
    console.error("cloneOneWayBooking error:", err);
    return res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

// ---------------------------------------------------------
// CHECK BOOKING STATUS
// ---------------------------------------------------------
exports.checkBookingStatus = async (req, res) => {
  try {
    const { booking_id } = req.params;

    if (!booking_id) {
      return res.status(400).json({
        status: false,
        message: "Booking ID is required",
      });
    }

    const booking = await getBookingStatusById(booking_id);

    if (!booking) {
      return res.status(404).json({
        status: false,
        message: "Booking not found",
      });
    }

    const isTrue =
      booking.booking_status_id === 1 || booking.booking_status_id === "1";

    return res.json({
      status: true,
      booking_id: booking_id,
      booking_status_id: booking.booking_status_id,
      booking_status: isTrue,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      status: false,
      message: "Internal Server Error",
    });
  }
};

// ---------------------------------------------------------
// GET BOOKING BY DRIVER ID AND STATUS
// ---------------------------------------------------------
exports.getBookingByDriverIdAndStatus = async (req, res) => {
  const { driver_id, booking_status_id } = req.body;

  if (!driver_id) {
    return res.status(400).json({
      status: false,
      message: "Driver ID Required",
    });
  }

  if (!booking_status_id) {
    return res.status(400).json({
      status: false,
      message: "Booking Status ID Required",
    });
  }
  const bookings = await getBookingByDriverIdAndStatus(
    driver_id,
    booking_status_id,
  );

  if (!bookings || bookings.length === 0) {
    return res.status(404).json({
      success: false,
      message: "No bookings found for this driver",
    });
  }

  const data = bookings.map((b) => parseJSONFields(b));

  res.status(200).json({
    success: true,
    count: bookings.length,
    bookings: data,
  });
};

// ---------------------------------------------------------
// CHECK DRIVER ACTIVE BOOKING TODAY
// ---------------------------------------------------------
exports.checkDriverActiveBookingToday = async (req, res) => {
  try {
    const { driver_id } = req.query;

    if (!driver_id) {
      return res.status(400).json({
        status: false,
        message: "driver_id is required",
      });
    }

    const { has_active, booking_id } = await hasActiveBookingToday(driver_id);

    return res.json({
      status: true,
      driver_id,
      booking_id: booking_id,
      has_active_booking: has_active,
    });
  } catch (error) {
    console.error("Error checking driver booking:", error);
    return res.status(500).json({
      status: false,
      message: "Internal server error",
    });
  }
};

// ---------------------------------------------------------
// GET CURRENT BOOKING
// ---------------------------------------------------------
exports.getCurrentJob = async (req, res) => {
  try {
    const { driver_id } = req.query;

    if (!driver_id) {
      return res.status(400).json({
        status: false,
        message: "driver_id is required",
      });
    }

    const job = await getDriverCurrentJob(driver_id);

    return res.json({
      status: true,
      has_current_job: !!job,
      booking: job,
    });
  } catch (error) {
    console.error("Error fetching current job:", error);
    return res.status(500).json({
      status: false,
      message: "Internal server error",
    });
  }
};

// ---------------------------------------------------------
// UPDATE BOOKING FARES CHARGES
// ---------------------------------------------------------
exports.updateBookingFareCharges = async (req, res) => {
  try {
    const bookingId = parseInt(req.params.id);
    const {
      fares,
      parking_charges,
      waiting_charges,
      extra_drop_charges,
      meet_and_greet,
      congestion_charges,
      total_charges,
    } = req.body;
    console.log(
      "🚀 INCOMING UPDATE BOOKING CHARGES BODY:",
      JSON.stringify(req.body, null, 2),
    );
    if (
      !fares ||
      !parking_charges ||
      !waiting_charges ||
      !extra_drop_charges ||
      !congestion_charges ||
      !total_charges
    ) {
      return res.status(400).json({
        status: false,
        message: "All Fares Are Required",
      });
    }

    const booking = await findBookingById(bookingId);

    if (booking.rowCount === 0) {
      return res.status(404).json({
        status: false,
        message: "Booking not found",
      });
    }

    await updateBookingFareCharges(
      bookingId,
      fares,
      parking_charges,
      waiting_charges,
      extra_drop_charges,
      meet_and_greet,
      congestion_charges,
      total_charges,
    );

    return res.status(200).json({
      status: true,
      message: "Booking Fares updated successfully",
      fares: fares,
    });
  } catch (error) {
    console.error("Update Booking Fares Error:", error);
    return res.status(500).json({
      status: false,
      message: "Internal Server Error",
    });
  }
};

// ---------------------------------------------------------
// GET DRIVER EARNING
// ---------------------------------------------------------
exports.getDriverEarning = async (req, res) => {
  try {
    const driver_id = req.params.id;
    console.log(driver_id);
    if (!driver_id) {
      return res.status(400).json({
        status: false,
        message: "Driver ID is required",
      });
    }

    const result = await getDriverTotalEarning(driver_id);

    return res.status(200).json({
      status: true,
      message: "Driver total earning fetched successfully",
      driverEarning: {
        driver_id,
        total_earning: result.total_earning,
        total_bookings: result.total_bookings,
      },
    });
  } catch (error) {
    console.error("Driver Earning Error:", error);
    return res.status(500).json({
      status: false,
      message: "Internal Server Error",
    });
  }
};

// ---------------------------------------------------------
// ASSIGN DRIVER TO BOOKING (DISPATCH) WITH DRIVER VEHICLE CHECK
// ---------------------------------------------------------
// exports.assignDriverToBooking = async (req, res) => {
//   try {
//     const { booking_id, driver_id, company_id } = req.body;

//     console.log("🚀 ASSIGN DRIVER BODY:", req.body);

//     if (!booking_id || !driver_id) {
//       return res.status(400).json({
//         status: false,
//         message: "booking_id and driver_id are required",
//       });
//     }

//     // Check booking exists
//     const booking = await findBookingById(booking_id);

//     if (booking.rowCount === 0) {
//       return res.status(404).json({
//         status: false,
//         message: "Booking not found",
//       });
//     }

//     const bookingData = booking.rows[0];

//     if (
//       bookingData.booking_status_id === "11" ||
//       bookingData.booking_status_id === 11
//     ) {
//       return res.status(400).json({
//         status: false,
//         message: "Booking Already Completed",
//       });
//     }

//     // Get Driver details
//     const driver = await Driver.getById(driver_id);

//     if (!driver) {
//       return res.status(404).json({
//         status: false,
//         message: "Driver not found",
//       });
//     }

//     if (driver.session_status === "logged_out") {
//       return res.status(400).json({
//         status: false,
//         message: "Driver is Logged Out",
//       });
//     }

//     if (
//       driver.booking_status === "Unavailable" ||
//       driver.driver_status === "Unavailable"
//     ) {
//       return res.status(400).json({
//         status: false,
//         message: "Driver is already busy",
//       });
//     }

//     // ---------------------------------------------------------
//     // 🚗 VEHICLE TYPE MATCHING VALIDATION
//     // ---------------------------------------------------------
//     const driverVehicleTypeId =
//       driver.vehicle?.vehicle_type?.id || driver.vehicle?.vehicle_type_id;

//     if (!driverVehicleTypeId) {
//       return res.status(400).json({
//         status: false,
//         message: "Driver has no vehicle or vehicle type assigned",
//       });
//     }

//     // Compare Booking Vehicle Type ID with Driver Vehicle Type ID
//     if (String(bookingData.vehicle_type_id) !== String(driverVehicleTypeId)) {
//       return res.status(400).json({
//         status: false,
//         message: "Driver Vehicle Does Not Match Booking Vehicle Requirement",
//       });
//     }

//     console.log("BOOKING DATA BEFORE ASSIGN DRIVER:", bookingData);

//     // Call service
//     const updatedBooking = await bookingService.assignDriverService(
//       booking_id,
//       driver_id,
//       company_id,
//     );

//     return res.status(200).json({
//       status: true,
//       message: "Driver Assigned Successfully",
//       booking: updatedBooking,
//     });
//   } catch (error) {
//     console.error("Assign Driver Error:", error);

//     return res.status(500).json({
//       status: false,
//       message: "Internal Server Error",
//     });
//   }
// };

exports.assignDriverToBooking = async (req, res) => {
  try {
    const { booking_id, driver_id, company_id, force_dispatch } = req.body;
    // 💡 Note: `force_dispatch` frontend se YES click hone par TRUE aye ga.

    console.log("🚀 ASSIGN DRIVER BODY:", req.body);

    if (!booking_id || !driver_id) {
      return res.status(400).json({
        status: false,
        message: "booking_id and driver_id are required",
      });
    }

    // Check booking exists
    const booking = await findBookingById(booking_id);

    if (booking.rowCount === 0) {
      return res.status(404).json({
        status: false,
        message: "Booking not found",
      });
    }

    const bookingData = booking.rows[0];

    if (
      bookingData.booking_status_id === "11" ||
      bookingData.booking_status_id === 11
    ) {
      return res.status(400).json({
        status: false,
        message: "Booking Already Completed",
      });
    }

    // Get Driver details
    const driver = await Driver.getById(driver_id);

    if (!driver) {
      return res.status(404).json({
        status: false,
        message: "Driver not found",
      });
    }

    if (driver.session_status === "logged_out") {
      return res.status(400).json({
        status: false,
        message: "Driver is Logged Out",
      });
    }

    // ---------------------------------------------------------
    // 🎯 SIN BIN CHECK
    // ---------------------------------------------------------
    // Aapke model ke mutabiq jab driver SinBin hota hai uski booking_status / driver_status "SinBin" ho jati hai
    const isSinBin =
      driver.booking_status === "SinBin" ||
      driver.driver_status === "SinBin" ||
      parseInt(driver.sin_bin_timer || "0") > 0;

    // Direct status check (Jab driver already kisi trip par busy ho)
    if (
      (driver.booking_status === "Unavailable" ||
        driver.driver_status === "Unavailable") &&
      !isSinBin
    ) {
      return res.status(400).json({
        status: false,
        message: "Driver is already busy",
      });
    }

    // ---------------------------------------------------------
    // 🚗 VEHICLE TYPE MATCHING VALIDATION
    // ---------------------------------------------------------
    const driverVehicleTypeId =
      driver.vehicle?.vehicle_type?.id || driver.vehicle?.vehicle_type_id;

    if (!driverVehicleTypeId) {
      return res.status(400).json({
        status: false,
        message: "Driver has no vehicle or vehicle type assigned",
      });
    }

    if (String(bookingData.vehicle_type_id) !== String(driverVehicleTypeId)) {
      return res.status(400).json({
        status: false,
        message: "Driver Vehicle Does Not Match Booking Vehicle Requirement",
      });
    }

    // force_dispatch ko boolean check me convert karein (string 'true' ho ya boolean true)
    const isForceDispatch =
      req.body.force_dispatch === true ||
      req.body.force_dispatch === "true" ||
      req.body.force_dispatch === 1 ||
      req.body.force_dispatch === "1";

    // ---------------------------------------------------------
    // 🚀 SERVICE CALL (PASSING IS_SIN_BIN & FORCE_DISPATCH)
    // ---------------------------------------------------------
    const updatedBooking = await bookingService.assignDriverService(
      booking_id,
      driver_id,
      company_id,
      isSinBin,
      isForceDispatch, // Pass true/false from req.body
    );

    return res.status(200).json({
      status: true,
      sin_bin: isSinBin,
      message:
        isSinBin && !isForceDispatch
          ? "Driver is currently in Sin Bin"
          : "Driver Assigned Successfully",
      booking: updatedBooking,
    });
  } catch (error) {
    console.error("Assign Driver Error:", error);

    return res.status(500).json({
      status: false,
      message: "Internal Server Error",
    });
  }
};

// ---------------------------------------------------------
// GET BOOKING BY CUSTOMER ID
// ---------------------------------------------------------
exports.getBookingByCustomerId = async (req, res) => {
  const customer_id = parseInt(req.params.id);
  // const lastdays = req.query.lastdays ? parseInt(req.query.lastdays) : null;

  const bookings = await getBookingByCustomerId(customer_id);

  if (!bookings || bookings.length === 0) {
    return res.status(404).json({
      success: false,
      message: "Booking Not Found",
    });
  }

  const data = bookings.map((b) => parseJSONFields(b));

  res.status(200).json({
    success: true,
    count: bookings.length,
    bookings: data,
  });
};

// ---------------------------------------------------------
// GET SCHEDULE BOOKING BY CUSTOMER ID
// ---------------------------------------------------------
exports.getScheduleBookingByCustomerId = async (req, res) => {
  const customer_id = parseInt(req.params.id);

  const bookings = await getScheduleBookingByCustomerId(customer_id);

  if (!bookings || bookings.length === 0) {
    return res.status(404).json({
      success: false,
      message: "Booking Not Found",
    });
  }

  const data = bookings.map((b) => parseJSONFields(b));

  res.status(200).json({
    success: true,
    count: bookings.length,
    bookings: data,
  });
};

// ---------------------------------------------------------
// GET BOOKING BY CUSTOMER MOBILE
// ---------------------------------------------------------
exports.getBookingByCustomerMobile = async (req, res) => {
  const { mobile, name, company_id } = req.query;

  const bookings = await getBookingByCustomerMobile(mobile, name, company_id);

  if (!bookings || bookings.length === 0) {
    return res.status(404).json({
      success: false,
      message: "Booking Not Found",
    });
  }

  const data = bookings.map((b) => parseJSONFields(b));

  res.status(200).json({
    success: true,
    count: bookings.length,
    bookings: data,
  });
};

// ---------------------------------------------------------
// ASSIGN FOLLOW ON BOOKING TO DRIVER
// ---------------------------------------------------------
exports.assignFOBBookingToDriver = async (req, res) => {
  try {
    const { booking_id, driver_id, company_id } = req.body;

    console.log("🚀 ASSIGN FOB BOOKING TO DRIVER BODY:", req.body);

    if (!booking_id || !driver_id) {
      return res.status(400).json({
        status: false,
        message: "booking_id and driver_id are required",
      });
    }

    // Check booking exists
    const booking = await findBookingById(booking_id);

    if (booking.rowCount === 0) {
      return res.status(404).json({
        status: false,
        message: "Booking not found",
      });
    }

    const bookingData = booking.rows[0];

    if (
      bookingData.booking_status_id === "11" ||
      bookingData.booking_status_id === 11
    ) {
      return res.status(400).json({
        status: false,
        message: "Booking Already Completed",
      });
    }

    const driver = await Driver.getById(driver_id);

    if (!driver) {
      return res.status(404).json({
        status: false,
        message: "Driver not found",
      });
    }

    if (driver.session_status === "logged_out") {
      return res.status(400).json({
        status: false,
        message: "Driver is Logged Out",
      });
    }

    if (
      driver.session_status === "logged_in" &&
      (driver.booking_status === "Available" ||
        driver.driver_status === "Available")
    ) {
      return res.status(400).json({
        status: false,
        message: "FOB can only be assigned to a busy driver",
      });
    }

    // ---------------------------------------------------------
    // 🚗 VEHICLE TYPE MATCHING VALIDATION
    // ---------------------------------------------------------
    const driverVehicleTypeId =
      driver.vehicle?.vehicle_type?.id || driver.vehicle?.vehicle_type_id;

    if (!driverVehicleTypeId) {
      return res.status(400).json({
        status: false,
        message: "Driver has no vehicle or vehicle type assigned",
      });
    }

    if (String(bookingData.vehicle_type_id) !== String(driverVehicleTypeId)) {
      return res.status(400).json({
        status: false,
        message: "Driver Vehicle Does Not Match Booking Vehicle Requirement",
      });
    }

    // Assign FOB Booking to Driver
    const updatedBooking = await bookingService.assignFOBDriverService(
      booking_id,
      driver_id,
      company_id,
    );

    return res.status(200).json({
      status: true,
      message: "Driver Assigned Successfully",
      booking: updatedBooking,
    });
  } catch (error) {
    console.error("Assign Driver Error:", error);

    return res.status(500).json({
      status: false,
      message: "Internal Server Error",
    });
  }
};

// ---------------------------------------------------------
// GET BOOKING BY DRIVER ID AND FOB BOOKING
// ---------------------------------------------------------
exports.getBookingByDriverIdAndFob = async (req, res) => {
  const driverId = parseInt(req.params.id);

  if (!driverId) {
    return res.status(400).json({
      status: false,
      message: "Driver ID Required",
    });
  }

  const booking = await checkDriverFobBooking(driverId);

  // ❌ No active FOB booking
  if (!booking) {
    return res.status(200).json({
      success: true,
      fob: false,
      booking_id: null,
    });
  }

  // ✅ Active FOB booking found
  const data = parseJSONFields(booking);

  return res.status(200).json({
    success: true,
    fob: true,
    booking_id: booking.id,
    // booking: data,
  });
};

// ---------------------------------------------------------
// GET FOB BOOKING HISTORY BY DRIVER ID
// ---------------------------------------------------------
exports.getFOBBookingHIstoryByDriverId = async (req, res) => {
  const driver_id = req.params.id;

  if (!driver_id) {
    return res.status(400).json({
      status: false,
      message: "Driver ID Required",
    });
  }

  const bookings = await getFOBBookingHIstoryByDriverId(driver_id);

  if (!bookings || bookings.length === 0) {
    return res.status(404).json({
      success: false,
      message: "No FOB bookings found for this driver",
    });
  }

  const data = bookings.map((b) => parseJSONFields(b));

  res.status(200).json({
    success: true,
    count: bookings.length,
    bookings: data,
  });
};

// ---------------------------------------------------------
// COMPLETE BOOKING BY CONTROLLER
// ---------------------------------------------------------
exports.completeBoookingByController = async (req, res) => {
  try {
    const bookingId = parseInt(req.params.id);
    const { driver_id } = req.body;
    console.log(
      "🚀 INCOMING CONTROLLER BOOKING COMPLETE BODY:",
      JSON.stringify(req.body, null, 2),
    );
    if (!driver_id) {
      return res.status(400).json({
        status: false,
        message: "Driver_ID is Required",
      });
    }

    const booking = await findBookingById(bookingId);

    if (booking.rowCount === 0) {
      return res.status(404).json({
        status: false,
        message: "Booking not found",
      });
    }

    await completeBoookingByController(bookingId, driver_id);

    return res.status(200).json({
      status: true,
      message: "Booking Completed successfully",
    });
  } catch (error) {
    console.error("Error While Booking Completed:", error);
    return res.status(500).json({
      status: false,
      message: "Internal Server Error",
    });
  }
};

// ---------------------------------------------------------
// UPDATE DASHBOARD BOOKING FARES
// ---------------------------------------------------------
exports.updateDashboardBookingFares = async (req, res) => {
  try {
    const bookingId = parseInt(req.params.id);
    const { total_charges } = req.body;
    console.log(
      "🚀 INCOMING UPDATE BOOKING CHARGES BODY:",
      JSON.stringify(req.body, null, 2),
    );
    if (!total_charges) {
      return res.status(400).json({
        status: false,
        message: "Fare Required",
      });
    }

    const booking = await findBookingById(bookingId);

    if (booking.rowCount === 0) {
      return res.status(404).json({
        status: false,
        message: "Booking not found",
      });
    }

    await updateDashboardBookingFares(bookingId, total_charges);

    return res.status(200).json({
      status: true,
      message: "Booking Fares updated successfully",
    });
  } catch (error) {
    console.error("Update Booking Fares Error:", error);
    return res.status(500).json({
      status: false,
      message: "Internal Server Error",
    });
  }
};

// ---------------------------------------------------------
// RECOVER DASHBOARD BOOKING WITHOUT SIN BIN
// ---------------------------------------------------------
// exports.recoverDashboardBooking = async (req, res) => {
//   try {
//     const bookingId = parseInt(req.params.id);

//     const bookingResult = await findBookingById(bookingId);

//     if (bookingResult.rowCount === 0) {
//       return res.status(404).json({
//         status: false,
//         message: "Booking not found",
//       });
//     }
//     // ✅ Actual booking object
//     const booking = bookingResult.rows[0];

//     console.log("BOOKING:", booking);
//     console.log(booking.id);
//     await sendRecoverBookingNotification(booking.driver_id, booking);
//     await recoverDashboardBooking(bookingId);
//     await Driver.updateDriverStatus(
//       booking.driver_id,
//       "Available",
//       "Available",
//     );
//     await notifyDriverBookingStatus(booking.driver_id);
//     await notifyDriverBookingStatusWeb(booking.driver_id);

//     const driver = await Driver.getById(booking.driver_id);

//     notifyBusyDriverUpdate(driver);
//     return res.status(200).json({
//       status: true,
//       message: "Recover Booking Successfully",
//     });
//   } catch (error) {
//     console.error("Recover Booking Error:", error);
//     return res.status(500).json({
//       status: false,
//       message: "Internal Server Error",
//     });
//   }
// };

// ---------------------------------------------------------
// RECOVER DASHBOARD BOOKING WITH SIN BIN UPDATE
// ---------------------------------------------------------
exports.recoverDashboardBooking = async (req, res) => {
  try {
    const bookingId = parseInt(req.params.id);

    const bookingResult = await findBookingById(bookingId);

    if (bookingResult.rowCount === 0) {
      return res.status(404).json({
        status: false,
        message: "Booking not found",
      });
    }

    const booking = bookingResult.rows[0];
    const driverId = booking.driver_id;

    // 1️⃣ Send FCM Notification & Reset Booking in DB
    if (driverId) {
      await sendRecoverBookingNotification(driverId, booking);
    }
    await recoverDashboardBooking(bookingId);

    if (driverId) {
      // 2️⃣ Apply SinBin logic
      await SinbinService.checkAndApplySinbin(
        booking.company_id,
        driverId,
        "RECOVER",
      );

      // 3️⃣ Sync Driver State (Busy -> Available List with SinBin status & WebSockets)
      await syncDriverState(driverId);

      // 4️⃣ Create Audit Log for Bookking Recovery
      try {
        await AuditModel.createAuditLog({
          type: "booking",
          operation: "activity",
          previous: [],
          next: ["booking recovered"],
          employee_id: booking.employee_id || null, // Request user ya existing employee id
          booking_id: bookingId,
          driver_id: booking.driver_id || null,
          company_id: booking.company_id || 1,
        });
      } catch (auditErr) {
        console.error("❌ Audit Log Error on Status Update:", auditErr);
      }
    }

    return res.status(200).json({
      status: true,
      message: "Booking recovered successfully",
    });
  } catch (error) {
    console.error("Recover Booking Error:", error);
    return res.status(500).json({
      status: false,
      message: "Internal Server Error",
    });
  }
};

// ---------------------------------------------------------
// GET COMPLETED BOOKING LOGS BY DRIVER ID
// ---------------------------------------------------------
exports.getCompletedBookingLogsByDriverId = async (req, res) => {
  try {
    const {
      driver_id,
      from_date,
      to_date,
      from_time,
      to_time,

      // SEARCH FILTERS
      ref,
      vehicle,
      pickup,
      dropoff,
      fares,
      datetime,

      // PAGINATION FILTERS
      page = 1,
      limit = 20,
    } = req.query;

    const result = await getCompletedBookingLogsByDriverId(driver_id, {
      from_date,
      to_date,
      from_time,
      to_time,

      ref,
      vehicle,
      pickup,
      dropoff,
      fares,
      datetime,

      page,
      limit,
    });

    const parsedData = result.data.map((b) => parseJSONFields(b));

    return res.status(200).json({
      success: true,
      page: result.page,
      limit: result.limit,
      total: result.total,
      total_pages: result.total_pages,
      count: result.count,
      bookings: parsedData,
    });
  } catch (error) {
    console.log(error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// ---------------------------------------------------------
// GET DRIVER EARNNG AND INFO
// ---------------------------------------------------------
exports.getDriverEarningsStatistics = async (req, res) => {
  try {
    const { view, date, from_date, to_date, driver_id } = req.query;

    const result = await getDriverEarningsStatistics({
      view,
      date,
      from_date,
      to_date,
      driver_id,
    });

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// ---------------------------------------------------------
// ASSIGN FUTURE BOOKING TO DRIVER
// ---------------------------------------------------------
exports.assignFutureBookingToDriver = async (req, res) => {
  try {
    const { booking_id, driver_id, company_id } = req.body;

    console.log("🚀 ASSIGN FUTURE BOOKING TO DRIVER BODY:", req.body);

    if (!booking_id || !driver_id) {
      return res.status(400).json({
        status: false,
        message: "booking_id and driver_id are required",
      });
    }

    // Check booking exists
    const booking = await findBookingById(booking_id);

    if (booking.rowCount === 0) {
      return res.status(404).json({
        status: false,
        message: "Booking not found",
      });
    }

    const bookingData = booking.rows[0];

    if (
      bookingData.booking_status_id === "11" ||
      bookingData.booking_status_id === 11
    ) {
      return res.status(400).json({
        status: false,
        message: "Booking Already Completed",
      });
    }

    const driver = await Driver.getById(driver_id);

    if (!driver) {
      return res.status(404).json({
        status: false,
        message: "Driver not found",
      });
    }

    if (driver.session_status === "logged_out") {
      return res.status(400).json({
        status: false,
        message: "Driver is Logged Out",
      });
    }

    // ---------------------------------------------------------
    // 🚗 VEHICLE TYPE MATCHING VALIDATION
    // ---------------------------------------------------------
    const driverVehicleTypeId =
      driver.vehicle?.vehicle_type?.id || driver.vehicle?.vehicle_type_id;

    if (!driverVehicleTypeId) {
      return res.status(400).json({
        status: false,
        message: "Driver has no vehicle or vehicle type assigned",
      });
    }

    if (String(bookingData.vehicle_type_id) !== String(driverVehicleTypeId)) {
      return res.status(400).json({
        status: false,
        message: "Driver Vehicle Does Not Match Booking Vehicle Requirement",
      });
    }

    // Assign Future Booking to Driver
    const updatedBooking =
      await bookingService.assignFutureBookingDriverService(
        booking_id,
        driver_id,
        company_id,
      );

    return res.status(200).json({
      status: true,
      message: "Future Booking Assign To Driver Successfully",
      booking: updatedBooking,
    });
  } catch (error) {
    console.error("Assign Driver Error:", error);

    return res.status(500).json({
      status: false,
      message: "Internal Server Error",
    });
  }
};

// ---------------------------------------------------------
// GET ALL BOOKING STATISTICS
// ---------------------------------------------------------
exports.getBookingStatistics = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 100,

      from_date,
      to_date,

      from_time,
      to_time,

      booking_status_id,
      payment_type_id,

      customer,
      mobile,
      telephone,

      account_id,
      department,

      order_number,
      booked_by,

      employee_id,
      subsidiary_id,

      reference_number,
      pickup,
      dropoff,
      driver_id,

      invoice_number,
      datetime, // NEW
      account_name, // NEW (ACC)
      payment_type_name, // NEW (P/T)
      driver_name, // NEW (DRV)
      subsidiary_name, // NEW (SUBS)
      status_name, // NEW (STATUS)
      journey_type,
      vehicle_type,
      fare,
      acc_fare,

      // NEW CHARGES & TOTAL FILTERS
      pc, // Parking Charges
      wc, // Waiting Charges
      edc, // Extra Driver/Distance Charges
      mg, // Meet & Greet
      cc, // Congestion Charges
      total_val, // Total Amount

      sort_by = "datetime",
      sort_order = "ASC",
    } = req.query;

    const result = await getBookingStatisticsData({
      page: Number(page),
      limit: Number(limit),

      filters: {
        from_date,
        to_date,
        from_time,
        to_time,

        booking_status_id,
        payment_type_id,

        customer,
        mobile,
        telephone,

        account_id,
        department,

        order_number,
        booked_by,

        employee_id,
        subsidiary_id,

        reference_number,
        pickup,
        dropoff,
        driver_id,

        invoice_number,
        datetime,
        account_name,
        payment_type_name,
        driver_name,
        subsidiary_name,
        status_name,
        journey_type,
        vehicle_type,
        fare,
        acc_fare,

        // NEW FILTERS
        pc,
        wc,
        edc,
        mg,
        cc,
        total_val,

        sort_by,
        sort_order,
      },
    });

    const data = result.rows.map(parseJSONFields);

    res.json({
      success: true,
      page: Number(page),
      limit: Number(limit),
      total: result.total,
      total_pages: Math.ceil(result.total / limit),
      count: data.length,

      totals: result.totals,

      data,
    });
  } catch (error) {
    console.log(error);
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// ---------------------------------------------------------
// GET BOOKING STATISTICS GRAPH DATA
// ---------------------------------------------------------
exports.getBookingStatisticsGraph = async (req, res) => {
  try {
    const {
      from_date,
      to_date,
      booking_status_id,
      payment_type_id,
      subsidiary_id,
    } = req.query;

    const result = await getBookingStatisticsGraphData({
      from_date,
      to_date,
      booking_status_id,
      payment_type_id,
      subsidiary_id,
    });

    res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.log(error);

    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// ---------------------------------------------------------
// GET INCOME REPORT DATA
// ---------------------------------------------------------
exports.getIncomeReport = async (req, res) => {
  try {
    const {
      from_date,
      to_date,
      driver_id,
      account_id,
      subsidiary_id,
      payment_type_id,

      // Column Specific Searches
      search_ref,
      search_datetime,
      search_pickup,
      search_dropoff,
      search_vehicle,
      search_driver,
      search_account,
      search_fares,
      search_parking,
      search_waiting,
      search_extra_drop,
      search_total,

      // Pagination
      page = 1,
      limit = 20,
    } = req.query;

    const result = await getIncomeReportData({
      from_date,
      to_date,
      driver_id,
      account_id,
      subsidiary_id,
      payment_type_id,

      search_ref,
      search_datetime,
      search_pickup,
      search_dropoff,
      search_vehicle,
      search_driver,
      search_account,
      search_fares,
      search_parking,
      search_waiting,
      search_extra_drop,
      search_total,

      page,
      limit,
    });

    res.json({
      success: true,
      page: result.page,
      limit: result.limit,
      total_pages: result.total_pages,
      count: result.count,
      total_bookings: result.total_bookings,
      total_earnings: result.total_earnings,
      bookings: result.rows,
    });
  } catch (error) {
    console.log(error);

    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// ---------------------------------------------------------
// GET DRIVER TODAY EARNING
// ---------------------------------------------------------
exports.getDriverTodayEarning = async (req, res) => {
  try {
    const driver_id = req.params.id;

    if (!driver_id) {
      return res.status(400).json({
        status: false,
        message: "Driver ID is required",
      });
    }

    const result = await getDriverTodayEarning(driver_id);

    return res.status(200).json({
      status: true,
      message: "Driver Today Earning Fetched Successfully",
      driverEarning: {
        driver_id,
        today_earning: result.today_earning,
        total_bookings: result.total_bookings,
      },
    });
  } catch (error) {
    console.error("Driver Earning Error:", error);
    return res.status(500).json({
      status: false,
      message: "Internal Server Error",
    });
  }
};

// ---------------------------------------------------------
// GET BOOKINGS FOR CUSTOMER INVOICE
// ---------------------------------------------------------
exports.getBookingsForCustomerInvoice = async (req, res) => {
  try {
    let {
      customer_id,
      from_date,
      to_date,
      payment_type_ids,
      ref_number,
      datetime,
      pickup,
      dropoff,
      customer,
      vehicle,
      journey_type,
      payment_type,
      fare,
      parking_charges,
      waiting_charges,
      extra_drop_charges,
      meet_and_greet,
      congestion_charges,
      total_charges,
    } = req.query;

    if (!customer_id) {
      return res.status(400).json({
        status: false,
        message: "customer_id is required",
      });
    }

    if (!from_date || !to_date) {
      return res.status(400).json({
        status: false,
        message: "from_date and to_date are required",
      });
    }

    if (!payment_type_ids) {
      return res.status(400).json({
        status: false,
        message: "payment_type_ids is required",
      });
    }

    if (typeof payment_type_ids === "string") {
      payment_type_ids = JSON.parse(payment_type_ids);
    }

    payment_type_ids = payment_type_ids.map(Number);

    if (
      !payment_type_ids ||
      !Array.isArray(payment_type_ids) ||
      payment_type_ids.length === 0
    ) {
      return res.status(400).json({
        status: false,
        message: "payment_type_ids must be a non-empty array",
      });
    }

    // ✅ SAHI TAREEQA (Object bana kar bhejein):
    const bookings = await getBookingsForCustomerInvoice({
      customer_id,
      from_date,
      to_date,
      payment_type_ids,
      ref_number,
      datetime,
      pickup,
      dropoff,
      customer,
      vehicle,
      journey_type,
      payment_type,
      fare,
      parking_charges,
      waiting_charges,
      extra_drop_charges,
      meet_and_greet,
      congestion_charges,
      total_charges,
    });

    return res.status(200).json({
      status: true,
      total_records: bookings.length,
      bookings,
    });
  } catch (error) {
    console.error("Get Customer Invoice Bookings Error:", error);

    return res.status(500).json({
      status: false,
      message: "Failed to fetch bookings",
      error: error.message,
    });
  }
};

// ---------------------------------------------------------
// CHECK BOOKING STATUS CUSTOMER APP
// ---------------------------------------------------------
exports.checkBookingStatusCustomer = async (req, res) => {
  try {
    const { booking_id } = req.params;

    if (!booking_id) {
      return res.status(400).json({
        status: false,
        message: "Booking ID is required",
      });
    }

    const booking = await getBookingStatusById(booking_id);

    if (!booking) {
      return res.status(404).json({
        status: false,
        message: "Booking not found",
      });
    }

    const isTrue =
      booking.booking_status_id === 11 || booking.booking_status_id === "11";

    return res.json({
      status: true,
      booking_id: booking_id,
      booking_status_id: booking.booking_status_id,
      booking_status: isTrue,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      status: false,
      message: "Internal Server Error",
    });
  }
};

// ---------------------------------------------------------
// GET BOOKING BY REFERENCE NUMBER
// ---------------------------------------------------------
exports.getBookingByReferenceNumber = async (req, res) => {
  const { reference_number } = req.query;
  console.log(
    "🚀 INCOMING GET BOOKING BODY:",
    JSON.stringify(req.query, null, 2),
  );

  const booking = await getBookingByReferenceNumber(reference_number);

  if (!booking) {
    return res.status(404).json({
      success: false,
      message: "Booking not found",
    });
  }

  const data = parseJSONFields(booking);

  res.status(200).json({
    success: true,
    booking: data,
  });
};

// ---------------------------------------------------------
// SEND RECOVER BOOKING NOTIFICATION TO DASHBOARD FROM DRIVER
// ---------------------------------------------------------
exports.recoverDriverBooking = async (req, res) => {
  try {
    const bookingId = parseInt(req.params.id);

    const bookingResult = await findBookingById(bookingId);

    if (bookingResult.rowCount === 0) {
      return res.status(404).json({
        status: false,
        message: "Booking not found",
      });
    }
    // ✅ Actual booking object
    const booking = bookingResult.rows[0];

    console.log("BOOKING:", booking);
    console.log(booking.id);
    await sendDriverRecoverBookingNotification(booking);

    return res.status(200).json({
      status: true,
      message: "Send Recover Booking Request to Web Successfully",
    });
  } catch (error) {
    console.error("Recover Booking Error:", error);
    return res.status(500).json({
      status: false,
      message: "Internal Server Error",
    });
  }
};

// ---------------------------------------------------------
// REJECT RECOVER DASHBOARD BOOKING
// ---------------------------------------------------------
exports.rejectRecoverBooking = async (req, res) => {
  try {
    const bookingId = parseInt(req.params.id);

    const bookingResult = await findBookingById(bookingId);

    if (bookingResult.rowCount === 0) {
      return res.status(404).json({
        status: false,
        message: "Booking not found",
      });
    }
    // ✅ Actual booking object
    const booking = bookingResult.rows[0];

    console.log("BOOKING:", booking);
    console.log(booking.id);

    //Notification Send
    await sendRejectRecoverBookingNotification(booking.driver_id, booking);

    return res.status(200).json({
      status: true,
      message: "Driver Recover Booking Reject Successfully",
    });
  } catch (error) {
    console.error("Driver Recover Booking Reject Error:", error);
    return res.status(500).json({
      status: false,
      message: "Internal Server Error",
    });
  }
};

// ---------------------------------------------------------
// SEND NO PICKUP BOOKING NOTIFICATION TO DASHBOARD FROM DRIVER
// ---------------------------------------------------------
exports.noPickupDriverBooking = async (req, res) => {
  try {
    const bookingId = parseInt(req.params.id);

    const bookingResult = await findBookingById(bookingId);

    if (bookingResult.rowCount === 0) {
      return res.status(404).json({
        status: false,
        message: "Booking not found",
      });
    }
    // ✅ Actual booking object
    const booking = bookingResult.rows[0];

    console.log("BOOKING:", booking);
    console.log(booking.id);
    await sendDriverNoPickupBookingNotification(booking);

    return res.status(200).json({
      status: true,
      message: "Send No Pickup Booking Request to Web Successfully",
    });
  } catch (error) {
    console.error("Recover Booking Error:", error);
    return res.status(500).json({
      status: false,
      message: "Internal Server Error",
    });
  }
};

// ---------------------------------------------------------
// REJECT NO PICKUP DASHBOARD BOOKING
// ---------------------------------------------------------
exports.rejectNoPickupBooking = async (req, res) => {
  try {
    const bookingId = parseInt(req.params.id);

    const bookingResult = await findBookingById(bookingId);

    if (bookingResult.rowCount === 0) {
      return res.status(404).json({
        status: false,
        message: "Booking not found",
      });
    }
    // ✅ Actual booking object
    const booking = bookingResult.rows[0];

    console.log("BOOKING:", booking);
    console.log(booking.id);

    //Notification Send
    await sendRejectNoPickupBookingNotification(booking.driver_id, booking);

    return res.status(200).json({
      status: true,
      message: "Driver No Pickup Booking Reject Successfully",
    });
  } catch (error) {
    console.error("Driver Recover Booking Reject Error:", error);
    return res.status(500).json({
      status: false,
      message: "Internal Server Error",
    });
  }
};

// ---------------------------------------------------------
// GET ALL BOOKINGS WHICH ARE NOT COMPLETED
// ---------------------------------------------------------
exports.getClearBookings = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      reference_number,
      pickup_date,
      customer,
      pickup,
      dropoff,
      driver,
      booking_status,
      company_id,
    } = req.query;

    const result = await getClearBookings({
      page,
      limit,
      reference_number,
      pickup_date,
      customer,
      pickup,
      dropoff,
      driver,
      booking_status,
      company_id,
    });

    res.json({
      success: true,
      page: result.page,
      limit: result.limit,
      total: result.total,
      total_pages: result.total_pages,
      count: result.count,
      bookings: result.rows.map(parseJSONFields),
    });
  } catch (err) {
    console.log(err);
    res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

// ---------------------------------------------------------
// CLEAR SELECTED BOOKINGS
// ---------------------------------------------------------
exports.clearSelectedBookings = async (req, res) => {
  console.log(
    "🚀 INCOMING CLEAR SELECTED BOOKINGS BODY:",
    JSON.stringify(req.body, null, 2),
  );
  let { driver_id, ids } = req.body;
  driver_id = Number(driver_id);
  if (typeof ids === "string") {
    ids = JSON.parse(ids);
  }

  if (!Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({
      status: false,
      message: "ids must be an array",
    });
  }

  ids = ids.map(Number);
  if (!driver_id) {
    return res.status(400).json({
      status: false,
      message: "driver_id required",
    });
  }

  if (!ids || !ids.length) {
    return res.status(400).json({
      status: false,
      message: "ids required",
    });
  }

  await clearSelectedBookings(driver_id, ids);

  res.json({
    status: true,
    message: "Booking Cleared Successfully",
  });
};

// ---------------------------------------------------------
// CLEAR ALL SELECTED BOOKINGS
// ---------------------------------------------------------
exports.clearAllBookings = async (req, res) => {
  await clearAllBookings();

  res.json({
    status: true,
    message: "All Bookings Cleared Successfully",
  });
};

// ---------------------------------------------------------
// GET DRIVERS EARNING BOOKINGS
// ---------------------------------------------------------
exports.getDriverEarningsBookings = async (req, res) => {
  try {
    const { driver_id, from_date, to_date, booking_status_id, company_id } =
      req.query;

    if (!driver_id || !from_date || !to_date) {
      return res.status(400).json({
        success: false,
        message: "driver_id, from_date and to_date are required",
      });
    }

    const bookings = await getDriverEarningsBookings({
      driver_id: Number(driver_id),
      from_date,
      to_date,
      booking_status_id: Number(booking_status_id || 11),
      company_id,
    });

    const parsedBookings = bookings.map(parseJSONFields);

    // Total Bookings
    const total_bookings = parsedBookings.length;

    // Total Driver Earnings (Sum of total_charges)
    const total_earnings = parsedBookings.reduce((sum, booking) => {
      return sum + parseFloat(booking.total_charges || 0);
    }, 0);

    return res.status(200).json({
      success: true,
      driver_id: Number(driver_id),
      total_bookings,
      total_earnings: Number(total_earnings.toFixed(2)),
      bookings: parsedBookings,
    });
  } catch (err) {
    console.log(err);

    return res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

// ---------------------------------------------------------
// NO PICKUP DASHBOARD BOOKING WITH SIN BIN UPDATE
// ---------------------------------------------------------
exports.noPickupDashboardBooking = async (req, res) => {
  try {
    const bookingId = parseInt(req.params.id);

    const bookingResult = await findBookingById(bookingId);

    if (bookingResult.rowCount === 0) {
      return res.status(404).json({
        status: false,
        message: "Booking not found",
      });
    }
    // ✅ Actual booking object
    const booking = bookingResult.rows[0];
    const driverId = booking.driver_id;

    // 1️⃣ Send FCM Notification & Mark Booking No Pickup in DB
    if (driverId) {
      await sendNoPickupBookingNotification(driverId, booking);
    }

    await noPickupDashboardBooking(bookingId);

    if (driverId) {
      // 2️⃣ Apply SinBin logic (No Pickup par bhi SinBin lagega)
      await SinbinService.checkAndApplySinbin(
        booking.company_id,
        driverId,
        "RECOVER", // Agar aapki settings table mein RECOVER ka time use hota hai toh "RECOVER" rakhein
      );

      // 3️⃣ Sync Driver State (Busy -> Available List with SinBin status & WebSockets)
      await syncDriverState(driverId);

      // 4️⃣ Audit Log
      try {
        await AuditModel.createAuditLog({
          type: "booking",
          operation: "activity",
          previous: [],
          next: ["booking marked as no pickup"],
          employee_id: booking.employee_id || null,
          booking_id: bookingId,
          driver_id: driverId,
          company_id: booking.company_id || 1,
        });
      } catch (auditErr) {
        console.error("❌ Audit Log Error on No Pickup:", auditErr);
      }
    }

    return res.status(200).json({
      status: true,
      message: "No Pickup Booking Successfully",
    });
  } catch (error) {
    console.error("No Pickup Booking Error:", error);
    return res.status(500).json({
      status: false,
      message: "Internal Server Error",
    });
  }
};

// ---------------------------------------------------------
// GET FUTURE BOOKING HISTORY BY DRIVER ID
// ---------------------------------------------------------
exports.getFutureBookingHIstoryByDriverId = async (req, res) => {
  const driver_id = req.params.id;

  if (!driver_id) {
    return res.status(400).json({
      status: false,
      message: "Driver ID Required",
    });
  }

  const bookings = await getFutureBookingHIstoryByDriverId(driver_id);

  if (!bookings || bookings.length === 0) {
    return res.status(404).json({
      success: false,
      message: "No Future bookings found for this driver",
    });
  }

  const data = bookings.map((b) => parseJSONFields(b));

  res.status(200).json({
    success: true,
    count: bookings.length,
    bookings: data,
  });
};

// ---------------------------------------------------------
// DELETE BOOKING BY ID (PERMANENTLY)
// ---------------------------------------------------------
exports.deleteBookingById = async (req, res) => {
  try {
    const bookingId = parseInt(req.params.id, 10);

    if (isNaN(bookingId)) {
      return res.status(400).json({
        status: false,
        message: "Invalid booking ID",
      });
    }

    const booking = await findBookingforDelete(bookingId);

    if (!booking || booking.rowCount === 0) {
      return res.status(404).json({
        status: false,
        message: "Booking not found",
      });
    }

    const deletedBooking = await deleteBookingByIdModel(bookingId);

    if (!deletedBooking) {
      return res.status(404).json({
        status: false,
        message: "Booking could not be deleted",
      });
    }

    return res.status(200).json({
      status: true,
      message: "Booking deleted successfully",
    });
  } catch (error) {
    console.error("Delete Booking Error:", error);

    return res.status(500).json({
      status: false,
      message: "Internal Server Error",
    });
  }
};

// ---------------------------------------------------------
// GET PICK BOOKING DATA
// ---------------------------------------------------------
exports.getPickBookings = async (req, res) => {
  try {
    const {
      // Top Main Filters
      name,
      mobile,
      telephone,
      from_date,
      to_date,

      // Column Specific Filters
      search_ref,
      search_datetime,
      search_vehicle,
      search_pickup,
      search_dropoff,
      search_fares,
      search_customer,
      search_account,
      search_driver,
      search_payment_type,
      search_status,
      company_id,
    } = req.query;

    const result = await getSearchBookingsData({
      name,
      mobile,
      telephone,
      from_date,
      to_date,

      search_ref,
      search_datetime,
      search_vehicle,
      search_pickup,
      search_dropoff,
      search_fares,
      search_customer,
      search_account,
      search_driver,
      search_payment_type,
      search_status,
      company_id,
    });

    const bookings = result.rows.map((b) => parseJSONFields(b));

    res.json({
      status: true,
      count: result.rows.length,
      bookings: bookings,
    });
  } catch (error) {
    console.error("Error fetching pick bookings:", error);

    res.status(500).json({
      status: false,
      message: error.message,
    });
  }
};

// ---------------------------------------------------------
// GET DRIVER BOOKINGS STATISTICS DATA
// ---------------------------------------------------------
exports.getDriverBookingStatistics = async (req, res) => {
  try {
    const { driver_id } = req.params;

    if (!driver_id) {
      return res.status(400).json({
        success: false,
        message: "Driver ID is required",
      });
    }

    const {
      page = 1,
      limit = 100,

      from_date,
      to_date,

      from_time,
      to_time,

      booking_status_id,
      payment_type_id, // "all" ya single/multiple IDs e.g. "1" ya "1,2"

      customer,
      mobile,
      telephone,

      account_id,
      department,

      order_number,
      booked_by,

      employee_id,
      subsidiary_id,

      reference_number,
      pickup,
      dropoff,

      invoice_number,
      datetime,
      account_name,
      payment_type_name,
      driver_name,
      subsidiary_name,
      status_name,
      journey_type,
      vehicle_type,
      fare,
      acc_fare,

      pc,
      wc,
      edc,
      mg,
      cc,
      total_val,

      sort_by = "datetime",
      sort_order = "DESC",
    } = req.query;

    const result = await getDriverBookingStatisticsData({
      driver_id: Number(driver_id),
      page: Number(page),
      limit: Number(limit),
      filters: {
        from_date,
        to_date,
        from_time,
        to_time,
        booking_status_id,
        payment_type_id,
        customer,
        mobile,
        telephone,
        account_id,
        department,
        order_number,
        booked_by,
        employee_id,
        subsidiary_id,
        reference_number,
        pickup,
        dropoff,
        invoice_number,
        datetime,
        account_name,
        payment_type_name,
        driver_name,
        subsidiary_name,
        status_name,
        journey_type,
        vehicle_type,
        fare,
        acc_fare,
        pc,
        wc,
        edc,
        mg,
        cc,
        total_val,
        sort_by,
        sort_order,
      },
    });

    res.json({
      success: true,
      page: Number(page),
      limit: Number(limit),
      total: result.total,
      total_pages: Math.ceil(result.total / limit),
      count: result.rows.length,

      // Mobile Dashboard Cards Data
      summary_cards: result.summaryCards,

      // Query Totals
      totals: result.totals,

      // Enriched Data Response
      data: result.rows,
    });
  } catch (error) {
    console.error("Error in getDriverBookingStatistics:", error);
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// ---------------------------------------------------------
// UPDATE BOOKING STATUS TO CANCELLED (ID 12)
// ---------------------------------------------------------
exports.cancelBookingById = async (req, res) => {
  try {
    const bookingId = parseInt(req.params.id, 10);
    const { cancelled_reason } = req.body;

    if (!bookingId) {
      return res.status(400).json({
        success: false,
        message: "Booking ID is required",
      });
    }

    if (!cancelled_reason) {
      return res.status(400).json({
        success: false,
        message: "Cancelled reason is required",
      });
    }

    const result = await cancelBookingById(bookingId, cancelled_reason);

    res.json({
      success: true,
      message: "Booking Cancelled Successfully",
      data: result,
    });
  } catch (error) {
    console.error("Error in cancelBookingById:", error);
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// ---------------------------------------------------------
// GET BOOKING BY ID (FOR DRIVER APP AND CUSTOMER APP)
// ---------------------------------------------------------
exports.getBookingDriverCustomerById = async (req, res) => {
  const booking_id = parseInt(req.params.id);
  console.log(
    "🚀 INCOMING GET BOOKING BODY:",
    JSON.stringify(req.params, null, 2),
  );

  const booking = await getBookingDriverCustomerById(booking_id);

  if (!booking) {
    return res.status(404).json({
      success: false,
      message: "Booking not found",
    });
  }

  const data = parseJSONFields(booking);

  res.status(200).json({
    success: true,
    booking: data,
  });
};

// ---------------------------------------------------------
// GET ALL MULTI BOOKINGS CONTROLLER
// ---------------------------------------------------------
exports.getAllMultiBookings = async (req, res) => {
  try {
    let {
      page = 1,
      limit = 20,
      reference_number,
      pickup_date,
      pickup_time,
      name,
      pickup,
      dropoff,
      account_name,
      driver_name,
      vehicle_type_name,
      notes,
      fares,
      booking_status,
      journey_type,
      payment_type,
      company_id,
      mobile,
      tabName,
    } = req.query;

    page = parseInt(page, 10) || 1;
    limit = parseInt(limit, 10) || 20;
    const offset = (page - 1) * limit;

    // Call Model Function
    const { rows, total } = await getAllMultiBookings({
      offset,
      limit,
      filters: {
        reference_number,
        pickup_date,
        pickup_time,
        name,
        pickup,
        dropoff,
        account_name,
        driver_name,
        vehicle_type_name,
        notes,
        fares,
        booking_status,
        journey_type,
        payment_type,
        company_id,
        mobile,
      },
    });

    // Parse JSON strings like viapoints, child_seat, notes if required
    const data = rows.map((row) => parseJSONFields(row));

    return res.status(200).json({
      success: true,
      tab_name: tabName || "Multi Bookings",
      page,
      limit,
      total,
      total_pages: Math.ceil(total / limit),
      count: data.length,
      data,
    });
  } catch (err) {
    console.error("Error in getAllMultiBookings:", err);
    return res.status(500).json({
      success: false,
      message: err.message || "Internal Server Error",
    });
  }
};

// ---------------------------------------------------------
// GET ALL BOOKINGS BY SPECIFIC MULTI BOOKING ID
// ---------------------------------------------------------
exports.getBookingsBySpecificMultiBookingId = async (req, res) => {
  try {
    const { multiBookingId, reference_number, pickup_date, journey_type_id } =
      req.query;

    if (!multiBookingId) {
      return res.status(400).json({
        success: false,
        message: "Multi Booking ID is required",
      });
    }

    // Search filters object banayein
    const filters = {
      reference_number,
      pickup_date,
      journey_type_id,
    };

    // Call Model Function
    const bookings = await fetchBookingsByMultiBookingId(
      multiBookingId,
      filters,
    );

    // Parse JSON fields agar zaroorat ho (jaise viapoints, notes, etc.)
    const bookingsData = bookings.map((row) => parseJSONFields(row));

    return res.status(200).json({
      success: true,
      count: bookingsData.length,
      // bookings: [],
      bookings: bookingsData,
    });
  } catch (err) {
    console.error("Error in getBookingsBySpecificMultiBookingId:", err);
    return res.status(500).json({
      success: false,
      message: err.message || "Internal Server Error",
    });
  }
};

// ---------------------------------------------------------
// UPDATE MULTI BOOKINGS BY IDS
// ---------------------------------------------------------
exports.updateMultiBookings = async (req, res) => {
  try {
    let { ids, ...payload } = req.body;

    console.log("🚀 INCOMING MULTI UPDATE BOOKINGS IDS:", ids);
    console.log(
      "🚀 INCOMING MULTI UPDATE PAYLOAD:",
      JSON.stringify(payload, null, 2),
    );

    // 🛠️ Agar ids string ki form mein aaye (Postman/Form-data ki wajah se) toh usko array mein parse karein
    if (typeof ids === "string") {
      try {
        ids = JSON.parse(ids);
      } catch (e) {
        // Agar comma-separated string ho jaise "75758,75759,75760"
        ids = ids
          .split(",")
          .map((id) => parseInt(id.trim()))
          .filter((id) => !isNaN(id));
      }
    }

    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid array of booking IDs (ids: [1, 2, 3])",
      });
    }

    // Service function call karein jo sabhi IDs par loop chalayega
    const results = await bookingService.updateMultiBookingsService(
      ids,
      payload,
    );

    return res.status(200).json({
      success: true,
      message: "Multi Bookings Updated Successfully",
      bookings: results,
    });
  } catch (err) {
    console.error("updateMultiBookings error:", err);
    res.status(500).json({
      success: false,
      message: err.message || "Internal server error",
    });
  }
};

// ---------------------------------------------------------
// GET PRE BOOKINGS FOR CUSTOMER PRE INVOICE
// ---------------------------------------------------------
exports.getBookingsForCustomerPreInvoice = async (req, res) => {
  try {
    let {
      customer_id,
      from_date,
      to_date,
      payment_type_ids,
      ref_number,
      datetime,
      pickup,
      dropoff,
      customer,
      vehicle,
      journey_type,
      payment_type,
      fare,
      parking_charges,
      waiting_charges,
      extra_drop_charges,
      meet_and_greet,
      congestion_charges,
      total_charges,
    } = req.query;

    if (!customer_id) {
      return res.status(400).json({
        status: false,
        message: "customer_id is required",
      });
    }

    if (!from_date || !to_date) {
      return res.status(400).json({
        status: false,
        message: "from_date and to_date are required",
      });
    }
    if (!payment_type_ids) {
      return res.status(400).json({
        status: false,
        message: "payment_type_ids is required",
      });
    }
    if (typeof payment_type_ids === "string") {
      payment_type_ids = JSON.parse(payment_type_ids);
    }

    payment_type_ids = payment_type_ids.map(Number);

    if (
      !payment_type_ids ||
      !Array.isArray(payment_type_ids) ||
      payment_type_ids.length === 0
    ) {
      return res.status(400).json({
        status: false,
        message: "payment_type_ids must be a non-empty array",
      });
    }

    const today = new Date();
    const currentDate =
      today.getFullYear() +
      "-" +
      String(today.getMonth() + 1).padStart(2, "0") +
      "-" +
      String(today.getDate()).padStart(2, "0");

    if (from_date <= currentDate) {
      return res.status(400).json({
        status: false,
        message: "from_date must be greater than current date",
      });
    }

    const bookings = await getBookingsForCustomerPreInvoice({
      customer_id,
      from_date,
      to_date,
      payment_type_ids,
      ref_number,
      datetime,
      pickup,
      dropoff,
      customer,
      vehicle,
      journey_type,
      payment_type,
      fare,
      parking_charges,
      waiting_charges,
      extra_drop_charges,
      meet_and_greet,
      congestion_charges,
      total_charges,
    });

    return res.status(200).json({
      status: true,
      total_records: bookings.length,
      bookings,
    });
  } catch (error) {
    console.error("Get Customer Pre Invoice Bookings Error:", error);

    return res.status(500).json({
      status: false,
      message: "Failed to fetch bookings",
      error: error.message,
    });
  }
};

// ---------------------------------------------------------
// GET DRIVER PCO REPORT
// ---------------------------------------------------------
exports.getDriverPcoReport = async (req, res) => {
  try {
    const { filters, error } = resolvePcoQuery(req);
    if (error) {
      return res.status(error.status).json(error.body);
    }

    const bookings = await getDriverPcoReport(filters);

    return res.status(200).json({
      status: true,
      bookings,
    });
  } catch (err) {
    console.error("getDriverPcoReport error:", err);
    return res.status(500).json({
      status: false,
      message: err.message || "Internal Server Error",
    });
  }
};

// ---------------------------------------------------------
// GET VEHICLE PCO REPORT
// ---------------------------------------------------------
exports.getVehiclePcoReport = async (req, res) => {
  try {
    const { filters, error } = resolvePcoQuery(req);
    if (error) {
      return res.status(error.status).json(error.body);
    }

    const bookings = await getVehiclePcoReport(filters);

    return res.status(200).json({
      status: true,
      bookings,
    });
  } catch (err) {
    console.error("getVehiclePcoReport error:", err);
    return res.status(500).json({
      status: false,
      message: err.message || "Internal Server Error",
    });
  }
};

// ---------------------------------------------------------
// BOOKING CONFIRMATION (QUOTED, CUSTOMER APP, WEB)
// ---------------------------------------------------------
exports.confirmBookingById = async (req, res) => {
  try {
    const { bookingId } = req.body;

    if (!bookingId) {
      return res.status(400).json({
        success: false,
        message: "Booking ID is required",
      });
    }

    const result = await confirmBookingById(bookingId);

    res.json({
      success: true,
      message: "Booking Confirmed Successfully",
      data: result,
    });
  } catch (error) {
    console.error("Error in confirmBookingById:", error);
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};
