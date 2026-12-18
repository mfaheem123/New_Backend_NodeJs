const express = require("express");
const morgan = require("morgan");
const logger = require("./utils/logger");
const cors = require("cors");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const upload = multer();
const paymentController = require("./controllers/paymentController");
const invoicePaymentController = require("./controllers/invoicePaymentController");
// const { globalRateLimiter } = require("./middlewares/rateLimiter");

// Routes
const addressRoutes = require("./routes/addressRoutes");
const locationRoutes = require("./routes/locationRoutes");
const locationTypeRoutes = require("./routes/locationTypeRoutes");
const subsidiariesRoutes = require("./routes/subsidiaryRoutes");
const roleRoutes = require("./routes/roleRoutes");
const employeeRoutes = require("./routes/employeesRoutes");
const zoneRoutes = require("./routes/zoneRoutes");
const localizationRoutes = require("./routes/localizationRoutes");
const searchRoutes = require("./routes/searchRoutes");
const vehicleTypeRoutes = require("./routes/vehicleTypeRoutes");
const locationTypeZoneRoutes = require("./routes/locationType-ZoneRoutes");
const companyVehicleRoutes = require("./routes/companyVehicleRoutes");
const accountRoutes = require("./routes/accountRoutes");
const escortRoutes = require("./routes/escortRoutes");
const driverRoutes = require("./routes/driverRoutes");
const customerRoutes = require("./routes/customerRoutes");
const getVehicleAndCompanyDataRoutes = require("./routes/getVehicleAndCompanyDataRoutes");
const fareConfigurationRoutes = require("./routes/fareConfigurationRoutes");
const { loadLocationTypes } = require("./utils/locationTypeCache");
const combinedRoutes = require("./routes/combinedVehicleTypeAccountRoutes");
const combinedVehicleLocationTypesRoutes = require("./routes/combinedFixedFareListRoutes");
const fixedFareRoutes = require("./routes/fixedFareRoutes");
const combinedZonesVehicleTypesRoutes = require("./routes/combinedPlotFareListRoutes");
const plotFareRoutes = require("./routes/plotFareRoutes");
const fareByVehicleRoutes = require("./routes/fareByVehicleRoutes");
const airportRoutes = require("./routes/airportRoutes");
const fareIncrementRoutes = require("./routes/fareIncrementRoutes");
const surchargeRoutes = require("./routes/surchargeRoutes");
const fareMeterRoutes = require("./routes/fareMeterRoutes");
const enumerationsRoutes = require("./routes/enumerationsRoutes");
const employeeExtensionRoutes = require("./routes/employeeExtensionsRoutes");
const bookingRoutes = require("./routes/bookingRoutes");
const callEventRoutes = require("./routes/callEventRoutes");
const templateRoutes = require("./routes/templateRoutes");
const fareRoutes = require("./routes/fareRoutes");
const driverAppFeaturesRoutes = require("./routes/driverAppFeaturesRoutes");
const cliRoutes = require("./routes/cliRoutes");
const accountInvoiceBookingRoutes = require("./routes/accountInvoiceBookingRoutes");
const accountInvoiceRoutes = require("./routes/accountInvoiceRoutes");
const documentNumberRoutes = require("./routes/documentNumberRoutes");
const driverCommissionRoutes = require("./routes/driverCommissionRoutes");
const ivrRoutes = require("./routes/ivrRoutes");
const smsRoutes = require("./routes/smsRoutes");
const fareMeterDetailsRoutes = require("./routes/fareMeterDetailsRoutes");
const driverRentRoutes = require("./routes/driverRentRoutes");
const lostPropertyRoutes = require("./routes/lostPropertyRoutes");
const authorizationRoutes = require("./routes/authorizationRoutes");
const driverShiftRoutes = require("./routes/driverShiftHistoryRoutes");
const EmployeeShiftRoutes = require("./routes/employeeShiftHistoryRoutes");
const complaintRoutes = require("./routes/complaintRoutes");
const customerInvoiceRoutes = require("./routes/customerInvoiceRoutes");
const companyConfigurationRoutes = require("./routes/companyConfigurationRoutes");
const clinetSubscriptionsRoutes = require("./routes/clinetSubscriptionsRoutes");
const recordingRoutes = require("./routes/callRecordingRoutes");
const driverSinBinRoutes = require("./routes/driverSinbinRoutes");
const fareConfigurationMileageRoutes = require("./routes/fareConfigurationMileageRoutes");
const driverAttributeRoutes = require("./routes/driverAttributeRoutes");
const chatRoutes = require("./routes/chatRoutes");
const emailRoutes = require("./routes/emailRoutes");
const matrixRoutes = require("./routes/matrixRoutes");
const driverCommissionPayRoutes = require("./routes/driverCommissionPayRoutes");
const auditRoutes = require("./routes/auditRoutes");
const searchCustomerAccountDriverRoutes = require("./routes/searchCustomerAccountDriverRoutes");
const paymentRoutes = require("./routes/paymentRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const invoicePaymentRoutes = require("./routes/invoicePaymentRoutes");

const app = express();

// ✅ CORS configuration
app.use(
  cors({
    origin: "*",
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);
app.options("*", cors());

app.use((req, res, next) => {
  res.setHeader("Connection", "keep-alive");
  next();
});

// ✅ Ensure uploads folder exists
const uploadDir = path.join(__dirname, "uploads");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir);
}

// ✅ Serve uploads folder publicly
// app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));
app.use("/uploads", express.static(path.join(__dirname, "..", "uploads")));
console.log("Serving uploads from:", path.join(__dirname, "..", "uploads"));

// ✅ Stripe Webhook Route (MUST be before express.json() so req.body stays raw Buffer)
app.post(
  "/webhook/stripe/:companyId",
  express.raw({ type: "application/json" }),
  paymentController.handleStripeWebhook,
);

app.post(
  "/webhook/stripe/invoice/:companyId",
  express.raw({ type: "application/json" }),
  invoicePaymentController.handleInvoiceStripeWebhook,
);

// ✅ Increase JSON and URL-encoded body size limits (Fixes "PayloadTooLargeError")
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

// ✅ Load cached location types at startup
loadLocationTypes();

// ✅ Allow form-data for all routes EXCEPT those that handle file uploads
const skipFileUploadRoutes = [
  "/webhook/stripe",
  "/api/vehicle-type",
  "/api/company-vehicles",
  "/api/escorts",
  "/api/subsidiaries",
  "/api/drivers",
  "/api/faresconfiguration",
  "/api/employees",
  "/api/drivers-app",
  "/api/customers",
  "/api/call-recordings",
];

app.use((req, res, next) => {
  if (skipFileUploadRoutes.some((r) => req.originalUrl.startsWith(r))) {
    return next(); // let multer handle it later
  }
  upload.none()(req, res, next); // parse non-file form-data
});

// ✅ Logging
app.use(
  morgan(":method :url :status :response-time ms", { stream: logger.stream }),
);

//Global Rate Limiter
// app.use(globalRateLimiter);

// ✅ API Routes
app.use("/api/addresses", addressRoutes);
app.use("/api/location-types", locationTypeRoutes);
app.use("/api/locations", locationRoutes);
app.use("/api/subsidiaries", subsidiariesRoutes);
app.use("/api/roles", roleRoutes);
app.use("/api/employees", employeeRoutes);
app.use("/api/zones", zoneRoutes);
app.use("/api/localizations", localizationRoutes);
app.use("/api/services", searchRoutes);
app.use("/api/vehicle-type", vehicleTypeRoutes);
app.use("/api/locationtype", locationTypeZoneRoutes);
app.use("/api/company-vehicles", companyVehicleRoutes);
app.use("/api/accounts", accountRoutes);
app.use("/api/escorts", escortRoutes);
app.use("/api/drivers", driverRoutes);
app.use("/api/customers", customerRoutes);
app.use("/api/driver-combine", getVehicleAndCompanyDataRoutes);
app.use("/api/faresconfiguration", fareConfigurationRoutes);
app.use("/api/combined", combinedRoutes);
app.use("/api/fixedfares", fixedFareRoutes);
app.use("/api/combined", combinedVehicleLocationTypesRoutes);
app.use("/api/plotfares", plotFareRoutes);
app.use("/api/combined", combinedZonesVehicleTypesRoutes);
app.use("/api/farebyvehicle", fareByVehicleRoutes);
app.use("/api/airports", airportRoutes);
app.use("/api/fareincrement", fareIncrementRoutes);
app.use("/api/surcharges", surchargeRoutes);
app.use("/api/faremeter", fareMeterRoutes);
app.use("/api/enumerations", enumerationsRoutes);
app.use("/api/employeeextension", employeeExtensionRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api/calls", callEventRoutes);
app.use("/api/templates", templateRoutes);
app.use("/api/fares", fareRoutes);
app.use("/api/drivers-app", driverAppFeaturesRoutes);
app.use("/api/cli", cliRoutes);
app.use("/api/account_invoice", accountInvoiceBookingRoutes);
app.use("/api/account_invoice", accountInvoiceRoutes);
app.use("/api/document", documentNumberRoutes);
app.use("/api/driver_commission", driverCommissionRoutes);
app.use("/api/ivr", ivrRoutes);
app.use("/api/sms", smsRoutes);
app.use("/api/fare-meter", fareMeterDetailsRoutes);
app.use("/api/driver_rent", driverRentRoutes);
app.use("/api/lost-property", lostPropertyRoutes);
app.use("/api/authorizations", authorizationRoutes);
app.use("/api/driver_shift_history", driverShiftRoutes);
app.use("/api/employee_shift_history", EmployeeShiftRoutes);
app.use("/api/complaint", complaintRoutes);
app.use("/api/customer-invoice", customerInvoiceRoutes);
app.use("/api/company-configuration", companyConfigurationRoutes);
app.use("/api/client-subscriptions", clinetSubscriptionsRoutes);
app.use("/api/call-recordings", recordingRoutes);
app.use("/api/sinbin", driverSinBinRoutes);
app.use("/api/fare-configuration-mileage", fareConfigurationMileageRoutes);
app.use("/api/driver-attributes", driverAttributeRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/emails", emailRoutes);
app.use("/api/driver-zones", matrixRoutes);
app.use("/api/driver-pay", driverCommissionPayRoutes);
app.use("/api/audits", auditRoutes);
app.use("/api/sms-email", searchCustomerAccountDriverRoutes);
app.use("/api/service", paymentRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/invoice-payments", invoicePaymentRoutes);

// ✅ Print all routes in console (for debugging)
function printRoutes(stack, prefix = "") {
  stack.forEach((r) => {
    if (r.route && r.route.path) {
      const methods = Object.keys(r.route.methods).join(", ").toUpperCase();
      console.log(`${methods} ${prefix}${r.route.path}`);
    } else if (r.name === "router" && r.handle.stack) {
      printRoutes(
        r.handle.stack,
        prefix +
        r.regexp.source.replace("^\\", "").replace("\\/?(?=\\/|$)", ""),
      );
    }
  });
}
printRoutes(app._router.stack);

// ✅ Global Error Handler
app.use((err, req, res, next) => {
  if (err.type === "entity.too.large") {
    logger.error({
      message: "Request payload too large",
      route: req.originalUrl,
      method: req.method,
      status: 413,
    });
    return res.status(413).json({ error: "Request payload too large" });
  }

  logger.error({
    message: err.message,
    stack: err.stack,
    route: req.originalUrl,
    method: req.method,
    status: err.status || 500,
  });

  res.status(err.status || 500).json({
    error: err.message || "Internal Server Error",
  });
});

module.exports = app;
