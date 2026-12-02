const Driver = require("../models/driverModel");
const bookingModel = require("../models/bookingModel");
const {
  notifyDriverLogin,
  notifyDriverLogout,
  notifyDriverBreakStatusWeb,
} = require("../sockets/driverWebSocket");
// const { getIO } = require("../sockets/io");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcrypt");
const pool = require("../db");
const BASE_URL = process.env.BASE_URL || "http://192.168.110.5:5000/uploads/";
const notification = require("../services/notificationService");
const DriverShiftHistory = require("../models/driverShiftHistoryModel");
const { panicDriverClients } = require("../sockets/panicSocket");
const { breakDriverClients } = require("../sockets/breakSocket");
const { syncDriverState } = require("../services/driverStateService"); // Path apni directory ke mutabiq adjust karein
const AuditModel = require("../models/auditModel");

// const io = getIO();

// Helper: Recursively convert empty strings ("") to null
function cleanEmptyToNull(obj) {
  if (Array.isArray(obj)) return obj.map(cleanEmptyToNull);
  if (obj && typeof obj === "object") {
    const cleaned = {};
    for (const [key, value] of Object.entries(obj)) {
      if (value === "") cleaned[key] = null;
      else if (typeof value === "object")
        cleaned[key] = cleanEmptyToNull(value);
      else cleaned[key] = value;
    }
    return cleaned;
  }
  return obj;
}

// Helper: Compare Old & New Driver + Vehicle Data for Audit Logs
function buildDriverAuditDiff(oldDriver, newDriver) {
  const previous = [];
  const next = [];

  const driverTrackFields = [
    "name",
    "username",
    "email",
    "mobile",
    "telephone",
    "address",
    "dob",
    "driver_type",
    "driver_commission",
    "rent_limit",
    "rent_paid",
    "balance",
    "has_pda",
    "use_company_vehicle",
    "company_vehicle_id",
    "active",
    "start_date",
    "end_date",
    "ni",
    "subsidiary_id",
    "image", // ✅ Driver profile image added
    "licence_number",
    "licence_expiry",
    "licence_expiry_time",
    "phc_driver_number",
    "phc_driver_expiry",
    "phc_driver_expiry_time",
    "insurance_number",
    "insurance_expiry",
    "insurance_expiry_time",
    "rental_agreement_number",
    "rental_agreement_expiry",
    "rental_agreement_expiry_time",
    "road_tax_number",
    "road_tax_expiry",
    "road_tax_expiry_time",
    "v5_registration_number",
    "v5_registration_expiry",
    "v5_registration_expiry_time",
    "mot_number",
    "mot_expiry",
    "mot_expiry_time",
    "mot2_number",
    "mot2_expiry",
    "mot2_expiry_time",
    "phc_vehicle_number",
    "phc_vehicle_expiry",
    "phc_vehicle_expiry_time",
  ];

  const formatVal = (val) => {
    if (val === null || val === undefined || String(val).trim() === "") {
      return "-";
    }
    return String(val).trim();
  };

  for (const field of driverTrackFields) {
    const oldStr = formatVal(oldDriver?.[field]);
    const newStr = formatVal(newDriver?.[field]);

    if (oldStr !== newStr) {
      previous.push(`${field}: ${oldStr}`);
      next.push(`${field}: ${newStr}`);
    }
  }

  // Vehicle fields
  const vehicleTrackFields = [
    "vehicle_type_id",
    "vehicle_number",
    "make",
    "model",
    "color",
    "owner",
    "start_date",
    "end_date",
  ];

  const oldVeh = oldDriver?.vehicle || {};
  const newVeh = newDriver?.vehicle || {};

  for (const field of vehicleTrackFields) {
    const oldStr = formatVal(oldVeh[field]);
    const newStr = formatVal(newVeh[field]);

    if (oldStr !== newStr) {
      previous.push(`${field}: ${oldStr}`);
      next.push(`${field}: ${newStr}`);
    }
  }

  // ✅ Log book number & document check
  const oldLogBook = formatVal(oldVeh?.log_book?.log_book_number);
  const newLogBook = formatVal(newVeh?.log_book?.log_book_number);
  if (oldLogBook !== newLogBook) {
    previous.push(`log_book_number: ${oldLogBook}`);
    next.push(`log_book_number: ${newLogBook}`);
  }

  const oldLogBookDoc = formatVal(oldVeh?.log_book?.log_book_document);
  const newLogBookDoc = formatVal(newVeh?.log_book?.log_book_document);
  if (oldLogBookDoc !== newLogBookDoc) {
    previous.push(`log_book_document: ${oldLogBookDoc}`);
    next.push(`log_book_document: ${newLogBookDoc}`);
  }

  // ✅ Other document files inside vehicle object (MOT, PHC, Insurance, etc.)
  const docKeys = [
    ["mot", "mot_document"],
    ["mot2", "mot2_document"],
    ["insurance", "insurance_document"],
    ["phc_vehicle", "phc_vehicle_document"],
    ["road_tax", "road_tax_document"],
    ["rental_agreement", "rental_agreement_document"],
    ["v5_registration", "v5_registration_document"],
    ["licence", "licence_document"],
    ["phc_driver", "phc_driver_document"],
  ];

  for (const [section, docField] of docKeys) {
    const oldDoc = formatVal(oldVeh?.[section]?.[docField]);
    const newDoc = formatVal(newVeh?.[section]?.[docField]);
    if (oldDoc !== newDoc) {
      previous.push(`${docField}: ${oldDoc}`);
      next.push(`${docField}: ${newDoc}`);
    }
  }

  // Attributes JSON comparison
  const oldAttr = JSON.stringify(oldDriver?.attributes || []);
  const newAttr = JSON.stringify(newDriver?.attributes || []);
  if (oldAttr !== newAttr) {
    previous.push(`attributes: ${oldAttr}`);
    next.push(`attributes: ${newAttr}`);
  }

  return { previous, next };
}

function normalizeDateFields(obj) {
  const dateKeys = [
    "dob",
    "start_date",
    "end_date",
    "licence_expiry",
    "phc_driver_expiry",
    "insurance_expiry",
    "rental_agreement_expiry",
    "road_tax_expiry",
    "v5_registration_expiry",
    "mot_expiry",
    "mot2_expiry",
    "phc_vehicle_expiry",
  ];

  for (const key of dateKeys) {
    if (obj[key]) {
      obj[key] = obj[key].split("T")[0]; // remove any time if present
    }
  }
  return obj;
}

// ---------------------------------------------------------
// CREATE DRIVER WITH DOCUMENTS
// ---------------------------------------------------------
exports.create = async (req, res) => {
  try {
    console.log(
      "🚀 INCOMING DRIVER ADD BODY:",
      JSON.stringify(req.body, null, 2),
    );
    console.log("🚀 INCOMING DRIVER ADD FILES:", req.files);

    // Clean nulls & normalize dates
    req.body = cleanEmptyToNull(req.body);
    req.body = normalizeDateFields(req.body);

    // Boolean fields
    const booleanFields = [
      "rent_paid",
      "has_pda",
      "use_company_vehicle",
      "active",
    ];
    booleanFields.forEach((field) => {
      if (field in req.body) {
        const val = req.body[field];
        req.body[field] =
          val === true || val === "true" || val === 1 || val === "1";
      }
    });

    // Numeric fields
    const numericFields = [
      "driver_commission",
      "rent_limit",
      "balance",
      "subsidiary_id",
      "pda_rent",
    ];
    numericFields.forEach((field) => {
      if (field in req.body && req.body[field] !== null) {
        req.body[field] = Number(req.body[field]);
      }
    });

    // Uploaded files
    const uploadedFiles = {};
    if (req.files && req.files.length > 0) {
      req.files.forEach(
        (file) =>
          (uploadedFiles[file.fieldname] = `${BASE_URL}${file.filename}`),
      );
    }
    if (uploadedFiles.image) req.body.image = uploadedFiles.image;

    // Parse JSON fields
    const jsonFields = [
      "notes",
      "shifts",
      "vehicle",
      "attributes",
      "MOT",
      "MOT2",
      "INSURANCE",
      "PHC_VEHICLE",
      "ROAD_TAX",
      "RENTAL_AGREEMENT",
      "V5_REGISTRATION",
      "LICENCE",
      "PHC_DRIVER",
    ];
    jsonFields.forEach((key) => {
      if (typeof req.body[key] === "string") {
        try {
          req.body[key] = JSON.parse(req.body[key]);
        } catch {
          req.body[key] = key === "vehicle" ? {} : [];
        }
      }
    });

    // Merge document fields into vehicle object
    const docMap = {
      log_book: {
        number: "log_book_number",
        document: "log_book_document",
      },
      MOT: {
        number: "mot_number",
        expiry: "mot_expiry",
        expiry_time: "mot_expiry_time",
        document: "MOT_DOCUMENT",
      },
      MOT2: {
        number: "mot2_number",
        expiry: "mot2_expiry",
        expiry_time: "mot2_expiry_time",
        document: "MOT2_DOCUMENT",
      },
      INSURANCE: {
        number: "insurance_number",
        expiry: "insurance_expiry",
        expiry_time: "insurance_expiry_time",
        document: "INSURANCE_DOCUMENT",
      },
      PHC_VEHICLE: {
        number: "phc_vehicle_number",
        expiry: "phc_vehicle_expiry",
        expiry_time: "phc_vehicle_expiry_time",
        document: "PHC_VEHICLE_DOCUMENT",
      },
      ROAD_TAX: {
        number: "road_tax_number",
        expiry: "road_tax_expiry",
        expiry_time: "road_tax_expiry_time",
        document: "ROAD_TAX_DOCUMENT",
      },
      RENTAL_AGREEMENT: {
        number: "rental_agreement_number",
        expiry: "rental_agreement_expiry",
        expiry_time: "rental_agreement_expiry_time",
        document: "RENTAL_AGREEMENT_DOCUMENT",
      },
      V5_REGISTRATION: {
        number: "v5_registration_number",
        expiry: "v5_registration_expiry",
        expiry_time: "v5_registration_expiry_time",
        document: "V5_REGISTRATION_DOCUMENT",
      },
      LICENCE: {
        number: "licence_number",
        expiry: "licence_expiry",
        expiry_time: "licence_expiry_time",
        document: "LICENCE_DOCUMENT",
      },
      PHC_DRIVER: {
        number: "phc_driver_number",
        expiry: "phc_driver_expiry",
        expiry_time: "phc_driver_expiry_time",
        document: "PHC_DRIVER_DOCUMENT",
      },
    };

    if (!req.body.vehicle) req.body.vehicle = {};
    Object.keys(docMap).forEach((key) => {
      const map = docMap[key];
      if (req.body[key]) {
        const doc = req.body[key];
        req.body.vehicle[map.number] = doc[map.number] || null;
        req.body.vehicle[map.expiry] = doc[map.expiry] || null;
        req.body.vehicle[map.expiry_time] = doc[map.expiry_time] || null;

        // Map uploaded files
        if (req.files && req.files.length > 0) {
          const file = req.files.find((f) => f.fieldname === map.document);
          req.body.vehicle[map.document] = file
            ? `${BASE_URL}${file.filename}`
            : null;
        } else {
          req.body.vehicle[map.document] = null;
        }

        // Also merge into top-level driver object
        req.body[map.number] = req.body.vehicle[map.number];
        req.body[map.expiry] = req.body.vehicle[map.expiry];
        req.body[map.expiry_time] = req.body.vehicle[map.expiry_time];
      }
    });

    // ✅ Handle log book document separately
    if (req.files && req.files.length > 0) {
      const logBookFile = req.files.find(
        (f) => f.fieldname === "log_book_document",
      );
      if (logBookFile) {
        if (!req.body.vehicle) req.body.vehicle = {};
        req.body.vehicle.log_book_document = `${BASE_URL}${logBookFile.filename}`;
      }
    }

    // If company vehicle is used, remove private vehicle to avoid insertion
    if (req.body.use_company_vehicle && req.body.company_vehicle_id) {
      req.body.vehicle = null;
    }
    // STEP 1: Check if username exists
    const usernameExists = await Driver.checkUsernameExists(
      req.body.username,
      req.body.company_id,
    );

    if (usernameExists) {
      return res.status(400).json({
        message: "Username Already Exists",
      });
    }

    // Check if mobile number exists
    const mobileNumber = req.body.mobile
      ? String(req.body.mobile).trim()
      : null;

    if (mobileNumber) {
      const mobileExists = await Driver.checkMobileNumberExists(
        mobileNumber,
        req.body.company_id,
      );
      if (mobileExists) {
        return res.status(400).json({
          message: "Mobile Number Already Exists",
        });
      }
    }

    const driverData = cleanEmptyToNull(req.body);
    const result = await Driver.create(driverData);

    const fullDriver = await Driver.getById(result.id);

    // 🔥 DRIVER CREATE AUDIT LOG
    try {
      await AuditModel.createAuditLog({
        type: "driver",
        operation: "activity",
        previous: [],
        next: ["driver created"],
        employee_id: req.user?.id || req.body.employee_id || null,
        booking_id: null,
        driver_id: fullDriver.id,
        company_id: fullDriver.company_id || req.body.company_id || 1,
      });
    } catch (auditErr) {
      console.error("❌ Driver Create Audit Error:", auditErr.message);
    }

    res.status(200).json({
      status: true,
      message: "Driver created successfully",
      driver: fullDriver,
    });
  } catch (err) {
    console.error("❌ Error creating driver:", err);
    res.status(500).json({ status: false, error: err.message });
  }
};

// ---------------------------------------------------------
// GET ALL DRIVERS
// ---------------------------------------------------------
exports.getAll = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 100,
      username,
      name,
      mobile,
      mot_expiry,
      mot2_expiry,
      insurance_expiry,
      licence_expiry,
      driver_end_date,
      vehicle_end_date,
      vehicle_type,
      subsidiary,
      active = true,
      company_id,
    } = req.query;

    const { total, drivers } = await Driver.getAll({
      page: Number(page),
      limit: Math.min(1000, Number(limit)),
      username,
      name,
      mobile,
      mot_expiry,
      mot2_expiry,
      insurance_expiry,
      licence_expiry,
      driver_end_date,
      vehicle_end_date,
      vehicle_type,
      subsidiary,
      active,
      company_id,
    });

    res.json({
      status: true,
      page: Number(page),
      limit: Math.min(1000, Number(limit)),
      total,
      total_pages: Math.ceil(total / limit),
      count: drivers.length,
      drivers,
    });
  } catch (err) {
    console.error("Error fetching drivers:", err);
    res.status(500).json({
      status: false,
      message: "Server error",
    });
  }
};

// ---------------------------------------------------------
// GET DRIVER BY ID
// ---------------------------------------------------------
exports.getById = async (req, res) => {
  try {
    const driver = await Driver.getById(req.params.id);
    if (!driver)
      return res
        .status(404)
        .json({ status: false, message: "Driver not found" });

    res.json({ status: true, driver });
  } catch (err) {
    console.error("Error fetching driver:", err);
    res.status(500).json({ status: false, error: err.message });
  }
};

// ---------------------------------------------------------
// UPDATE DRIVER BY ID
// ---------------------------------------------------------
exports.update = async (req, res) => {
  try {
    const driverId = req.params.id;
    console.log(
      "🚀 INCOMING DRIVER UPDATE BODY:",
      JSON.stringify(req.body, null, 2),
    );
    console.log("🚀 INCOMING DRIVER UPDATE FILES:", req.files);

    // Clean nulls & normalize dates
    req.body = cleanEmptyToNull(req.body);
    req.body = normalizeDateFields(req.body);

    // Boolean fields
    const booleanFields = [
      "rent_paid",
      "has_pda",
      "use_company_vehicle",
      "active",
    ];
    booleanFields.forEach((field) => {
      if (field in req.body) {
        const val = req.body[field];
        req.body[field] =
          val === true || val === "true" || val === 1 || val === "1";
      }
    });

    // Numeric fields
    const numericFields = [
      "driver_commission",
      "rent_limit",
      "balance",
      "subsidiary_id",
      "pda_rent",
    ];
    numericFields.forEach((field) => {
      if (field in req.body && req.body[field] !== null) {
        req.body[field] = Number(req.body[field]);
      }
    });

    // Uploaded files
    const uploadedFiles = {};
    if (req.files && req.files.length > 0) {
      req.files.forEach(
        (file) =>
          (uploadedFiles[file.fieldname] = `${BASE_URL}${file.filename}`),
      );
    }

    // ✅ Handle driver image (update if new file provided)
    if (uploadedFiles.image) {
      req.body.image = uploadedFiles.image;
    }

    // Parse JSON fields
    const jsonFields = [
      "notes",
      "shifts",
      "vehicle",
      "attributes", // 👈 Attributes yahan add kar diya gaya hai
      "MOT",
      "MOT2",
      "INSURANCE",
      "PHC_VEHICLE",
      "ROAD_TAX",
      "RENTAL_AGREEMENT",
      "V5_REGISTRATION",
      "LICENCE",
      "PHC_DRIVER",
      "LOG_BOOK", // ✅ Added for log book consistency
    ];

    jsonFields.forEach((key) => {
      if (typeof req.body[key] === "string") {
        try {
          req.body[key] = JSON.parse(req.body[key]);
        } catch {
          req.body[key] = key === "vehicle" ? {} : [];
        }
      }
    });

    // Merge document fields into vehicle object
    const docMap = {
      log_book: {
        number: "log_book_number",
        document: "log_book_document",
      },
      MOT: {
        number: "mot_number",
        expiry: "mot_expiry",
        expiry_time: "mot_expiry_time",
        document: "MOT_DOCUMENT",
      },
      MOT2: {
        number: "mot2_number",
        expiry: "mot2_expiry",
        expiry_time: "mot2_expiry_time",
        document: "MOT2_DOCUMENT",
      },
      INSURANCE: {
        number: "insurance_number",
        expiry: "insurance_expiry",
        expiry_time: "insurance_expiry_time",
        document: "INSURANCE_DOCUMENT",
      },
      PHC_VEHICLE: {
        number: "phc_vehicle_number",
        expiry: "phc_vehicle_expiry",
        expiry_time: "phc_vehicle_expiry_time",
        document: "PHC_VEHICLE_DOCUMENT",
      },
      ROAD_TAX: {
        number: "road_tax_number",
        expiry: "road_tax_expiry",
        expiry_time: "road_tax_expiry_time",
        document: "ROAD_TAX_DOCUMENT",
      },
      RENTAL_AGREEMENT: {
        number: "rental_agreement_number",
        expiry: "rental_agreement_expiry",
        expiry_time: "rental_agreement_expiry_time",
        document: "RENTAL_AGREEMENT_DOCUMENT",
      },
      V5_REGISTRATION: {
        number: "v5_registration_number",
        expiry: "v5_registration_expiry",
        expiry_time: "v5_registration_expiry_time",
        document: "V5_REGISTRATION_DOCUMENT",
      },
      LICENCE: {
        number: "licence_number",
        expiry: "licence_expiry",
        expiry_time: "licence_expiry_time",
        document: "LICENCE_DOCUMENT",
      },
      PHC_DRIVER: {
        number: "phc_driver_number",
        expiry: "phc_driver_expiry",
        expiry_time: "phc_driver_expiry_time",
        document: "PHC_DRIVER_DOCUMENT",
      },
    };

    if (!req.body.vehicle) req.body.vehicle = {};

    Object.keys(docMap).forEach((key) => {
      const map = docMap[key];
      if (req.body[key]) {
        const doc = req.body[key];
        req.body.vehicle[map.number] = doc[map.number] || null;
        req.body.vehicle[map.expiry] = doc[map.expiry] || null;
        req.body.vehicle[map.expiry_time] = doc[map.expiry_time] || null;

        // Map uploaded files
        if (uploadedFiles[map.document]) {
          req.body.vehicle[map.document] = uploadedFiles[map.document];
        }

        // Also merge into top-level driver object
        req.body[map.number] = req.body.vehicle[map.number];
        req.body[map.expiry] = req.body.vehicle[map.expiry];
        req.body[map.expiry_time] = req.body.vehicle[map.expiry_time];
      }
    });

    // ✅ Handle log book document separately (if file uploaded directly)
    if (req.files && req.files.length > 0) {
      const logBookFile = req.files.find(
        (f) => f.fieldname === "log_book_document",
      );
      if (logBookFile) {
        if (!req.body.vehicle) req.body.vehicle = {};
        req.body.vehicle.log_book_document = `${BASE_URL}${logBookFile.filename}`;
      }
    }

    // --- Vehicle selection mutual exclusion logic ---
    if (req.body.use_company_vehicle) {
      if (req.body.company_vehicle_id) {
        req.body.vehicle = null;
        req.body.vehicle_id = null;
      }
    } else {
      if (req.body.vehicle && Object.keys(req.body.vehicle).length) {
        req.body.company_vehicle_id = null;
      }
    }

    const companyId = req.body.company_id;

    // ---------------------------------------------------------
    // UNIQUE CHECKS BEFORE UPDATE
    // ---------------------------------------------------------

    // 1. Check Username
    if (req.body.username) {
      const usernameExists = await Driver.checkUsernameExistsForUpdate(
        req.body.username,
        companyId,
        driverId,
      );
      if (usernameExists) {
        return res.status(400).json({
          status: false,
          message: "Username Already Exists for another driver in this company",
        });
      }
    }

    // 2. Check Mobile
    const mobileNumber = req.body.mobile
      ? String(req.body.mobile).trim()
      : null;
    if (mobileNumber) {
      const mobileExists = await Driver.checkMobileNumberExistsForUpdate(
        mobileNumber,
        companyId,
        driverId,
      );
      if (mobileExists) {
        return res.status(400).json({
          status: false,
          message:
            "Mobile Number Already Exists for another driver in this company",
        });
      }
    }

    // ✅ 1. Update se PEHLE purana driver snapshot lein
    const existingDriver = await Driver.getById(driverId);
    if (!existingDriver) {
      return res.status(404).json({
        status: false,
        message: "Driver not found",
      });
    }

    // ✅ 2. Update driver in DB
    const driverData = cleanEmptyToNull(req.body);
    await Driver.update(driverId, driverData);

    // ✅ 3. Update ke BAAD naya driver snapshot lein
    const updatedDriver = await Driver.getById(driverId);

    // 🔥 4. COMPARE & SAVE DRIVER UPDATE AUDIT LOG
    const { previous, next } = buildDriverAuditDiff(
      existingDriver,
      updatedDriver,
    );

    if (next.length > 0) {
      try {
        await AuditModel.createAuditLog({
          type: "driver",
          operation: "update",
          previous,
          next,
          employee_id: req.user?.id || req.body.employee_id || null,
          booking_id: null,
          driver_id: Number(driverId),
          company_id: updatedDriver.company_id || companyId || 1,
        });
      } catch (auditErr) {
        console.error("❌ Driver Update Audit Error:", auditErr.message);
      }
    }

    res.status(200).json({
      status: true,
      message: "Driver updated successfully",
      driver: updatedDriver,
    });
  } catch (err) {
    console.error("❌ Error updating driver:", err);
    res.status(500).json({ status: false, error: err.message });
  }
};

// ---------------------------------------------------------
// DELETE DRIVER BY ID
// ---------------------------------------------------------
exports.delete = async (req, res) => {
  try {
    await Driver.delete(req.params.id);
    res.json({ status: true, message: "Driver deleted" });
  } catch (err) {
    if (err.code === "NOT_FOUND") {
      return res
        .status(404)
        .json({ status: false, message: "Driver not found" });
    }
    res.status(500).json({ status: false, error: err.message });
  }
};

// ---------------------------------------------------------
// GET DRIVERS BY COMPANY ID
// ---------------------------------------------------------
exports.getByCompany = async (req, res) => {
  try {
    const { company_id } = req.params;

    if (!company_id) {
      return res.status(400).json({
        status: false,
        message: "company_id is required",
      });
    }

    const drivers = await Driver.getByCompany(company_id);

    return res.json({
      status: true,
      count: drivers.length,
      drivers,
    });
  } catch (err) {
    console.error("Error:", err);
    return res.status(500).json({
      status: false,
      message: "Server error",
    });
  }
};

// ---------------------------------------------------------
// DRIVER LOGIN WITH LOCATION & ZONE
// ---------------------------------------------------------
exports.driverLogin = async (req, res) => {
  const { username, password, fcm_token, latitude, longitude, zone } = req.body;
  console.log(
    "🚀 INCOMING DRIVER LOGIN BODY:",
    JSON.stringify(req.body, null, 2),
  );
  try {
    const driver = await Driver.findDriverByUsername(username);
    if (!driver) {
      return res.status(404).json({ message: "Driver not found" });
    }
    if (!driver.active) {
      return res.status(401).json({ message: "Your account is inactive" });
    }
    const passwordMatch = await bcrypt.compare(password, driver.password);
    if (!passwordMatch) {
      return res.status(401).json({ message: "Invalid password" });
    }
    if (driver.session_status === "logged_in") {
      return res.status(400).json({ message: "Driver is already logged in" });
    }
    const token = jwt.sign({ driverId: driver.id }, process.env.JWT_SECRET, {
      expiresIn: "1d",
    });

    // 1. Session aur location update karein
    await Driver.updateDriverLoginStatus(driver.id, latitude, longitude, zone);

    // INSERT SHIFT HISTORY LOGIN
    await DriverShiftHistory.createLoginShift(driver.id, latitude, longitude);

    if (fcm_token) {
      await Driver.updateDriverFcmToken(driver.id, fcm_token);
    }

    // 2. Exact status sync karein (SinBin / Today's Future Booking / Available)
    // Ye automatically Busy/Available WebSockets bhi update kar dega
    const syncedDriver = await syncDriverState(driver.id);

    // 3. Available list socket ko notify karein (agar driver Available/SinBin mein hai)
    notifyDriverLogin(syncedDriver);

    // 4. Fresh driverInfo app response ke liye fetch karein
    const updatedDriver = await Driver.getLoginDriverById(driver.id);

    return res.status(200).json({
      message: "Login successful",
      driverInfo: updatedDriver,
      token: token,
    });
  } catch (error) {
    console.error("Login Error:", error);
    return res.status(500).json({ message: "An error occurred during login" });
  }
};

// ---------------------------------------------------------
// VERIFY DRIVER NTG TOKEN
// ---------------------------------------------------------
exports.verifyDriverToken = async (req, res) => {
  try {
    const { id, driver_access_token } = req.body;
    console.log(
      "🚀 INCOMING DRIVER VERIFY TOKEN BODY:",
      JSON.stringify(req.body, null, 2),
    );
    if (!id || !driver_access_token) {
      return res.status(400).json({
        status: false,
        message: "Driver_ID and Driver_Access_Token Are Required",
      });
    } // 1️⃣ Driver data fetch karna
    const query = `SELECT driver_access_token FROM drivers WHERE id = $1`;
    const result = await pool.query(query, [id]);
    if (result.rows.length === 0) {
      return res
        .status(404)
        .json({ status: false, message: "Driver not found" });
    }
    const storedToken = result.rows[0].driver_access_token;
    // 2️⃣ Null token check
    if (!storedToken) {
      return res
        .status(400)
        .json({ status: false, message: "Driver has no access token stored" });
    }
    // 3️⃣ Token comparison
    if (storedToken === driver_access_token) {
      return res
        .status(200)
        .json({ status: true, message: "Token verified successfully" });
    } else {
      return res.status(400).json({ status: false, message: "Invalid token" });
    }
  } catch (error) {
    console.error("Error verifying driver token:", error);
    return res
      .status(500)
      .json({ status: false, message: "Internal server error" });
  }
};

// ---------------------------------------------------------
// GET ALL DRIVERS BY DRIVER TYPE
// ---------------------------------------------------------
exports.getDriversByCommissionType = async (req, res) => {
  try {
    const { active, driver_type, company_id } = req.query;

    const data = await Driver.getAllDriverByCommissionType(
      active,
      driver_type,
      company_id,
    );

    return res.status(200).json({
      status: true,
      message: "Drivers fetched successfully",
      total: data.total,
      drivers: data.drivers,
    });
  } catch (error) {
    console.error("❌ Error fetching commission drivers:", error);
    return res.status(500).json({
      status: false,
      message: "Internal server error",
    });
  }
};

// ---------------------------------------------------------
// GET ALL DRIVERS BY SESSION STATUS
// ---------------------------------------------------------
exports.getBySessionStatus = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 100,
      session_status, // 👈 new param
      username,
      name,
      mobile,
      mot_expiry,
      mot2_expiry,
      insurance_expiry,
      licence_expiry,
      driver_end_date,
      vehicle_end_date,
      vehicle_type,
      subsidiary,
      active = true,
      company_id,
    } = req.query;

    const { total, drivers } = await Driver.getBySessionStatus({
      page: Number(page),
      limit: Math.min(1000, Number(limit)),
      session_status,
      username,
      name,
      mobile,
      mot_expiry,
      mot2_expiry,
      insurance_expiry,
      licence_expiry,
      driver_end_date,
      vehicle_end_date,
      vehicle_type,
      subsidiary,
      active,
      company_id,
    });

    res.json({
      status: true,
      page: Number(page),
      limit: Math.min(1000, Number(limit)),
      total,
      total_pages: Math.ceil(total / limit),
      count: drivers.length,
      drivers,
    });
  } catch (err) {
    console.error("Error fetching drivers by session:", err);
    res.status(500).json({
      status: false,
      message: "Server error",
    });
  }
};

// ---------------------------------------------------------
// DRIVER LOGOUT
// ---------------------------------------------------------
exports.driverLogout = async (req, res) => {
  const { id } = req.params;
  const { latitude, longitude } = req.body;

  if (!id) {
    return res.status(400).json({ message: "driverId is required" });
  }

  try {
    const driver = await Driver.getById(id);
    if (!driver) {
      return res.status(404).json({ message: "Driver not found" });
    }

    // UPDATE DRIVER STATUS
    await Driver.updateDriverLogoutStatus(id);

    // CLEAR FCM TOKEN
    await Driver.clearDriverFcmToken(id);

    // UPDATE SHIFT HISTORY LOGOUT
    await DriverShiftHistory.updateLogoutShift(id, latitude, longitude);

    // REMOVE FROM WS LOGIN SOCKET
    notifyDriverLogout(Number(id));

    // REMOVE FROM SOCKET IO LOGIN SOCKET
    // notifyDriverLogout(Number(id), io);

    return res.status(200).json({
      status: true,
      message: "Logout successful",
      driverId: id,
      session_status: "logged_out",
    });
  } catch (error) {
    console.error("Logout Error:", error);
    res.status(500).json({
      status: false,
      message: "An error occurred during logout",
    });
  }
};

// ---------------------------------------------------------
// DRIVER ON BREAK REQUEST
// ---------------------------------------------------------
exports.onBreakDriver = async (req, res) => {
  try {
    const { driver_id, on_break } = req.body;
    if (!driver_id) {
      return res.status(400).json({
        status: false,
        message: "Driver ID is Required",
      });
    }
    if (!on_break) {
      return res.status(400).json({
        status: false,
        message: "on_break is Required",
      });
    }
    console.log(
      "🚀 INCOMING DRIVER ON BREAK BODY:",
      JSON.stringify(req.body, null, 2),
    );
    const driver = await Driver.getById(driver_id);
    if (!driver) {
      return res.status(404).json({
        status: false,
        message: "Driver not found",
      });
    }
    if (on_break == true || on_break == "true") {
      console.log("DRIVER IS ON BREAK:", on_break);

      //Send Driver Break Notification to Web
      await notification.sendOnBreakDriverNotification(
        driver_id,
        driver.company_id,
      );

      return res.status(200).json({
        status: true,
        message: "Driver Is On Break",
        driver_id: driver_id,
        on_break: true,
      });
    }
    if (on_break == false || on_break == "false") {
      console.log("DRIVER BREAK IS END:", on_break);
      return res.status(200).json({
        status: true,
        message: "Driver Break End",
        driver_id: driver_id,
        on_break: false,
      });
    }
    return res.status(400).json({
      status: false,
      message: "Invalid options",
    });
  } catch (error) {
    console.error("❌ Error fetching commission drivers:", error);
    return res.status(500).json({
      status: false,
      message: "Internal server error",
    });
  }
};

// ---------------------------------------------------------
// DRIVER ON PANIC REQUEST
// ---------------------------------------------------------
exports.onPanicDriver = async (req, res) => {
  try {
    const { driver_id, panic } = req.body;
    if (!driver_id) {
      return res.status(400).json({
        status: false,
        message: "Driver ID is Required",
      });
    }
    if (!panic) {
      return res.status(400).json({
        status: false,
        message: "panic is Required",
      });
    }
    console.log(
      "🚀 INCOMING DRIVER IN PANIC BODY:",
      JSON.stringify(req.body, null, 2),
    );
    const driver = await Driver.getById(driver_id);
    if (!driver) {
      return res.status(404).json({
        status: false,
        message: "Driver not found",
      });
    }
    if (panic == true || panic == "true") {
      console.log("DRIVER PANIC BUTTON ACTIVE:", panic);
      await notification.sendPanicDriverNotification(
        driver_id,
        driver.company_id,
      );
      return res.status(200).json({
        status: true,
        message: "Driver Enable Panic",
        driver_id: driver_id,
        panic: true,
      });
    }
    if (panic == false || panic == "false") {
      console.log("DRIVER PANIC BUTTON DISABLE:", panic);
      return res.status(200).json({
        status: true,
        message: "Driver Disable Panic",
        driver_id: driver_id,
        panic: false,
      });
    }
    return res.status(400).json({
      status: false,
      message: "Invalid options",
    });
  } catch (error) {
    console.error("❌ Error panic button:", error);
    return res.status(500).json({
      status: false,
      message: "Internal server error",
    });
  }
};

// ---------------------------------------------------------
// GET LOGIN AND BUSY DRIVERS
// ---------------------------------------------------------
exports.getLoginDrivers = async (req, res) => {
  try {
    const { company_id, subsidiary_id } = req.query;
    const login_drivers = await Driver.getLoginDrivers(
      company_id,
      subsidiary_id,
    );
    const busy_drivers = await Driver.getBusyDrivers(company_id, subsidiary_id);

    res.status(200).json({
      status: true,
      login_drivers: login_drivers,
      busy_drivers: busy_drivers,
    });
  } catch (err) {
    console.error("Error fetching login drivers:", err);
    res.status(500).json({
      status: false,
      message: "Server error",
    });
  }
};

// ---------------------------------------------------------
// GET LOGIN DRIVER FOR TRACKING
// ---------------------------------------------------------
exports.getLoginDriverTracking = async (req, res) => {
  try {
    const { company_id } = req.query;
    const login_drivers = await Driver.getLoginDriverTracking(company_id);

    res.status(200).json({
      status: true,
      tracking_drivers: login_drivers,
    });
  } catch (err) {
    console.error("Error fetching login drivers:", err);
    res.status(500).json({
      status: false,
      message: "Server error",
    });
  }
};

// ---------------------------------------------------------
// GET DRIVERS WHERE BOOKING STATUS IS FOB
// ---------------------------------------------------------
exports.getFOBDrivers = async (req, res) => {
  try {
    const { company_id } = req.query;
    const busy_drivers = await Driver.getFOBDrivers(company_id);

    res.status(200).json({
      status: true,
      drivers: busy_drivers,
    });
  } catch (err) {
    console.error("Error fetching login drivers:", err);
    res.status(500).json({
      status: false,
      message: "Server error",
    });
  }
};

// ---------------------------------------------------------
// SEND BREAK STATUS TO DRIVERS
// ---------------------------------------------------------
exports.breakStatusDriver = async (req, res) => {
  try {
    const { driver_id, on_break, force_break } = req.body;
    if (!driver_id) {
      return res.status(400).json({
        status: false,
        message: "Driver ID is Required",
      });
    }
    if (on_break === undefined || on_break === null) {
      return res.status(400).json({
        status: false,
        message: "on_break is Required",
      });
    }
    console.log(
      "🚀 INCOMING DRIVER ON BREAK BODY:",
      JSON.stringify(req.body, null, 2),
    );
    const driver = await Driver.getById(driver_id);
    if (!driver) {
      return res.status(404).json({
        status: false,
        message: "Driver not found",
      });
    }

    if (
      (on_break === "accepted" || on_break === "Accepted") &&
      force_break == "disabled"
    ) {
      console.log("DRIVER BREAK STATUS:", on_break);

      // Driver Status Update
      await Driver.updateDriverStatus(
        driver_id,
        driver.booking_status,
        "On Break",
      );

      await notifyDriverBreakStatusWeb(driver_id);

      //Send Break Status Notification to Driver
      await notification.sendBreakStatusNotification(driver_id, "Accepted");

      return res.status(200).json({
        status: true,
        message: "Driver Break Has Been Accepted",
        driver_id: driver_id,
        driver_status: "On Break",
      });
    }

    if (
      (on_break === "accepted" || on_break === "Accepted") &&
      force_break == "enabled"
    ) {
      console.log("DRIVER BREAK STATUS:", on_break);

      // Driver Status Update
      await Driver.updateDriverStatus(
        driver_id,
        driver.booking_status,
        "On Break",
      );

      await notifyDriverBreakStatusWeb(driver_id);

      //Send Break Status Notification to Driver
      await notification.sendForcedBreakStatusNotification(
        driver_id,
        "Accepted",
      );

      return res.status(200).json({
        status: true,
        message: "Driver Forced To Take Break By Controller",
        driver_id: driver_id,
        driver_status: "On Break",
      });
    }
    if (on_break === "rejected" || on_break === "Rejected") {
      await Driver.updateDriverStatus(
        driver_id,
        driver.booking_status,
        "Available",
      );
      console.log("DRIVER BREAK IS END:", on_break);

      // Send Break False To Driver App Socket
      const driverSocket = breakDriverClients.get(driver_id);
      if (driverSocket && driverSocket.readyState === WebSocket.OPEN) {
        driverSocket.send(
          JSON.stringify({
            event: "BREAK_STATUS",
            data: {
              break: false,
            },
          }),
        );

        console.log("Break False Sent To Driver");
      }

      //Send Break Status Notification to Driver
      await notification.sendBreakStatusNotification(driver_id, "Rejected");

      return res.status(200).json({
        status: true,
        message: "Driver Break Has Been Rejected",
        driver_id: driver_id,
        driver_status: "Available",
      });
    }
    return res.status(400).json({
      status: false,
      message: "Invalid options",
    });
  } catch (error) {
    console.error("❌ Error fetching commission drivers:", error);
    return res.status(500).json({
      status: false,
      message: "Internal server error",
    });
  }
};

// ---------------------------------------------------------
// SEND PANIC STATUS TO DRIVERS
// ---------------------------------------------------------
exports.onPanicStatusDriver = async (req, res) => {
  try {
    const { driver_id } = req.params;
    if (!driver_id) {
      return res.status(400).json({
        status: false,
        message: "Driver ID is Required",
      });
    }
    // Driver Socket Find
    const driverSocket = panicDriverClients.get(driver_id);

    // Send False To Driver App
    if (driverSocket && driverSocket.readyState === WebSocket.OPEN) {
      driverSocket.send(
        JSON.stringify({
          event: "PANIC_STATUS",
          data: {
            panic: false,
          },
        }),
      );

      console.log("False Sent To Driver");
    }

    return res.status(200).json({
      status: true,
      message: "Driver Disable Panic",
      driver_id: driver_id,
      panic: false,
    });
  } catch (error) {
    console.error("❌ Error panic button:", error);
    return res.status(500).json({
      status: false,
      message: "Internal server error",
    });
  }
};

// ---------------------------------------------------------
// SEND END BREAK STATUS TO DASHBOARD
// ---------------------------------------------------------
exports.endBreakStatusDriver = async (req, res) => {
  try {
    console.log(
      "🚀 INCOMING DRIVER ADD BODY:",
      JSON.stringify(req.body, null, 2),
    );
    const { driver_id } = req.query?.driver_id ? req.query : req.body;
    const { force_end_break } = req.body;
    if (!driver_id) {
      return res.status(400).json({
        status: false,
        message: "Driver ID is Required",
      });
    }

    const driver = await Driver.getById(driver_id);
    if (!driver) {
      return res.status(404).json({
        status: false,
        message: "Driver not found",
      });
    }

    if (force_end_break === "enabled") {
      console.log("FORCE END BREAK ENABLED FOR DRIVER:", driver_id);
      //Send Break Status Notification to Driver
      await notification.sendForcedEndBreakStatusNotification(
        driver_id,
        "End Break",
      );
    }

    await Driver.updateDriverStatus(
      driver_id,
      driver.booking_status,
      "Available",
    );

    await notifyDriverBreakStatusWeb(driver_id);

    //Send Break Status Notification to Driver
    // await notification.sendBreakStatusNotification(driver_id, "Rejected");
    return res.status(200).json({
      status: true,
      message: "Driver Break Ended",
      driver_id: driver_id,
      driver_status: "Available",
    });
  } catch (error) {
    console.error("❌ Error fetching commission drivers:", error);
    return res.status(500).json({
      status: false,
      message: "Internal server error",
    });
  }
};

// ---------------------------------------------------------
// GET DRIVER EXPIRY DOCUMENTS
// ---------------------------------------------------------
exports.getDriverExpiryDocuments = async (req, res) => {
  try {
    const { company_id } = req.query;

    const drivers = await Driver.getDriverExpiryDocuments(company_id);

    return res.status(200).json({
      status: true,
      total: drivers.length,
      drivers,
    });
  } catch (err) {
    console.error("Driver Expiry Documents Error:", err);

    return res.status(500).json({
      status: false,
      message: err.message,
    });
  }
};

// ---------------------------------------------------------
// DRIVER INACTIVE
// ---------------------------------------------------------
exports.updateDriverInactive = async (req, res) => {
  const { id } = req.params;
  const { reason } = req.body;
  console.log("DRIVER REASON: ", reason);

  if (!id) {
    return res.status(400).json({ message: "driverId is required" });
  }

  try {
    const driver = await Driver.getById(id);
    if (!driver) {
      return res.status(404).json({ message: "Driver not found" });
    }

    // UPDATE DRIVER STATUS
    await Driver.updateDriverInactive(id);

    // CLEAR FCM TOKEN
    await Driver.clearDriverFcmToken(id);

    return res.status(200).json({
      status: true,
      message:
        "Your account has been deleted. Access to the Driver App is no longer available.",
      driverId: id,
    });
  } catch (error) {
    console.error("Logout Error:", error);
    res.status(500).json({
      status: false,
      message: "An error occurred during driver inactive",
    });
  }
};

// ---------------------------------------------------------
// GET COMPANY NUMBER BY COMPANY ID FROM COMPANY_CLIENTS TABLE
// ---------------------------------------------------------
exports.getCompanyNumberByCompanyId = async (req, res) => {
  try {
    const { company_id } = req.params;
    if (!company_id) {
      return res.status(400).json({
        status: false,
        message: "company_id is required",
      });
    }
    const companyNumber = await Driver.getCompanyNumberByCompanyId(company_id);
    return res.status(200).json({
      status: true,
      data: companyNumber,
    });
  } catch (error) {
    console.error("Error fetching company number:", error);
    return res.status(500).json({
      status: false,
      message: "An error occurred while fetching company number",
    });
  }
};

// ---------------------------------------------------------
// DRIVER FORCED LOGIN
// ---------------------------------------------------------
exports.driverForcedLogin = async (req, res) => {
  const { driverId, fcmToken } = req.body;
  console.log(
    "🚀 INCOMING DRIVER FORCED LOGIN BODY:",
    JSON.stringify(req.body, null, 2),
  );
  try {
    const driver = await Driver.getById(driverId);
    if (!driver) {
      return res.status(404).json({ message: "Driver not found" });
    }
    if (!driver.active) {
      return res.status(401).json({ message: "Your account is inactive" });
    }

    if (driver.session_status === "logged_in") {
      return res.status(400).json({ message: "Driver is already logged in" });
    }
    const token = jwt.sign({ driverId: driver.id }, process.env.JWT_SECRET, {
      expiresIn: "1d",
    });

    // 1. Session aur location update karein
    await Driver.updateDriverLoginStatus(driver.id, 0.0, 0.0, null);

    // Update FCM Token if provided
    if (fcmToken) {
      await Driver.updateDriverFcmToken(driver.id, fcmToken);
    }

    // INSERT SHIFT HISTORY LOGIN
    await DriverShiftHistory.createLoginShift(driver.id, 0.0, 0.0);

    // 2. Exact status sync karein (SinBin / Today's Future Booking / Available)
    const syncedDriver = await syncDriverState(driver.id);

    // 3. Available list socket ko notify karein
    notifyDriverLogin(syncedDriver);

    // 4. Fresh driverInfo app response ke liye fetch karein
    const updatedDriver = await Driver.getLoginDriverById(driver.id);

    const messages =
      "You have been forcibly logged in by the admin. Please contact support if you have any questions.";
    // Send Forced Login Notification to Driver
    await notification.sendForcedLoggedInNotification(driver.id, messages);

    return res.status(200).json({
      message: "Forced Login successful",
      driverInfo: updatedDriver,
      token: token,
    });
  } catch (error) {
    console.error("Forced Login Error:", error);
    return res
      .status(500)
      .json({ message: "An error occurred during forced login" });
  }
};

// ---------------------------------------------------------
// DRIVER FORCED LOGOUT
// ---------------------------------------------------------
exports.driverForcedLogout = async (req, res) => {
  const { driverId } = req.body;

  if (!driverId) {
    return res.status(400).json({ message: "driverId is required" });
  }

  try {
    const driver = await Driver.getById(driverId);
    if (!driver) {
      return res.status(404).json({ message: "Driver not found" });
    }

    //Check Active Booking
    const checkActiveBooking =
      await bookingModel.hasActiveBookingToday(driverId);

    if (checkActiveBooking.has_active === true) {
      return res
        .status(400)
        .json({
          message: "Driver Has Active Booking You Cannot Logged Out Driver",
        });
    }

    // Send Forced Logout Notification to Driver
    const messages = "You have been forcibly logged out by the Controller.";
    await notification.sendForcedLoggedOutNotification(driverId, messages);

    // UPDATE DRIVER STATUS
    await Driver.updateDriverLogoutStatus(driverId);

    // CLEAR FCM TOKEN
    await Driver.clearDriverFcmToken(driverId);

    // UPDATE SHIFT HISTORY LOGOUT
    await DriverShiftHistory.updateLogoutShift(driverId, 0.0, 0.0);

    // REMOVE FROM WS LOGIN SOCKET
    notifyDriverLogout(Number(driverId));

    // REMOVE FROM SOCKET IO LOGIN SOCKET
    // notifyDriverLogout(Number(driverId), io);

    return res.status(200).json({
      status: true,
      message: "Forced Logout successful",
      driverId: driverId,
      session_status: "logged_out",
    });
  } catch (error) {
    console.error("Forced Logout Error:", error);
    res.status(500).json({
      status: false,
      message: "An error occurred during forced logout",
    });
  }
};

// ---------------------------------------------------------
// DRIVER BIOMETRIC (FINGERPRINT / FACE ID) LOGIN WITH LOCATION & ZONE
// ---------------------------------------------------------
exports.driverBiometricLogin = async (req, res) => {
  const { driver_id, latitude, longitude, fcm_token, zone } = req.body;

  console.log(
    "🚀 INCOMING DRIVER BIOMETRIC LOGIN BODY:",
    JSON.stringify(req.body, null, 2),
  );

  try {
    // 1. Driver ko ID se find karein (Kyunki biometric success hone ke baad app ke paas driver_id ya stored token hoga)
    const driver = await Driver.getById(driver_id);

    if (!driver) {
      return res.status(404).json({ message: "Driver not found" });
    }

    if (!driver.active) {
      return res.status(401).json({ message: "Your account is inactive" });
    }

    // Check agar already logged in hai (optional: agar aap chahte hain ke biometric se direct session refresh ho jaye toh ye check hata bhi sakte hain)
    if (driver.session_status === "logged_in") {
      // Agar session already active hai, toh aap naya token return kar sakte hain ya login allow kar sakte hain
      console.log(
        "⚠️ Driver session already logged in, refreshing session via biometric...",
      );
    }

    // 2. Naya JWT Token Generate karein
    const token = jwt.sign({ driverId: driver.id }, process.env.JWT_SECRET, {
      expiresIn: "1d",
    });

    // 3. Database mein login status, location update karein
    await Driver.updateDriverLoginStatus(driver.id, latitude, longitude, zone);

    // 4. Shift history mein login entry insert karein
    await DriverShiftHistory.createLoginShift(driver.id, latitude, longitude);

    // 5. FCM Token update karein agar aya ho
    if (fcm_token) {
      await Driver.updateDriverFcmToken(driver.id, fcm_token);
    }

    // 6. Updated driver data fetch karein response aur socket ke liye
    const updatedDriver = await Driver.getLoginDriverById(driver.id);
    const updatedDriverSocket = await Driver.getById(driver.id);

    // 7. Socket Notification Trigger karein (Same as normal login)
    notifyDriverLogin(updatedDriverSocket);

    return res.status(200).json({
      message: "Biometric login successful",
      driverInfo: updatedDriver,
      token: token,
    });
  } catch (error) {
    console.error("Biometric Login Error:", error);
    return res
      .status(500)
      .json({ message: "An error occurred during biometric login" });
  }
};


// ---------------------------------------------------------
// GET DRIVERS BY ZONE FOR PLOT / ZONE TAB
// ---------------------------------------------------------
exports.getZonePlotDrivers = async (req, res) => {
  try {
    const { company_id, subsidiary_id, available_only } = req.query;

    if (!company_id) {
      return res.status(400).json({
        status: false,
        message: "company_id is required",
      });
    }

    const zones = await Driver.getZonePlotDrivers({
      company_id,
      subsidiary_id,
      available_only,
    });

    const totalDriversInZones = zones.reduce(
      (sum, z) => sum + z.driver_count,
      0
    );

    return res.status(200).json({
      status: true,
      total_zones: zones.length,
      total_drivers: totalDriversInZones,
      zones,
    });
  } catch (err) {
    console.error("❌ Error fetching zone plot drivers:", err);
    return res.status(500).json({
      status: false,
      message: "Server error",
    });
  }
};