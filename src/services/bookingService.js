// const {
//   pool,
//   insertBookingRow,
//   updateBooking,
//   findBookingById,
//   findBookingsById,
//   getBookingDriverCustomerById,
//   findBookingPairById,
// } = require("../models/bookingModel");
// const {
//   sendBookingNotification,
//   sendFOBBookingNotification,
//   sendAppBookingNotification,
//   sendWebBookingNotification,
//   sendFutureBookingNotification,
//   sendBookingUpdateNotification,
// } = require("./notificationService");
// const { sendBookingSMS } = require("../utils/sendBookingSMS");
// const { calculateSingleFare } = require("../controllers/fareController");
// const driverAppFeatureModel = require("../models/driverAppFeaturesModel");
// const { sendSMSWithTemplate } = require("../services/smsService");
// const { sendEmailWithTemplate } = require("../services/emailService");
// const AuditModel = require("../models/auditModel");

// const DEFAULT_EMPLOYEE_ID = 82;

// // Helper Function: Upsert Customer safely handling Mobile & Email Conflicts
// async function upsertCustomer(poolClient, payload) {
//   const c = payload.customer?.[0] || payload.customer || payload;

//   const name = c.name || payload.name || null;
//   const email = c.email || payload.email || null;
//   const mobile = c.mobile || payload.mobile || null;
//   const telephone = c.telephone || payload.telephone || null;
//   const companyId = c.company_id || payload.company_id || 1;

//   if (!mobile && !email) {
//     return payload.customer_id || null;
//   }

//   // 1. Pehle Check karein ke Mobile ya Email se koi customer exist karta hai ya nahi
//   const checkQuery = `
//     SELECT id FROM public.customers 
//     WHERE company_id = $1 AND (
//       (mobile IS NOT NULL AND mobile = $2) OR 
//       (email IS NOT NULL AND email = $3)
//     )
//     LIMIT 1;
//   `;
//   const existing = await poolClient.query(checkQuery, [
//     companyId,
//     mobile,
//     email,
//   ]);

//   if (existing.rows.length > 0) {
//     // 2. Agar Customer mil gaya to usko UPDATE karein
//     const existingId = existing.rows[0].id;
//     const updateQuery = `
//       UPDATE public.customers
//       SET 
//         name = COALESCE($1, name),
//         email = COALESCE($2, email),
//         mobile = COALESCE($3, mobile),
//         telephone = COALESCE($4, telephone)
//       WHERE id = $5
//       RETURNING id;
//     `;
//     const updatedRes = await poolClient.query(updateQuery, [
//       name,
//       email,
//       mobile,
//       telephone,
//       existingId,
//     ]);
//     return updatedRes.rows[0].id;
//   } else {
//     // 3. Agar Naya Customer hai to INSERT karein
//     const insertQuery = `
//       INSERT INTO public.customers (name, email, mobile, telephone, blacklist, company_id)
//       VALUES ($1, $2, $3, $4, false, $5)
//       RETURNING id;
//     `;
//     const insertedRes = await poolClient.query(insertQuery, [
//       name,
//       email,
//       mobile,
//       telephone,
//       companyId,
//     ]);
//     return insertedRes.rows[0].id;
//   }
// }

// //Helper Function: Build Email Data for Booking Confirmation
// function buildEmailData(clean) {
//   // Date aur Time ko merge karke {{datetime}} ke liye prepare karein
//   const pickupDate = clean.pickup_date || "";
//   const pickupTime = clean.pickup_time || "";
//   const formattedDateTime =
//     pickupDate && pickupTime
//       ? `${pickupDate} ${pickupTime}`
//       : pickupDate || pickupTime || "";

//   // Child seat formatting (Array to string conversion)
//   let childSeatStr = "";
//   if (Array.isArray(clean.child_seat) && clean.child_seat.length > 0) {
//     childSeatStr = clean.child_seat.join(", ");
//   } else if (typeof clean.child_seat === "string") {
//     childSeatStr = clean.child_seat;
//   }

//   return {
//     reference_number: clean.reference_number || "",
//     customer: clean.customer?.name || clean.name || "Customer",
//     customer_email: clean.customer?.email || clean.email || "",
//     customer_mobile: clean.customer?.mobile || clean.mobile || "",
//     customer_telephone: clean.customer?.telephone || clean.telephone || "",

//     // Carrier & Booking Details
//     passengers: clean.passengers ?? "",
//     luggages: clean.luggages ?? "",
//     vehicle_type: clean.vehicle_type?.name || "",
//     special_instructions: clean.special_instructions || "",
//     child_seat: childSeatStr || "None",
//     flight_number: clean.flight_number || "N/A",

//     // Date / Time
//     datetime: formattedDateTime,
//     date: pickupDate,
//     time: pickupTime,

//     // Journey
//     pickup: clean.pickup || "",
//     dropoff: clean.dropoff || "",
//     from: clean.pickup || "",
//     to: clean.dropoff || "",
//     pickup_door_number: clean.pickup_door_number || "",
//     dropoff_door_number: clean.dropoff_door_number || "",

//     // Pricing
//     fares: clean.fares || clean.total_charges || "0.00",
//     total_charges: clean.total_charges || "0.00",
//     payment_type: clean.payment_type?.name || "Cash",

//     // Subsidiary / Company Info
//     company_name: clean.subsidiary?.name || "",
//     company_telephone: clean.subsidiary?.telephone_number || "",
//     company_email: clean.subsidiary?.email || "", // Agar database se email aa rahi ho
//   };
// }

// //Helper Function: Paerse JSON Fields in Booking Object
// const parseJSONFields = (row) => {
//   if (!row) return row;

//   const jsonFields = [
//     "viapoints",
//     "restricted_drivers",
//     "notes",
//     "child_seat",
//     "skipped_bookings",
//     "driver_attributes",
//   ];

//   const parsed = { ...row };

//   jsonFields.forEach((field) => {
//     if (parsed[field] && typeof parsed[field] === "string") {
//       try {
//         parsed[field] = JSON.parse(parsed[field]);
//       } catch {
//         parsed[field] = [];
//       }
//     }
//   });

//   return parsed;
// };

// // Helper Function: Safely convert value to nullable integer
// function toNullableInt(value) {
//   if (
//     value === undefined ||
//     value === null ||
//     value === "" ||
//     value === "null"
//   ) {
//     return null;
//   }
//   return Number(value);
// }

// // Helper Function: Safely convert value to nullable float
// function toNullableFloat(value) {
//   if (
//     value === undefined ||
//     value === null ||
//     value === "" ||
//     value === "null"
//   ) {
//     return null;
//   }
//   return parseFloat(value);
// }

// // Helper Function: Determine if Booking Update Notification should be skipped
// function shouldSkipUpdateNotification(bookingClean, payload) {
//   const statusId = Number(
//     payload?.booking_status_id ?? bookingClean?.booking_status_id,
//   );
//   const fobRaw = payload?.fob !== undefined ? payload.fob : bookingClean?.fob;
//   const isFobTrue = fobRaw === true || fobRaw === "true";

//   return statusId === 15 && isFobTrue;
// }

// // Helper Function: Resolve Fare Meter Status based on Driver Features
// async function resolveDriverFareMeter(driverId, companyId, currentFareMeter) {
//   if (!driverId) return currentFareMeter;

//   const driverFeatures = await driverAppFeatureModel.getByDriverId(
//     driverId,
//     companyId,
//   );

//   if (driverFeatures && driverFeatures.fare_meter !== undefined) {
//     return Boolean(driverFeatures.fare_meter);
//   }

//   // Agar feature record na mile to existing/default behavior ke mutabiq true ya currentFareMeter rakhein
//   return currentFareMeter !== undefined ? Boolean(currentFareMeter) : true;
// }

// // ---------------------------------------------------------
// // DYNAMIC REFERENCE NUMBER GENERATOR FROM DOCUMENT_NUMBERS TABLE
// // ---------------------------------------------------------
// async function genRef(poolClient, companyId, subsidiaryId) {
//   try {
//     const compId = companyId || 1;
//     const subId = subsidiaryId;

//     if (!subId) {
//       console.warn(
//         "⚠️ subsidiary_id missing for document number generation, falling back to random.",
//       );
//       return await fallbackRandomRef();
//     }

//     // 1. Fetch and lock the document number row for this company & subsidiary
//     const selectQuery = `
//       SELECT prefix, end_number, increment_value 
//       FROM public.document_numbers 
//       WHERE company_id = $1 
//         AND subsidiary_id = $2 
//         AND document_table = 'booking'
//       FOR UPDATE;
//     `;

//     const docRes = await poolClient.query(selectQuery, [compId, subId]);

//     if (docRes.rows.length === 0) {
//       console.warn(
//         `⚠️ No document number config found for subsidiary_id: ${subId}, company_id: ${compId}. Falling back.`,
//       );
//       return await fallbackRandomRef();
//     }

//     const { prefix, end_number, increment_value } = docRes.rows[0];
//     const currentNumber = end_number;
//     const nextNumber = currentNumber + increment_value;

//     // 2. Update end_number to the next value in document_numbers table
//     const updateQuery = `
//       UPDATE public.document_numbers 
//       SET end_number = $1, updated_at = NOW()
//       WHERE company_id = $2 
//         AND subsidiary_id = $3 
//         AND document_table = 'booking';
//     `;

//     await poolClient.query(updateQuery, [nextNumber, compId, subId]);

//     // 3. Return combined reference number (e.g., "NTG11111")
//     return `${prefix}${currentNumber}`;
//   } catch (err) {
//     console.error("❌ Error generating document reference number:", err);
//     throw err;
//   }
// }

// // ---------------------------------------------------------
// // FALLBACK RANDOM REFERENCE NUMBER GENERATOR IF CONFIG MISSING
// // ---------------------------------------------------------
// async function fallbackRandomRef() {
//   let ref;
//   let exists = true;
//   while (exists) {
//     const digits = Math.floor(10000 + Math.random() * 90000).toString();
//     ref = "NTG" + digits;
//     const checkQuery = `SELECT reference_number FROM bookings WHERE reference_number = $1 LIMIT 1`;
//     const result = await pool.query(checkQuery, [ref]);
//     if (result.rows.length === 0) exists = false;
//   }
//   return ref;
// }

// // ---------------------------------------------------------
// // NORMALIZE BOOKING PAYLOAD
// // ---------------------------------------------------------
// async function normalizeBookingPayload(poolClient, src) {
//   const b = { ...src };

//   const jsonFields = [
//     "viapoints",
//     "restricted_drivers",
//     "child_seat",
//     "notes",
//     "skipped_bookings",
//     "driver_attributes",
//   ];

//   for (const f of jsonFields) {
//     if (b[f] !== undefined && b[f] !== null) {
//       b[f] = typeof b[f] === "string" ? b[f] : JSON.stringify(b[f]);
//     } else {
//       b[f] = "[]";
//     }
//   }

//   // Integer fields
//   const intFields = [
//     "journey_type_id",
//     "account_id",
//     "vehicle_type_id",
//     "vehicle_id",
//     "driver_id",
//     "passengers",
//     "luggages",
//     "hand_luggages",
//     "payment_type_id",
//     "subsidiary_id",
//     "booking_status_id",
//     "booking_type_id",
//     "employee_id",
//     "department",
//     "escort_id",
//     "multi_booking_id",
//     "associated_booking",
//     "company_id",
//   ];

//   intFields.forEach((field) => {
//     if (b[field] !== undefined) {
//       b[field] = toNullableInt(b[field]);
//     }
//   });

//   // Float fields
//   const floatFields = [
//     "fares",
//     "total_charges",
//     "company_price",
//     "parking_charges",
//     "waiting_charges",
//     "extra_drop_charges",
//     "credit_card_charges",
//     "congestion_charges",
//     "miles",
//     "pickup_latitude",
//     "pickup_longitude",
//     "dropoff_latitude",
//     "dropoff_longitude",
//   ];

//   floatFields.forEach((field) => {
//     if (b[field] !== undefined) {
//       b[field] = toNullableFloat(b[field]);
//     }
//   });

//   b.quotation = b.quotation || false;
//   b.quoted = b.quoted || false;
//   b.commission = b.commission === undefined ? true : !!b.commission;
//   b.on_route = false;
//   b.employee_id = b.employee_id || DEFAULT_EMPLOYEE_ID;

//   // 🔥 Generate Reference Number from document_numbers table using transaction client
//   if (!b.reference_number) {
//     b.reference_number = await genRef(
//       poolClient,
//       b.company_id,
//       b.subsidiary_id,
//     );
//   }
//   if (b.total_charges === undefined || b.total_charges === null) {
//     b.total_charges = b.fares ?? 0;
//   }

//   if (b.emailFlag !== undefined) {
//     b.emailflag = b.emailFlag;
//     delete b.emailFlag;
//   }

//   return b;
// }

// // ---------------------------------------------------------
// // INSERT BOOKING ROW
// // ---------------------------------------------------------
// async function createBookingRow(pool, bookingObj) {
//   // List of allowed DB columns
//   const allowed = [
//     "reference_number",
//     "subsidiary_id",
//     "booking_type_id",
//     "booking_status_id",
//     "journey_type_id",
//     "account_id",
//     "customer_id",
//     "employee_id",
//     "pickup",
//     "dropoff",
//     "pickup_date",
//     "pickup_time",
//     "dropoff_date",
//     "dropoff_time",
//     "pickup_door_number",
//     "dropoff_door_number",
//     "pickup_plot",
//     "dropoff_plot",
//     "pickup_location_type_id",
//     "dropoff_location_type_id",
//     "pickup_latitude",
//     "pickup_longitude",
//     "dropoff_latitude",
//     "dropoff_longitude",
//     "viapoints",
//     "restricted_drivers",
//     "flight_number",
//     "arriving_from",
//     "vehicle_type_id",
//     "vehicle_id",
//     "driver_id",
//     "passengers",
//     "luggages",
//     "hand_luggages",
//     "child_seat",
//     "name",
//     "email",
//     "mobile",
//     "telephone",
//     "lead_time",
//     "notes",
//     "special_instructions",
//     "payment_type_id",
//     "company_price",
//     "fares",
//     "total_charges",
//     "parking_charges",
//     "waiting_charges",
//     "extra_drop_charges",
//     "credit_card_charges",
//     "congestion_charges",
//     "miles",
//     "meet_and_greet",
//     "department",
//     "escort_id",
//     "order_number",
//     "booked_by",
//     "add_return_fare",
//     "fare_meter_status",
//     "fare_meter",
//     "quotation",
//     "quoted",
//     "dispatch",
//     "dispatch_as",
//     "sms",
//     "emailflag",
//     "trash",
//     "hidden",
//     "multi_booking_id",
//     "associated_booking",
//     "invoice_status",
//     "commission_status",
//     "commission",
//     "skipped_bookings",
//     "permanent",
//     "toggle_driver_text",
//     "toggle_passenger_text",
//     "cancelled_reason",
//     "booking_source",
//     "on_route",
//     "arrived",
//     "passenger_on_board",
//     "completed",
//     "controller_completed",
//     "driver_waiting_time",
//     "dispatched_at",
//     "booked_at",
//     "stripe_customer_id",
//     "stripe_payment_id",
//     "invoice_number",
//     "initial_subsidiary_id",
//     "eta",
//     "company_id",
//     "driver_attributes",
//   ];

//   // 🔥 FIX: Properly DEFINE row before using it
//   const row = {};
//   for (const k of allowed) {
//     if (
//       Object.prototype.hasOwnProperty.call(bookingObj, k) &&
//       bookingObj[k] !== undefined
//     ) {
//       row[k] = bookingObj[k];
//     }
//   }

//   // defaults
//   if (!row.booked_at) row.booked_at = new Date();
//   if (row.multi_booking_id === undefined) row.multi_booking_id = 0;

//   // INSERT
//   console.log("INSERTING EMPLOYEE ID BEFORE:", row.employee_id);
//   const inserted = await insertBookingRow(pool, row);
//   console.log("INSERTING EMPLOYEE ID AFTER:", row.employee_id);

//   // 🔥 SAFE AUDIT LOG CREATION
//   try {
//     await AuditModel.createAuditLog({
//       type: "booking",
//       operation: "activity",
//       previous: [],
//       next: ["booking created"],
//       // Agar employee_id invalid ya foreign key error de, toh ise safe rakhein
//       employee_id: inserted.employee_id ? Number(inserted.employee_id) : null,
//       booking_id: inserted.id,
//       driver_id: inserted.driver_id ? Number(inserted.driver_id) : null,
//       company_id: inserted.company_id ? Number(inserted.company_id) : 1,
//     });
//     console.log("✅ Audit Log Created for Booking ID:", inserted.id);
//   } catch (auditErr) {
//     console.error("❌ Audit Log Error on Create (Ignored):", auditErr.message);
//   }

//   return inserted;
// }

// // ---------------------------------------------------------
// // CREATE SIMPLE BOOKING
// // ---------------------------------------------------------
// async function createSimpleBooking(payload) {
//   try {
//     await pool.query("BEGIN");

//     let customerId = payload.customer_id || null;

//     // 🔥 Customer Upsert Logic (Insert if new, Update details if mobile exists)
//     if (!customerId) {
//       customerId = await upsertCustomer(pool, payload);
//     }
//     if (payload.driver_id) {
//       const driverFeatures = await driverAppFeatureModel.getByDriverId(
//         payload.driver_id,
//         payload.company_id,
//       );

//       if (driverFeatures) {
//         payload.fare_meter = !!driverFeatures.fare_meter;
//       } else {
//         // Agar record hi nahi mila to default true rakh do
//         payload.fare_meter = true;
//       }
//     }
//     const normalized = await normalizeBookingPayload(pool, payload);
//     if (customerId) normalized.customer_id = customerId;

//     // Set dispatched_at here if driver exists to keep DB operations inside transaction
//     if (normalized.driver_id) {
//       normalized.dispatched_at = new Date();

//       // Update Booking Status ID 1(Waiting) to 2(Pending) if driver is assigned
//       normalized.booking_status_id = 2; // Pending
//     }

//     const inserted = await createBookingRow(pool, normalized);
//     console.log("BOOKING INSERTED", inserted.id);

//     // Commit database state FIRST
//     await pool.query("COMMIT");
//     console.log("BOOKING COMMITTED", inserted.id);

//     // READ & SEND DATA AFTER COMMIT (DB is now consistent)
//     const enriched = await getBookingDriverCustomerById(inserted.id);

//     if (!enriched) {
//       throw new Error(
//         `Booking ${inserted.id} committed, but post-commit fetch returned null`,
//       );
//     }

//     const clean = parseJSONFields(enriched);

//     console.log("BOOKING DATA FOR SENDING SMS: ", clean);

//     // Run notifications asynchronously after commit WITH EMAIL SUPPORT
//     try {
//       // 1. SEND SMS
//       await sendBookingSMS(clean);

//       // 📧 2. SEND EMAIL (Check: emailflag is true and email present)
//       if (clean.emailflag && (clean.email || clean.customer?.email)) {
//         const recipientEmail = clean.email || clean.customer?.email;
//         const templateData = buildEmailData(clean);

//         console.log("📩 Sending Confirmation Email to:", recipientEmail);

//         await sendEmailWithTemplate({
//           subsidiaryId: clean.subsidiary_id || payload?.subsidiary_id || null, // 👈 Subsidiary ID
//           company_id: clean.company_id || payload?.company_id || 1, // 👈 Company ID (Fallback)
//           template_id: 9, // Booking Confirmation Email Template ID (DB se)
//           to: recipientEmail,
//           data: templateData,
//         });
//       }

//       // 3. SEND NOTIFICATION TO DRIVER
//       if (clean.driver_id) {
//         await sendBookingNotification(clean.driver_id, clean);
//         //Create Booking Audit Log for Driver Assignment
//         try {
//           await AuditModel.createAuditLog({
//             type: "booking",
//             operation: "activity",
//             previous: [],
//             next: ["booking dispatch"],
//             employee_id: clean.employee_id || null, // Request user ya existing employee id
//             booking_id: clean.id,
//             driver_id: clean.driver_id || null,
//             company_id: payload.company_id || 1,
//           });
//         } catch (auditErr) {
//           console.error("❌ Audit Log Error on Status Update:", auditErr);
//         }
//       }

//       // 4. SEND NOTIFICATION TO WEB IF BOOKING SOURCE IS APP
//       if (clean.booking_source === "app") {
//         await sendAppBookingNotification(clean, payload.company_id);
//       }

//       // 5. SEND NOTIFICATION TO WEB IF BOOKING SOURCE IS WEB
//       if (clean.booking_source === "web") {
//         await sendWebBookingNotification(clean, payload.company_id);
//       }
//     } catch (notifErr) {
//       console.error(
//         "NOTIFICATION / SMS / EMAIL ERROR (Booking saved):",
//         notifErr,
//       );
//     }

//     return { bookings: [clean] };
//   } catch (err) {
//     console.error("ROLLBACK ERROR", err);
//     await pool.query("ROLLBACK");
//     throw err;
//   }
// }

// // ---------------------------------------------------------
// // RETURN WAY BOOKING (Journey Type = 3)
// // ---------------------------------------------------------
// async function createReturnWayBooking(payload) {
//   try {
//     await pool.query("BEGIN");

//     /* ---------------- CUSTOMER ---------------- */
//     let customerId = payload.customer_id || null;

//     // 🔥 Customer Upsert Logic (Insert if new, Update details if mobile exists)
//     if (!customerId) {
//       customerId = await upsertCustomer(pool, payload);
//     }

//     /* ---------------- FARE METER FROM DRIVER FEATURES ---------------- */
//     let outboundFareMeter = payload.fare_meter;
//     if (payload.driver_id) {
//       const outboundFeatures = await driverAppFeatureModel.getByDriverId(
//         payload.driver_id,
//         payload.company_id,
//       );
//       outboundFareMeter = outboundFeatures
//         ? Boolean(outboundFeatures.fare_meter)
//         : true;
//     }

//     const returnDriverId = payload.return_driver_id ?? payload.driver_id;
//     let returnFareMeter = payload.return_fare_meter ?? outboundFareMeter;
//     if (returnDriverId) {
//       const returnFeatures = await driverAppFeatureModel.getByDriverId(
//         returnDriverId,
//         payload.company_id,
//       );
//       returnFareMeter = returnFeatures
//         ? Boolean(returnFeatures.fare_meter)
//         : true;
//     }

//     /* ---------------- OUTBOUND ---------------- */
//     // 🔥 FIX: Pehla argument poolClient (pool) hona chahiye, baqi payload spread karein
//     const outboundPayload = {
//       ...payload,
//       journey_type_id: 3,
//       fare_meter: outboundFareMeter ?? false,
//     };
//     const outbound = await normalizeBookingPayload(pool, outboundPayload);

//     outbound.customer_id = customerId;
//     outbound.reference_number = await genRef(
//       pool,
//       payload.company_id,
//       payload.subsidiary_id,
//     );

//     // Driver notification timestamp update directly inside transaction
//     if (outbound.driver_id) {
//       outbound.dispatched_at = new Date();
//     }

//     const outboundInserted = await createBookingRow(pool, outbound);

//     /* ---------------- RETURN ---------------- */
//     const returnPayload = {
//       ...payload,

//       pickup: payload.return_pickup,
//       dropoff: payload.return_dropoff,

//       arriving_from: payload.return_arriving_from,
//       flight_number: payload.return_flight_number,

//       pickup_latitude: payload.return_pickup_latitude,
//       pickup_longitude: payload.return_pickup_longitude,
//       dropoff_latitude: payload.return_dropoff_latitude,
//       dropoff_longitude: payload.return_dropoff_longitude,
//       pickup_date: payload.return_pickup_date,
//       pickup_time: payload.return_pickup_time,

//       pickup_door_number: payload.return_pickup_door_number,
//       dropoff_door_number: payload.return_dropoff_door_number,

//       pickup_plot: payload.return_pickup_plot,
//       dropoff_plot: payload.return_dropoff_plot,

//       pickup_location_type_id: payload.return_pickup_location_type_id,
//       dropoff_location_type_id: payload.return_dropoff_location_type_id,

//       viapoints: payload.return_viapoints || [],
//       driver_attributes: payload.driver_attributes || [],
//       notes: payload.return_notes || [],
//       special_instructions: payload.return_special_instructions,

//       fares: payload.return_fare,
//       company_price: payload.return_company_price,
//       waiting_charges: payload.return_waiting_charges,
//       parking_charges: payload.return_parking_charges,
//       congestion_charges: payload.return_congestion_charges,
//       extra_drop_charges: payload.return_extra_drop_charges,
//       meet_and_greet: payload.return_meet_and_greet,
//       total_charges: payload.return_total_charges || payload.return_fare,

//       vehicle_type_id: payload.return_vehicle_type_id,
//       driver_id: payload.return_driver_id,
//       associated_booking: outboundInserted.id,
//       journey_type_id: 3,
//       fare_meter: returnFareMeter ?? false,
//     };

//     const normalizedReturn = await normalizeBookingPayload(pool, returnPayload);
//     normalizedReturn.customer_id = customerId;
//     normalizedReturn.reference_number = await genRef(
//       pool,
//       payload.company_id,
//       payload.subsidiary_id,
//     );

//     if (normalizedReturn.driver_id) {
//       normalizedReturn.dispatched_at = new Date();
//     }

//     const returnInserted = await createBookingRow(pool, normalizedReturn);

//     /* ---------------- COMMIT TRANSACTION FIRST ---------------- */
//     await pool.query("COMMIT");
//     console.log(
//       "RETURN-WAY BOOKINGS COMMITTED",
//       outboundInserted.id,
//       returnInserted.id,
//     );

//     /* ---------------- READ ENRICHED DATA POST-COMMIT ---------------- */
//     const outboundEnriched = parseJSONFields(
//       await getBookingDriverCustomerById(outboundInserted.id),
//     );
//     const returnEnriched = parseJSONFields(
//       await getBookingDriverCustomerById(returnInserted.id),
//     );

//     /* ---------------- ASYNCHRONOUS NOTIFICATIONS (SAFE) ---------------- */
//     try {
//       // 1. OUTBOUND & RETURN SMS
//       await sendBookingSMS(outboundEnriched);
//       await sendBookingSMS(returnEnriched);

//       // 2. DRIVER NOTIFICATIONS
//       if (outboundEnriched.driver_id) {
//         await sendBookingNotification(
//           outboundEnriched.driver_id,
//           outboundEnriched,
//         );
//       }

//       if (returnEnriched.driver_id) {
//         await sendBookingNotification(returnEnriched.driver_id, returnEnriched);
//       }

//       // 3. WEB / APP SOURCE NOTIFICATIONS
//       if (outboundEnriched.booking_source === "web") {
//         await sendWebBookingNotification(outboundEnriched, payload.company_id);
//       } else if (outboundEnriched.booking_source === "app") {
//         await sendAppBookingNotification(outboundEnriched, payload.company_id);
//       }
//     } catch (notifErr) {
//       // Catch notification delivery issues without breaking response or rolling back
//       console.error("NOTIFICATION / SMS ERROR (Bookings saved):", notifErr);
//     }
//     return {
//       bookings: [outboundEnriched],
//       return_booking: [returnEnriched],
//     };
//   } catch (err) {
//     console.error("RETURN WAY BOOKING ROLLBACK ERROR:", err);
//     await pool.query("ROLLBACK");
//     throw err;
//   }
// }

// //
// // ---------------------------------------------------------
// // MULTI VEHICLE BOOKING SERVICE
// // ---------------------------------------------------------
// async function createMultiVehicleBooking(payload) {
//   try {
//     await pool.query("BEGIN");

//     // -----------------------------
//     // CREATE / FETCH CUSTOMER
//     // -----------------------------
//     let customerId = payload.customer_id || null;

//     if (!customerId) {
//       customerId = await upsertCustomer(pool, payload);
//     }

//     // -----------------------------
//     // INSERT BOOKINGS PER VEHICLE
//     // -----------------------------
//     const createdBookingIds = [];

//     for (const vehicle of payload.multi_vehicle) {
//       if (vehicle.exclude === true) continue;

//       const bookingRow = {
//         ...payload,
//         vehicle_type_id: vehicle.vehicle_type,
//       };

//       // Remove non-DB fields
//       delete bookingRow.multi_vehicle;
//       delete bookingRow.multi_reservation;

//       // Normalize payload
//       const normalized = await normalizeBookingPayload(pool, bookingRow);

//       normalized.customer_id = customerId;
//       normalized.reference_number = await genRef(
//         pool,
//         payload.company_id,
//         payload.subsidiary_id,
//       );

//       // INSERT
//       const inserted = await createBookingRow(pool, normalized);
//       createdBookingIds.push(inserted.id);
//     }

//     // -----------------------------
//     // FETCH ENRICHED BOOKINGS
//     // -----------------------------
//     const enrichedBookings = [];

//     for (const id of createdBookingIds) {
//       const res = await getBookingDriverCustomerById(id);
//       const parsed = parseJSONFields(res);
//       enrichedBookings.push(parsed);
//     }

//     await pool.query("COMMIT");

//     return {
//       status: true,
//       bookings: enrichedBookings,
//     };
//   } catch (err) {
//     await pool.query("ROLLBACK");
//     throw err;
//   }
// }

// // ---------------------------------------------------------
// // CREATE MULTI BOOKINGS
// // ---------------------------------------------------------
// async function createMultiBookings(payload) {
//   return createMultiVehicleBooking(payload);
// }

// // ---------------------------------------------------------
// // MULTI RESERVATION WITH RETURN WAY BOOKING
// // ---------------------------------------------------------
// async function createMultiReservationBooking(payload) {
//   try {
//     await pool.query("BEGIN");

//     /* -----------------------------
//      * CREATE / FETCH CUSTOMER
//      * ----------------------------- */
//     const customerPayload = payload.customer?.[0] || payload.customer;
//     let customerId = payload.customer_id || null;

//     if (!customerId) {
//       customerId = await upsertCustomer(pool, payload);
//     }

//     /* -----------------------------
//      * INSERT BOOKINGS
//      * ----------------------------- */
//     const createdBookingIds = [];

//     let multiBookingId = null;
//     /* ==========================
//      MULTI RESERVATION WITH FARE
//   ========================== */
//     for (const mr of payload.multi_reservation) {
//       if (mr.exclude === true) continue;

//       /* ==========================
//      OUTBOUND BOOKING
//   ========================== */

//       const outboundClone = { ...payload };

//       outboundClone.pickup = payload.pickup;
//       outboundClone.dropoff = payload.dropoff;

//       outboundClone.pickup_date = mr.pickup_date;
//       outboundClone.pickup_time = mr.pickup_time;

//       delete outboundClone.multi_reservation;
//       delete outboundClone.multi_vehicle;

//       /* ---- CALCULATE OUTBOUND FARE ---- */
//       const outboundFare = await calculateSingleFare({
//         ...outboundClone,
//         pickup_date: mr.pickup_date,
//         pickup_time: mr.pickup_time,
//         journey_type_id: 3,
//       });

//       outboundClone.fares = outboundFare.fare;
//       outboundClone.total_charges = outboundFare.total_fare;

//       const normalizedOutbound = await normalizeBookingPayload(
//         pool,
//         outboundClone,
//       );

//       normalizedOutbound.customer_id = customerId;
//       normalizedOutbound.reference_number = await genRef(
//         pool,
//         payload.company_id,
//         payload.subsidiary_id,
//       );

//       // IMPORTANT:
//       // First booking ka multi_booking_id pehle set nahi hoga.
//       // Pehle booking INSERT hogi aur uska actual ID milega.
//       delete normalizedOutbound.multi_booking_id;

//       const outboundInserted = await createBookingRow(pool, normalizedOutbound);

//       // First booking ka actual ID hi multi_booking_id hoga
//       if (multiBookingId === null) {
//         multiBookingId = Number(outboundInserted.id);

//         // First booking ko usi ki ID ke saath update karo
//         await pool.query(
//           `UPDATE bookings
//      SET multi_booking_id = $1
//      WHERE id = $1`,
//           [multiBookingId],
//         );
//       } else {
//         // Baqi outbound bookings ko same group ID do
//         await pool.query(
//           `UPDATE bookings
//      SET multi_booking_id = $1
//      WHERE id = $2`,
//           [multiBookingId, outboundInserted.id],
//         );
//       }

//       createdBookingIds.push(outboundInserted.id);

//       /* ==========================
//         RETURN BOOKING
//       ========================== */

//       const shouldCreateReturn =
//         Number(payload.journey_type_id) === 3 && mr.return_pickup_time;

//       if (shouldCreateReturn) {
//         const returnClone = {
//           ...payload,

//           pickup: payload.return_pickup,
//           dropoff: payload.return_dropoff,

//           pickup_date: mr.pickup_date,
//           pickup_time: mr.return_pickup_time,

//           pickup_plot_id: payload.return_pickup_plot_id,
//           dropoff_plot_id: payload.return_dropoff_plot_id,

//           vehicle_type_id:
//             payload.return_vehicle_type_id || payload.vehicle_type_id,

//           associated_booking: outboundInserted.id,
//           journey_type_id: 3,
//         };

//         delete returnClone.multi_reservation;
//         delete returnClone.multi_vehicle;

//         /* ---- CALCULATE RETURN FARE ---- */
//         const returnFare = await calculateSingleFare({
//           ...returnClone,
//           pickup_date: mr.pickup_date,
//           pickup_time: mr.return_pickup_time,
//           journey_type_id: 1,
//         });

//         returnClone.fares = returnFare.fare;
//         returnClone.total_charges = returnFare.total_fare;

//         const normalizedReturn = await normalizeBookingPayload(
//           pool,
//           returnClone,
//         );

//         normalizedReturn.customer_id = customerId;
//         normalizedReturn.multi_booking_id = multiBookingId;
//         normalizedReturn.reference_number = await genRef(
//           pool,
//           payload.company_id,
//           payload.subsidiary_id,
//         );

//         const returnInserted = await createBookingRow(pool, normalizedReturn);

//         createdBookingIds.push(returnInserted.id);
//       }
//     }

//     /* -----------------------------
//      * FETCH ENRICHED BOOKINGS
//      * ----------------------------- */
//     const enrichedBookings = [];

//     for (const id of createdBookingIds) {
//       const res = await getBookingDriverCustomerById(id);
//       enrichedBookings.push(parseJSONFields(res));
//     }

//     await pool.query("COMMIT");

//     // ✅ Poore multi-reservation ke liye sirf ek SMS bhejein
//     try {
//       if (enrichedBookings.length > 0) {
//         const firstBookingWithRange = {
//           ...enrichedBookings[0],
//           multi_reservation: payload.multi_reservation,
//         };

//         await sendBookingSMS(firstBookingWithRange);

//         // Optional: Agar har assigned driver ko notification bhejni ho
//         for (const b of enrichedBookings) {
//           if (b.driver_id) {
//             await sendBookingNotification(b.driver_id, b);
//           }
//         }
//       }
//     } catch (notifErr) {
//       console.error(
//         "❌ Multi-Reservation SMS / Notification Error (Bookings saved):",
//         notifErr,
//       );
//     }

//     return {
//       status: true,
//       bookings: enrichedBookings,
//     };
//   } catch (err) {
//     await pool.query("ROLLBACK");
//     throw err;
//   }
// }

// // ---------------------------------------------------------
// // MAIN CONTROLLER FOR CREATE BOOKING
// // ---------------------------------------------------------
// async function create(payload) {
//   // Force parse multi_reservation if string
//   if (typeof payload.multi_reservation === "string") {
//     try {
//       payload.multi_reservation = JSON.parse(payload.multi_reservation);
//     } catch {
//       payload.multi_reservation = [];
//     }
//   }

//   // Force parse multi_vehicle if it is coming as string
//   if (typeof payload.multi_vehicle === "string") {
//     try {
//       payload.multi_vehicle = JSON.parse(payload.multi_vehicle);
//     } catch {
//       payload.multi_vehicle = [];
//     }
//   }

//   // -------------------------
//   // MULTI RESERVATION
//   // -------------------------
//   if (
//     Array.isArray(payload.multi_reservation) &&
//     payload.multi_reservation.length > 0
//   ) {
//     payload.multi_reservation = payload.multi_reservation.filter(
//       (b) => !b.exclude,
//     );

//     if (payload.multi_reservation.length === 0)
//       throw new Error("All multi reservations excluded — nothing to insert.");

//     return createMultiReservationBooking(payload);
//   }

//   // -------------------------
//   // MULTI VEHICLE
//   // -------------------------
//   if (
//     Array.isArray(payload.multi_vehicle) &&
//     payload.multi_vehicle.length > 0
//   ) {
//     payload.multi_vehicle = payload.multi_vehicle.filter((v) => !v.exclude);

//     if (payload.multi_vehicle.length === 0)
//       throw new Error("All vehicles excluded — nothing to insert.");

//     return createMultiVehicleBooking(payload);
//   }

//   // -------------------------
//   // MULTI BOOKINGS (OLD)
//   // -------------------------
//   if (Array.isArray(payload.booking) && payload.booking.length > 0) {
//     if (payload.booking_type_id === 2 || payload.booking_type_id == "2") {
//       return createMultiBookings(payload);
//     } else {
//       return createMultiVehicleBooking(payload);
//     }
//   }
//   // -------------------------
//   // RETURN WAY (Journey Type = 3)
//   // -------------------------
//   if (payload.journey_type_id === 3 || payload.journey_type_id == "3") {
//     return createReturnWayBooking(payload);
//   }

//   // Two-way Bookings
//   if (payload.journey_type_id === 2 || payload.journey_type_id == "2") {
//     return createSimpleBooking(payload);
//   }

//   // Simple Bookings
//   return createSimpleBooking(payload);
// }

// // ---------------------------------------------------------
// // UPDATE BOOKING BY ID
// // SUPPORTS NORMAL + RETURN WAY BOOKINGS
// // ---------------------------------------------------------
// async function updateBookingService(bookingId, payload) {
//   const COMPLETED_STATUS_ID = 11;

//   // =====================================================
//   // 1. FIND BOOKING + ASSOCIATED BOOKING
//   // =====================================================

//   const bookingPair = await findBookingPairById(bookingId);

//   if (!bookingPair || bookingPair.length === 0) {
//     return null;
//   }

//   // -----------------------------------------------------
//   // Find primary/outbound booking
//   // associated_booking = null
//   // -----------------------------------------------------

//   const primaryBooking =
//     bookingPair.find(
//       (booking) =>
//         booking.associated_booking === null ||
//         booking.associated_booking === undefined,
//     ) || bookingPair[0];

//   // -----------------------------------------------------
//   // Find associated/return booking
//   // -----------------------------------------------------

//   const returnBooking =
//     bookingPair.find(
//       (booking) =>
//         Number(booking.associated_booking) === Number(primaryBooking.id),
//     ) || null;

//   const oldReturnDriverId = returnBooking ? returnBooking.driver_id : null;

//   const isEditingReturnLeg =
//     Boolean(returnBooking) && Number(bookingId) === Number(returnBooking.id);

//   const hasExplicitReturnPayload = Object.keys(payload).some(
//     (key) => key.startsWith("return_") && payload[key] !== undefined,
//   );

//   // Agar return booking ID (e.g. 2684) par edit aaya aur payload mein return_* keys nahi hain,
//   // to sirf requested return booking ID ko update karein (primary ko touch na karein).
//   const shouldUpdatePrimary = !(
//     isEditingReturnLeg && !hasExplicitReturnPayload
//   );

//   console.log("==========================================");
//   console.log("EDIT BOOKING ID:", bookingId);
//   console.log("PRIMARY BOOKING ID:", primaryBooking.id);
//   console.log("RETURN BOOKING ID:", returnBooking ? returnBooking.id : null);
//   console.log("JOURNEY TYPE:", payload.journey_type_id);
//   console.log("==========================================");

//   // =====================================================
//   // 2. CHECK COMPLETED
//   // =====================================================

//   const isCompleted =
//     Number(primaryBooking.booking_status_id) === COMPLETED_STATUS_ID;

//   // =====================================================
//   // 3. ALLOWED NORMAL BOOKING FIELDS
//   // =====================================================

//   const allowed = [
//     // Booking operational
//     "booking_status_id",
//     "driver_id",
//     "vehicle_id",
//     "vehicle_type_id",

//     // Locations
//     "pickup",
//     "dropoff",
//     "pickup_date",
//     "pickup_time",
//     "dropoff_date",
//     "dropoff_time",
//     "pickup_latitude",
//     "pickup_longitude",
//     "dropoff_latitude",
//     "dropoff_longitude",
//     "pickup_door_number",
//     "dropoff_door_number",
//     "pickup_plot",
//     "dropoff_plot",
//     "pickup_location_type_id",
//     "dropoff_location_type_id",

//     // JSON
//     "viapoints",
//     "restricted_drivers",
//     "child_seat",
//     "notes",
//     "driver_attributes",

//     // Passenger
//     "passengers",
//     "luggages",
//     "hand_luggages",
//     "name",
//     "email",
//     "mobile",
//     "telephone",

//     // Booking
//     "special_instructions",
//     "fares",
//     "total_charges",
//     "waiting_charges",
//     "parking_charges",
//     "extra_drop_charges",
//     "congestion_charges",
//     "credit_card_charges",
//     "company_price",
//     "eta",
//     "miles",

//     // Payment
//     "payment_type_id",
//     "account_id",

//     // Status
//     "on_route",
//     "arrived",
//     "passenger_on_board",
//     "completed",
//     "cancelled_reason",

//     // Dispatch
//     "dispatch",
//     "dispatch_as",

//     // Other
//     "department",
//     "journey_type_id",
//     // "booking_type_id",
//     "booking_source",
//     "quotation",
//     "sms",
//     "emailFlag",
//     "escort_id",
//     "meet_and_greet",
//     "add_return_fare",
//     "fare_meter_status",
//     "fare_meter",
//     "toggle_driver_text",
//     "toggle_passenger_text",
//     "permanent",
//     "flight_number",
//     "arriving_from",

//     // Finance
//     "invoice_status",
//     "commission_status",
//     "commission",

//     // Misc
//     "skipped_bookings",
//     "booked_by",
//     "lead_time",
//     "company_id",
//   ];

//   // =====================================================
//   // 4. CREATE NORMAL/OUTBOUND UPDATES
//   // =====================================================

//   const updates = {};

//   for (const key of allowed) {
//     if (payload[key] !== undefined) {
//       updates[key] = payload[key];
//     }
//   }

//   // =====================================================
//   // 5. JSON STRINGIFY NORMAL BOOKING FIELDS
//   // =====================================================

//   const jsonFields = [
//     "viapoints",
//     "restricted_drivers",
//     "child_seat",
//     "notes",
//     "skipped_bookings",
//     "driver_attributes",
//   ];

//   for (const field of jsonFields) {
//     if (updates[field] !== undefined) {
//       updates[field] =
//         typeof updates[field] === "string"
//           ? updates[field]
//           : JSON.stringify(updates[field]);
//     }
//   }

//   // =====================================================
//   // 5.5 DYNAMIC AUDIT CHANGES TRACKING (PREVIOUS VS NEXT)
//   // =====================================================
//   const changesPrevious = [];
//   const changesNext = [];

//   if (shouldUpdatePrimary) {
//     for (const key of Object.keys(updates)) {
//       const oldValue = primaryBooking[key];
//       const newValue = updates[key];

//       const oldStr =
//         oldValue !== null && oldValue !== undefined
//           ? String(oldValue).trim()
//           : "";
//       const newStr =
//         newValue !== null && newValue !== undefined
//           ? String(newValue).trim()
//           : "";

//       if (oldStr !== newStr) {
//         changesPrevious.push(`${key}: ${oldStr || "-"}`);
//         changesNext.push(`${key}: ${newStr || "-"}`);
//       }
//     }
//   }

//   // =====================================================
//   // 6. JOURNEY TYPE 3 = RETURN WAY
//   // =====================================================

//   let returnChanged = false;

//   if (Number(payload.journey_type_id) === 3 && returnBooking) {
//     console.log("🔄 RETURN WAY EDIT DETECTED");

//     // ===================================================
//     // RETURN BOOKING UPDATES
//     // ===================================================

//     const returnUpdates = {};

//     if (hasExplicitReturnPayload) {
//       // Locations
//       if (payload.return_pickup !== undefined) {
//         returnUpdates.pickup = payload.return_pickup;
//       }
//       if (payload.return_dropoff !== undefined) {
//         returnUpdates.dropoff = payload.return_dropoff;
//       }
//       if (payload.return_pickup_latitude !== undefined) {
//         returnUpdates.pickup_latitude = payload.return_pickup_latitude;
//       }
//       if (payload.return_pickup_longitude !== undefined) {
//         returnUpdates.pickup_longitude = payload.return_pickup_longitude;
//       }
//       if (payload.return_dropoff_latitude !== undefined) {
//         returnUpdates.dropoff_latitude = payload.return_dropoff_latitude;
//       }
//       if (payload.return_dropoff_longitude !== undefined) {
//         returnUpdates.dropoff_longitude = payload.return_dropoff_longitude;
//       }
//       if (payload.return_pickup_door_number !== undefined) {
//         returnUpdates.pickup_door_number = payload.return_pickup_door_number;
//       }
//       if (payload.return_dropoff_door_number !== undefined) {
//         returnUpdates.dropoff_door_number = payload.return_dropoff_door_number;
//       }
//       if (payload.return_pickup_plot !== undefined) {
//         returnUpdates.pickup_plot = payload.return_pickup_plot;
//       }
//       if (payload.return_dropoff_plot !== undefined) {
//         returnUpdates.dropoff_plot = payload.return_dropoff_plot;
//       }
//       if (payload.return_pickup_location_type_id !== undefined) {
//         returnUpdates.pickup_location_type_id =
//           payload.return_pickup_location_type_id;
//       }
//       if (payload.return_dropoff_location_type_id !== undefined) {
//         returnUpdates.dropoff_location_type_id =
//           payload.return_dropoff_location_type_id;
//       }

//       // Date / Time
//       if (payload.return_pickup_date !== undefined) {
//         returnUpdates.pickup_date = payload.return_pickup_date;
//       }
//       if (payload.return_pickup_time !== undefined) {
//         returnUpdates.pickup_time = payload.return_pickup_time;
//       }

//       // Return Flight
//       if (payload.return_flight_number !== undefined) {
//         returnUpdates.flight_number = payload.return_flight_number;
//       }
//       if (payload.return_arriving_from !== undefined) {
//         returnUpdates.arriving_from = payload.return_arriving_from;
//       }

//       // Return Via Points
//       if (payload.return_viapoints !== undefined) {
//         returnUpdates.viapoints =
//           typeof payload.return_viapoints === "string"
//             ? payload.return_viapoints
//             : JSON.stringify(payload.return_viapoints);
//       }

//       // Return Notes
//       if (payload.return_notes !== undefined) {
//         returnUpdates.notes =
//           typeof payload.return_notes === "string"
//             ? payload.return_notes
//             : JSON.stringify(payload.return_notes);
//       }

//       // Return Driver Attributes
//       if (payload.driver_attributes !== undefined) {
//         returnUpdates.driver_attributes =
//           typeof payload.driver_attributes === "string"
//             ? payload.driver_attributes
//             : JSON.stringify(payload.driver_attributes);
//       }

//       // Return Special Instructions
//       if (payload.return_special_instructions !== undefined) {
//         returnUpdates.special_instructions =
//           payload.return_special_instructions;
//       }

//       // Return Vehicle
//       if (payload.return_vehicle_type_id !== undefined) {
//         returnUpdates.vehicle_type_id = payload.return_vehicle_type_id;
//       }
//       if (payload.return_vehicle_id !== undefined) {
//         returnUpdates.vehicle_id = payload.return_vehicle_id;
//       }
//       if (payload.return_driver_id !== undefined) {
//         returnUpdates.driver_id = payload.return_driver_id;
//       }

//       // Return Fare
//       if (payload.return_fare !== undefined) {
//         returnUpdates.fares = payload.return_fare;
//       }
//       if (payload.return_company_price !== undefined) {
//         returnUpdates.company_price = payload.return_company_price;
//       }
//       if (payload.return_total_charges !== undefined) {
//         returnUpdates.total_charges = payload.return_total_charges;
//       }
//       if (payload.return_waiting_charges !== undefined) {
//         returnUpdates.waiting_charges = payload.return_waiting_charges;
//       }
//       if (payload.return_parking_charges !== undefined) {
//         returnUpdates.parking_charges = payload.return_parking_charges;
//       }
//       if (payload.return_extra_drop_charges !== undefined) {
//         returnUpdates.extra_drop_charges = payload.return_extra_drop_charges;
//       }
//       if (payload.return_congestion_charges !== undefined) {
//         returnUpdates.congestion_charges = payload.return_congestion_charges;
//       }
//       if (payload.return_credit_card_charges !== undefined) {
//         returnUpdates.credit_card_charges = payload.return_credit_card_charges;
//       }
//       if (payload.return_meet_and_greet !== undefined) {
//         returnUpdates.meet_and_greet = payload.return_meet_and_greet;
//       }

//       // Return Passenger / Common Fields
//       if (payload.return_passengers !== undefined) {
//         returnUpdates.passengers = payload.return_passengers;
//       }
//       if (payload.return_luggages !== undefined) {
//         returnUpdates.luggages = payload.return_luggages;
//       }
//       if (payload.return_hand_luggages !== undefined) {
//         returnUpdates.hand_luggages = payload.return_hand_luggages;
//       }
//       if (payload.return_child_seat !== undefined) {
//         returnUpdates.child_seat =
//           typeof payload.return_child_seat === "string"
//             ? payload.return_child_seat
//             : JSON.stringify(payload.return_child_seat);
//       }

//       // Return Payment
//       if (payload.return_payment_type_id !== undefined) {
//         returnUpdates.payment_type_id = payload.return_payment_type_id;
//       }

//       // Return Lead Time
//       if (payload.return_lead_time !== undefined) {
//         returnUpdates.lead_time = payload.return_lead_time;
//       }
//     } else if (isEditingReturnLeg) {
//       // Return booking ID par edit aaya aur payload mein return_* nahi aaya:
//       // Allowed fields ko sirf returnBooking par apply karein
//       for (const key of allowed) {
//         if (payload[key] !== undefined) {
//           returnUpdates[key] = payload[key];
//         }
//       }

//       for (const field of jsonFields) {
//         if (returnUpdates[field] !== undefined) {
//           returnUpdates[field] =
//             typeof returnUpdates[field] === "string"
//               ? returnUpdates[field]
//               : JSON.stringify(returnUpdates[field]);
//         }
//       }
//     }

//     returnUpdates.journey_type_id = 3;

//     for (const [k, newVal] of Object.entries(returnUpdates)) {
//       const oldVal = returnBooking[k];
//       const oldStr =
//         oldVal !== null && oldVal !== undefined ? String(oldVal).trim() : "";
//       const newStr =
//         newVal !== null && newVal !== undefined ? String(newVal).trim() : "";
//       if (oldStr !== newStr) {
//         returnChanged = true;
//         break;
//       }
//     }

//     if (Object.keys(returnUpdates).length > 0) {
//       console.log("🔄 RETURN UPDATES:", returnUpdates);

//       await updateBooking(returnBooking.id, returnUpdates);
//     }
//   }

//   // =====================================================
//   // 7. SINGLE BOOKING / PRIMARY BOOKING UPDATE
//   // =====================================================

//   if (!isCompleted) {
//     const oldDriverId = primaryBooking.driver_id;

//     let primaryClean = null;

//     if (shouldUpdatePrimary) {
//       console.log("📝 PRIMARY UPDATES:", updates);

//       const updated = await updateBooking(primaryBooking.id, updates);

//       if (!updated) {
//         return null;
//       }

//       // ---------------------------------------------------
//       // 🔥 INSERT AUDIT LOG IF ANY FIELD CHANGED
//       // ---------------------------------------------------
//       if (changesNext.length > 0) {
//         try {
//           await AuditModel.createAuditLog({
//             type: "booking",
//             operation: "update",
//             previous: changesPrevious,
//             next: changesNext,
//             employee_id:
//               payload.employee_id || primaryBooking.employee_id || null,
//             booking_id: primaryBooking.id,
//             driver_id: primaryBooking.driver_id || null,
//             company_id: primaryBooking.company_id || 3,
//           });
//         } catch (auditErr) {
//           console.error("❌ Audit Log Error on Update:", auditErr);
//         }
//       }

//       // ---------------------------------------------------
//       // GET FRESH PRIMARY BOOKING
//       // ---------------------------------------------------
//       const primaryEnriched = await getBookingDriverCustomerById(
//         primaryBooking.id,
//       );

//       primaryClean = parseJSONFields(primaryEnriched);

//       // ---------------------------------------------------
//       // DRIVER NOTIFICATION - PRIMARY
//       // ---------------------------------------------------
//       const currentPrimaryDriverId = updates.driver_id ?? oldDriverId;
//       const isPrimaryDriverChanged =
//         updates.driver_id !== undefined &&
//         Number(updates.driver_id) !== Number(oldDriverId);

//       if (currentPrimaryDriverId) {
//         if (isPrimaryDriverChanged) {
//           if (
//             payload.booking_status_id &&
//             (Number(payload.booking_status_id) === 1 ||
//               Number(payload.booking_status_id) === 2)
//           ) {
//             await sendBookingNotification(currentPrimaryDriverId, primaryClean);
//           } else if (!shouldSkipUpdateNotification(primaryClean, payload)) {
//             console.log("BOOKING UPDATE NOTIFICATION SENT");
//             await sendBookingUpdateNotification(
//               currentPrimaryDriverId,
//               primaryClean,
//             );
//           } else {
//             console.log(
//               "⏭️ Skipping BOOKING UPDATE Notification (booking_status_id === 15 and fob === true)",
//             );
//           }
//         } else if (changesNext.length > 0) {
//           if (shouldSkipUpdateNotification(primaryClean, payload)) {
//             console.log(
//               "⏭️ Skipping BOOKING UPDATE Notification (booking_status_id === 15 and fob === true)",
//             );
//           } else {
//             console.log(
//               "📢 BOOKING UPDATE NOTIFICATION SENT TO:",
//               currentPrimaryDriverId,
//             );
//             await sendBookingUpdateNotification(
//               currentPrimaryDriverId,
//               primaryClean,
//             );
//           }
//         }
//       }
//     } else {
//       const primaryEnriched = await getBookingDriverCustomerById(
//         primaryBooking.id,
//       );
//       primaryClean = parseJSONFields(primaryEnriched);
//     }

//     // ===================================================
//     // RETURN WAY
//     // ===================================================

//     if (Number(payload.journey_type_id) === 3 && returnBooking) {
//       const returnEnriched = await getBookingDriverCustomerById(
//         returnBooking.id,
//       );

//       const returnClean = parseJSONFields(returnEnriched);

//       // -------------------------------------------------
//       // DRIVER NOTIFICATION - RETURN
//       // -------------------------------------------------
//       const incomingReturnDriverId =
//         payload.return_driver_id !== undefined
//           ? payload.return_driver_id
//           : isEditingReturnLeg && !hasExplicitReturnPayload
//             ? payload.driver_id
//             : undefined;

//       const currentReturnDriverId = incomingReturnDriverId ?? oldReturnDriverId;
//       const isReturnDriverChanged =
//         incomingReturnDriverId !== undefined &&
//         Number(incomingReturnDriverId) !== Number(oldReturnDriverId);

//       if (currentReturnDriverId) {
//         if (isReturnDriverChanged) {
//           if (
//             payload.booking_status_id &&
//             (Number(payload.booking_status_id) === 1 ||
//               Number(payload.booking_status_id) === 2)
//           ) {
//             await sendBookingNotification(currentReturnDriverId, returnClean);
//           } else if (!shouldSkipUpdateNotification(returnClean, payload)) {
//             await sendBookingUpdateNotification(
//               currentReturnDriverId,
//               returnClean,
//             );
//           } else {
//             console.log(
//               "⏭️ Skipping RETURN BOOKING UPDATE Notification (booking_status_id === 15 and fob === true)",
//             );
//           }
//         } else if (returnChanged) {
//           if (shouldSkipUpdateNotification(returnClean, payload)) {
//             console.log(
//               "⏭️ Skipping RETURN BOOKING UPDATE Notification (booking_status_id === 15 and fob === true)",
//             );
//           } else {
//             console.log(
//               "📢 RETURN BOOKING UPDATE NOTIFICATION SENT TO:",
//               currentReturnDriverId,
//             );
//             await sendBookingUpdateNotification(
//               currentReturnDriverId,
//               returnClean,
//             );
//           }
//         }
//       }

//       return {
//         booking: primaryClean,
//         return_booking: returnClean,
//       };
//     }

//     // ===================================================
//     // SINGLE BOOKING
//     // ===================================================

//     return primaryClean;
//   }

//   // =====================================================
//   // 8. COMPLETED BOOKING
//   // =====================================================

//   const newBookingPayload = {
//     ...primaryBooking,
//     ...updates,

//     id: undefined,

//     booking_status_id: payload.booking_status_id || 1,

//     completed: false,

//     reference_number: await genRef(
//       pool,
//       payload.company_id,
//       payload.subsidiary_id,
//     ),

//     created_at: new Date(),
//     updated_at: new Date(),

//     company_id: payload.company_id,
//   };

//   delete newBookingPayload.id;

//   const normalized = await normalizeBookingPayload(pool, newBookingPayload);

//   const inserted = await insertBookingRow(pool, normalized);

//   const enriched = await getBookingDriverCustomerById(inserted.id);

//   const clean = parseJSONFields(enriched);

//   return clean;
// }

// // ---------------------------------------------------------
// // CREATE CLI BOOKING
// // ---------------------------------------------------------
// async function cloneOneWayBookingService(payload) {
//   const {
//     booking_id,
//     vehicle_type_id,
//     pickup_date,
//     pickup_time,
//     driver_id,
//     company_id,
//   } = payload;

//   // 1️ Fetch existing booking
//   const existing = await findBookingsById(booking_id);
//   if (!existing) {
//     throw new Error("Original booking not found");
//   }

//   // 2️ Determine fare_meter status based on driver features
//   let fare_meter = false;
//   if (driver_id) {
//     const driverFeatures = await driverAppFeatureModel.getByDriverId(
//       driver_id,
//       company_id,
//     );
//     console.log("DRIVER FEATURES:", driverFeatures);
//     if (driverFeatures) {
//       fare_meter = Boolean(driverFeatures.fare_meter);
//     }
//   }
//   console.log("FARE METER STATUS FOR NEW BOOKING:", fare_meter);

//   // 2️ Prepare new booking object
//   const newBooking = {
//     ...existing,
//     id: undefined,
//     reference_number: await genRef(pool, company_id, existing.subsidiary_id),
//     journey_type_id: 1, // FORCE ONE WAY
//     vehicle_type_id,
//     pickup_date,
//     pickup_time,
//     driver_id: driver_id || null,
//     booking_status_id: 1,
//     fare_meter: fare_meter, // Pass fare_meter status to new clone
//     completed: false,
//     on_route: false,
//     arrived: false,
//     passenger_on_board: false,
//     associated_booking: null,
//     multi_booking_id: 0,
//     created_at: new Date(),
//     updated_at: new Date(),
//     dispatched_at: driver_id ? new Date() : null,
//     invoice_number: null,
//     invoice_status: "open",
//   };

//   delete newBooking.id;

//   // 3️ Normalize payload
//   const normalized = await normalizeBookingPayload(pool, newBooking);

//   // 4️ Insert booking
//   const inserted = await createBookingRow(pool, normalized);

//   // 5️ Calculate fare
//   const farePayload = {
//     ...normalized,
//     booking_id: inserted.id,
//     miles: payload.miles || 0,
//     parking_charges: payload.parking_charges || 0,
//     congestion_charges: payload.congestion_charges || 0,
//     meet_and_greet: payload.meet_and_greet || 0,
//     waiting_charges: payload.waiting_charges || 0,
//     extra_drop_charges: payload.extra_drop_charges || 0,
//     credit_card_charges: payload.credit_card_charges || 0,
//     company_price: payload.company_price || 0,
//   };

//   const fare = await calculateSingleFare(farePayload);

//   // Update booking
//   await pool.query(`UPDATE bookings SET total_charges = $1 WHERE id = $2`, [
//     fare.total_fare,
//     inserted.id,
//   ]);

//   // 7️ Enrich & return
//   const enriched = await getBookingDriverCustomerById(inserted.id);
//   const clean = parseJSONFields(enriched);

//   // 8️ SEND NOTIFICATION
//   if (clean.driver_id) {
//     await sendBookingNotification(clean.driver_id, clean);
//   }

//   return clean;
// }

// // ---------------------------------------------------------
// //  ASSIGN DRIVER TO PRESENT BOOKINGS
// // ---------------------------------------------------------
// async function assignDriverService(
//   bookingId,
//   driverId,
//   company_id,
//   isSinBin = false,
//   forceDispatch = false,
// ) {
//   let fare_meter = false;
//   if (driverId) {
//     const driverFeatures = await driverAppFeatureModel.getByDriverId(
//       driverId,
//       company_id,
//     );
//     if (driverFeatures) {
//       fare_meter = !!driverFeatures.fare_meter;
//     }
//   }

//   // 1️ Update booking with driver
//   const updated = await updateBooking(bookingId, {
//     driver_id: driverId,
//     booking_status_id: 2,
//     fare_meter: fare_meter,
//     dispatched_at: new Date(),
//   });

//   if (!updated) return null;

//   // 2️ Get enriched booking
//   const enriched = await getBookingDriverCustomerById(bookingId);

//   // 3️ Notification Logic:
//   // - Agar driver SinBin me Nahi hai -> Send Notification (NORMAL FLOW)
//   // - Agar driver SinBin me hai LEKIN frontend se YES click hua hai (forceDispatch: true) -> Send Notification
//   // - Agar driver SinBin me hai AUR forceDispatch: false hai -> Skip Notification
//   const isForce = forceDispatch === true || forceDispatch === "true";
//   console.log("forceDispatch:", isForce);
//   const shouldSendNotification = !isSinBin || (isSinBin && isForce);
//   // const shouldSendNotification =
//   //   !isSinBin || (isSinBin && forceDispatch === true);

//   if (shouldSendNotification) {
//     console.log("📲 Sending Notification & SMS to Driver...");

//     // Send notification to driver
//     await sendBookingNotification(driverId, enriched);

//     //Create Booking Audit Log for Driver Assignment
//     try {
//       await AuditModel.createAuditLog({
//         type: "booking",
//         operation: "activity",
//         previous: [],
//         next: ["booking dispatch"],
//         employee_id: enriched.employee_id || null, // Request user ya existing employee id
//         booking_id: bookingId,
//         driver_id: driverId || null,
//         company_id: company_id || 1,
//       });
//     } catch (auditErr) {
//       console.error("❌ Audit Log Error on Status Update:", auditErr);
//     }

//     // 📩 DISPATCH SMS (TEMPLATE 3)
//     try {
//       if (enriched?.mobile && enriched?.driver_id) {
//         const totalFare = enriched?.total_charges ?? "0.00";

//         const template3Data = {
//           company_name: enriched?.subsidiary?.name ?? "",
//           company_telephone: enriched?.subsidiary?.telephone_number ?? "",
//           company_email: enriched?.subsidiary?.email ?? "",
//           vehicle_type: enriched?.vehicle_type?.name ?? "",
//           vehicle_color: enriched?.driver?.vehicle?.color ?? "",
//           vehicle_make: enriched?.driver?.vehicle?.make ?? "",
//           vehicle_model: enriched?.driver?.vehicle?.model ?? "",
//           vehicle_number: enriched?.driver?.vehicle?.vehicle_number ?? "",
//           driver_name: enriched?.driver?.name ?? "",
//           fares: totalFare,
//         };

//         await sendSMSWithTemplate({
//           template_id: 3,
//           mobile: enriched.mobile,
//           port: 5,
//           data: template3Data,
//         });
//       }
//     } catch (err) {
//       console.error("❌ Dispatch SMS Error:", err);
//     }
//   } else {
//     console.log(
//       "⚠️ Driver is in SinBin. Skipping Notification until user confirms YES.",
//     );
//   }

//   return enriched;
// }

// // ---------------------------------------------------------
// //  ASSIGN DRIVER TO FOLLOW ON BOOKINGS
// // ---------------------------------------------------------
// async function assignFOBDriverService(bookingId, driverId, company_id) {
//   let fare_meter = false;
//   if (driverId) {
//     const driverFeatures = await driverAppFeatureModel.getByDriverId(
//       driverId,
//       company_id,
//     );

//     if (driverFeatures) {
//       fare_meter = !!driverFeatures.fare_meter;
//     }
//   }

//   // 1️ Update booking with driver
//   const updated = await updateBooking(bookingId, {
//     driver_id: driverId,
//     booking_status_id: 13,
//     fare_meter: fare_meter,
//     fob: true,
//     dispatched_at: new Date(),
//   });

//   if (!updated) return null;

//   console.log(
//     "=================== FARE METER STATUS =================",
//     fare_meter,
//   );

//   // 2️ Get enriched booking
//   const enriched = await getBookingDriverCustomerById(bookingId);

//   console.log("ENRICHED BOOKING DATA", enriched);

//   // 3️ Send notification to driver
//   await sendFOBBookingNotification(driverId, enriched);

//   //Create Booking Audit Log for Driver Assignment
//   try {
//     await AuditModel.createAuditLog({
//       type: "booking",
//       operation: "activity",
//       previous: [],
//       next: ["booking dispatch"],
//       employee_id: enriched.employee_id || null, // Request user ya existing employee id
//       booking_id: bookingId,
//       driver_id: driverId || null,
//       company_id: company_id || 1,
//     });
//   } catch (auditErr) {
//     console.error("❌ Audit Log Error on Status Update:", auditErr);
//   }

//   // -------------------------------
//   // 📩 DISPATCH SMS (TEMPLATE 3)
//   // -------------------------------
//   // try {
//   //   if (enriched?.mobile && enriched?.driver_id) {
//   //     const totalFare = enriched?.total_charges ?? "0.00";

//   //     const template3Data = {
//   //       company_name: enriched?.subsidiary?.name ?? "",
//   //       company_telephone: enriched?.subsidiary?.telephone_number ?? "",
//   //       company_email: enriched?.subsidiary?.email ?? "",
//   //       vehicle_type: enriched?.vehicle_type?.name ?? "",
//   //       vehicle_color: enriched?.driver?.vehicle?.color ?? "",
//   //       vehicle_make: enriched?.driver?.vehicle?.make ?? "",
//   //       vehicle_model: enriched?.driver?.vehicle?.model ?? "",
//   //       vehicle_number: enriched?.driver?.vehicle?.vehicle_number ?? "",
//   //       driver_name: enriched?.driver?.name ?? "",
//   //       fares: totalFare,
//   //     };

//   //     console.log("📩 Sending DISPATCH SMS...");

//   //     await sendSMSWithTemplate({
//   //       template_id: 3,
//   //       mobile: enriched.mobile,
//   //       port: 5,
//   //       data: template3Data,
//   //     });
//   //   }
//   // } catch (err) {
//   //   console.error("❌ Dispatch SMS Error:", err);
//   // }
//   return enriched;
// }

// // ---------------------------------------------------------
// // ASSIGN DRIVER TO FUTURE ON BOOKINGS
// // ---------------------------------------------------------
// async function assignFutureBookingDriverService(
//   bookingId,
//   driverId,
//   company_id,
// ) {
//   let fare_meter = false;
//   let driverFeatures = null;
//   console.log("driverId:", driverId);
//   console.log("company_id:", company_id);
//   if (driverId) {
//     const driverFeatures = await driverAppFeatureModel.getByDriverId(
//       driverId,
//       company_id,
//     );

//     if (driverFeatures) {
//       fare_meter = !!driverFeatures.fare_meter;
//     }
//   }
//   console.log("DRIVER FEATURES: ", driverFeatures);
//   console.log(
//     "=================FARE METER=========================: ",
//     fare_meter,
//   );
//   // 1️ Update booking with driver
//   const updated = await updateBooking(bookingId, {
//     driver_id: driverId,
//     booking_status_id: 14,
//     fare_meter: fare_meter,
//     dispatched_at: new Date(),
//     future: true,
//   });

//   if (!updated) return null;

//   // 2️ Get enriched booking
//   const enriched = await getBookingDriverCustomerById(bookingId);

//   console.log("ENRICHED BOOKING DATA", enriched);

//   // 3️ Send notification to driver
//   await sendFutureBookingNotification(driverId, enriched);

//   //Create Booking Audit Log for Driver Assignment
//   try {
//     await AuditModel.createAuditLog({
//       type: "booking",
//       operation: "activity",
//       previous: [],
//       next: ["booking dispatch"],
//       employee_id: enriched.employee_id || null, // Request user ya existing employee id
//       booking_id: bookingId,
//       driver_id: driverId || null,
//       company_id: company_id || 1,
//     });
//   } catch (auditErr) {
//     console.error("❌ Audit Log Error on Status Update:", auditErr);
//   }

//   // -------------------------------
//   // 📩 DISPATCH SMS (TEMPLATE 3)
//   // -------------------------------
//   // try {
//   //   if (enriched?.mobile && enriched?.driver_id) {
//   //     const totalFare = enriched?.total_charges ?? "0.00";

//   //     const template3Data = {
//   //       company_name: enriched?.subsidiary?.name ?? "",
//   //       company_telephone: enriched?.subsidiary?.telephone_number ?? "",
//   //       company_email: enriched?.subsidiary?.email ?? "",
//   //       vehicle_type: enriched?.vehicle_type?.name ?? "",
//   //       vehicle_color: enriched?.driver?.vehicle?.color ?? "",
//   //       vehicle_make: enriched?.driver?.vehicle?.make ?? "",
//   //       vehicle_model: enriched?.driver?.vehicle?.model ?? "",
//   //       vehicle_number: enriched?.driver?.vehicle?.vehicle_number ?? "",
//   //       driver_name: enriched?.driver?.name ?? "",
//   //       fares: totalFare,
//   //     };

//   //     console.log("📩 Sending DISPATCH SMS...");

//   //     await sendSMSWithTemplate({
//   //       template_id: 3,
//   //       mobile: enriched.mobile,
//   //       port: 5,
//   //       data: template3Data,
//   //     });
//   //   }
//   // } catch (err) {
//   //   console.error("❌ Dispatch SMS Error:", err);
//   // }
//   return enriched;
// }

// // ---------------------------------------------------------
// // UPDATE MULTI BOOKINGS SERVICE
// // ---------------------------------------------------------
// async function updateMultiBookingsService(bookingIds, payload) {
//   const updatedBookings = [];

//   for (const bookingId of bookingIds) {
//     try {
//       console.log(`------------------------------------------`);
//       console.log(`🔄 Processing Multi Update for Booking ID: ${bookingId}`);

//       const updated = await updateBookingService(bookingId, payload);

//       if (updated) {
//         // Agar return way ki wajah se primary aur return dono aayein, toh unhein flatten kar lein
//         if (updated.booking && updated.return_booking) {
//           updatedBookings.push(updated.booking, updated.return_booking);
//         } else if (Array.isArray(updated)) {
//           updatedBookings.push(...updated);
//         } else {
//           updatedBookings.push(updated);
//         }
//       }
//     } catch (error) {
//       console.error(`Error updating booking ID ${bookingId}:`, error);
//     }
//   }

//   return updatedBookings;
// }

// // EXPORTS
// module.exports = {
//   create,
//   genRef,
//   normalizeBookingPayload,
//   updateBookingService,
//   assignDriverService,
//   assignFOBDriverService,
//   cloneOneWayBookingService,
//   assignFutureBookingDriverService,
//   updateMultiBookingsService,
// };


//CODE WITHOUT AS DIRECTED 

/////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////

const {
  pool,
  insertBookingRow,
  updateBooking,
  findBookingById,
  findBookingsById,
  getBookingDriverCustomerById,
  findBookingPairById,
} = require("../models/bookingModel");
const {
  sendBookingNotification,
  sendFOBBookingNotification,
  sendAppBookingNotification,
  sendWebBookingNotification,
  sendFutureBookingNotification,
  sendBookingUpdateNotification,
} = require("./notificationService");
const { sendBookingSMS } = require("../utils/sendBookingSMS");
const { calculateSingleFare } = require("../controllers/fareController");
const driverAppFeatureModel = require("../models/driverAppFeaturesModel");
const { sendSMSWithTemplate } = require("../services/smsService");
const { sendEmailWithTemplate } = require("../services/emailService");
const AuditModel = require("../models/auditModel");

const DEFAULT_EMPLOYEE_ID = 82;

// Helper Function: Upsert Customer safely handling Mobile & Email Conflicts
async function upsertCustomer(poolClient, payload) {
  const c = payload.customer?.[0] || payload.customer || payload;

  const name = c.name || payload.name || null;
  const email = c.email || payload.email || null;
  const mobile = c.mobile || payload.mobile || null;
  const telephone = c.telephone || payload.telephone || null;
  const companyId = c.company_id || payload.company_id || 1;

  if (!mobile && !email) {
    return payload.customer_id || null;
  }

  // 1. Pehle Check karein ke Mobile ya Email se koi customer exist karta hai ya nahi
  const checkQuery = `
    SELECT id FROM public.customers 
    WHERE company_id = $1 AND (
      (mobile IS NOT NULL AND mobile = $2) OR 
      (email IS NOT NULL AND email = $3)
    )
    LIMIT 1;
  `;
  const existing = await poolClient.query(checkQuery, [
    companyId,
    mobile,
    email,
  ]);

  if (existing.rows.length > 0) {
    // 2. Agar Customer mil gaya to usko UPDATE karein
    const existingId = existing.rows[0].id;
    const updateQuery = `
      UPDATE public.customers
      SET 
        name = COALESCE($1, name),
        email = COALESCE($2, email),
        mobile = COALESCE($3, mobile),
        telephone = COALESCE($4, telephone)
      WHERE id = $5
      RETURNING id;
    `;
    const updatedRes = await poolClient.query(updateQuery, [
      name,
      email,
      mobile,
      telephone,
      existingId,
    ]);
    return updatedRes.rows[0].id;
  } else {
    // 3. Agar Naya Customer hai to INSERT karein
    const insertQuery = `
      INSERT INTO public.customers (name, email, mobile, telephone, blacklist, company_id)
      VALUES ($1, $2, $3, $4, false, $5)
      RETURNING id;
    `;
    const insertedRes = await poolClient.query(insertQuery, [
      name,
      email,
      mobile,
      telephone,
      companyId,
    ]);
    return insertedRes.rows[0].id;
  }
}

//Helper Function: Build Email Data for Booking Confirmation
function buildEmailData(clean) {
  // Date aur Time ko merge karke {{datetime}} ke liye prepare karein
  const pickupDate = clean.pickup_date || "";
  const pickupTime = clean.pickup_time || "";
  const formattedDateTime =
    pickupDate && pickupTime
      ? `${pickupDate} ${pickupTime}`
      : pickupDate || pickupTime || "";

  // Child seat formatting (Array to string conversion)
  let childSeatStr = "";
  if (Array.isArray(clean.child_seat) && clean.child_seat.length > 0) {
    childSeatStr = clean.child_seat.join(", ");
  } else if (typeof clean.child_seat === "string") {
    childSeatStr = clean.child_seat;
  }

  return {
    reference_number: clean.reference_number || "",
    customer: clean.customer?.name || clean.name || "Customer",
    customer_email: clean.customer?.email || clean.email || "",
    customer_mobile: clean.customer?.mobile || clean.mobile || "",
    customer_telephone: clean.customer?.telephone || clean.telephone || "",

    // Carrier & Booking Details
    passengers: clean.passengers ?? "",
    luggages: clean.luggages ?? "",
    vehicle_type: clean.vehicle_type?.name || "",
    special_instructions: clean.special_instructions || "",
    child_seat: childSeatStr || "None",
    flight_number: clean.flight_number || "N/A",

    // Date / Time
    datetime: formattedDateTime,
    date: pickupDate,
    time: pickupTime,

    // Journey
    pickup: clean.pickup || "",
    dropoff: clean.dropoff || "",
    from: clean.pickup || "",
    to: clean.dropoff || "",
    pickup_door_number: clean.pickup_door_number || "",
    dropoff_door_number: clean.dropoff_door_number || "",

    // Pricing
    fares: clean.fares || clean.total_charges || "0.00",
    total_charges: clean.total_charges || "0.00",
    payment_type: clean.payment_type?.name || "Cash",

    // Subsidiary / Company Info
    company_name: clean.subsidiary?.name || "",
    company_telephone: clean.subsidiary?.telephone_number || "",
    company_email: clean.subsidiary?.email || "", // Agar database se email aa rahi ho
  };
}

//Helper Function: Paerse JSON Fields in Booking Object
const parseJSONFields = (row) => {
  if (!row) return row;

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
      } catch {
        parsed[field] = [];
      }
    }
  });

  return parsed;
};

// Helper Function: Safely convert value to nullable integer
function toNullableInt(value) {
  if (
    value === undefined ||
    value === null ||
    value === "" ||
    value === "null"
  ) {
    return null;
  }
  const num = Number(value);
  return Number.isNaN(num) ? null : num;
}

// Helper Function: Safely convert value to nullable float
function toNullableFloat(value) {
  if (
    value === undefined ||
    value === null ||
    value === "" ||
    value === "null"
  ) {
    return null;
  }
  const num = parseFloat(value);
  return Number.isNaN(num) ? null : num;
}

// Helper Function: Safely convert value to nullable boolean
function toNullableBool(value) {
  if (
    value === undefined ||
    value === null ||
    value === "" ||
    value === "null"
  ) {
    return null;
  }
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const lower = value.toLowerCase().trim();
    if (lower === "true" || lower === "1") return true;
    if (lower === "false" || lower === "0") return false;
  }
  return Boolean(value);
}

// Helper Function: Sanitize update objects so empty strings ("") don't fail PostgreSQL numeric/int/bool casts
function sanitizeUpdateFields(obj) {
  const cleaned = { ...obj };

  const numericFields = [
    "pickup_latitude",
    "pickup_longitude",
    "dropoff_latitude",
    "dropoff_longitude",
    "fares",
    "total_charges",
    "waiting_charges",
    "parking_charges",
    "extra_drop_charges",
    "congestion_charges",
    "credit_card_charges",
    "company_price",
    "miles",
    "commission",
  ];

  const intFields = [
    "booking_status_id",
    "driver_id",
    "vehicle_id",
    "vehicle_type_id",
    "pickup_location_type_id",
    "dropoff_location_type_id",
    "passengers",
    "luggages",
    "hand_luggages",
    "payment_type_id",
    "account_id",
    "department",
    "journey_type_id",
    "escort_id",
    "lead_time",
    "company_id",
  ];

  const boolFields = [
    "on_route",
    "arrived",
    "passenger_on_board",
    "completed",
    "dispatch",
    "quotation",
    "sms",
    "emailFlag",
    "emailflag",
    "meet_and_greet",
    "add_return_fare",
    "fare_meter",
    "toggle_driver_text",
    "toggle_passenger_text",
    "permanent",
  ];

  const nullableTextFields = [
    "pickup_door_number",
    "dropoff_door_number",
    "pickup_plot",
    "dropoff_plot",
    "cancelled_reason",
    "flight_number",
    "arriving_from",
  ];

  for (const key of numericFields) {
    if (key in cleaned) {
      cleaned[key] = toNullableFloat(cleaned[key]);
    }
  }

  for (const key of intFields) {
    if (key in cleaned) {
      cleaned[key] = toNullableInt(cleaned[key]);
    }
  }

  for (const key of boolFields) {
    if (key in cleaned) {
      cleaned[key] = toNullableBool(cleaned[key]);
    }
  }

  for (const key of nullableTextFields) {
    if (key in cleaned && cleaned[key] === "") {
      cleaned[key] = null;
    }
  }

  return cleaned;
}

// Helper Function: Determine if Booking Update Notification should be skipped
function shouldSkipUpdateNotification(bookingClean, payload) {
  const statusId = Number(
    payload?.booking_status_id ?? bookingClean?.booking_status_id,
  );
  const fobRaw = payload?.fob !== undefined ? payload.fob : bookingClean?.fob;
  const isFobTrue = fobRaw === true || fobRaw === "true";

  return statusId === 15 && isFobTrue;
}

// Helper Function: Resolve Fare Meter Status based on Driver Features
async function resolveDriverFareMeter(driverId, companyId, currentFareMeter) {
  if (!driverId) return currentFareMeter;

  const driverFeatures = await driverAppFeatureModel.getByDriverId(
    driverId,
    companyId,
  );

  if (driverFeatures && driverFeatures.fare_meter !== undefined) {
    return Boolean(driverFeatures.fare_meter);
  }

  // Agar feature record na mile to existing/default behavior ke mutabiq true ya currentFareMeter rakhein
  return currentFareMeter !== undefined ? Boolean(currentFareMeter) : true;
}

// ---------------------------------------------------------
// DYNAMIC REFERENCE NUMBER GENERATOR FROM DOCUMENT_NUMBERS TABLE
// ---------------------------------------------------------
async function genRef(poolClient, companyId, subsidiaryId) {
  try {
    const compId = companyId || 1;
    const subId = subsidiaryId;

    if (!subId) {
      console.warn(
        "⚠️ subsidiary_id missing for document number generation, falling back to random.",
      );
      return await fallbackRandomRef();
    }

    // 1. Fetch and lock the document number row for this company & subsidiary
    const selectQuery = `
      SELECT prefix, end_number, increment_value 
      FROM public.document_numbers 
      WHERE company_id = $1 
        AND subsidiary_id = $2 
        AND document_table = 'booking'
      FOR UPDATE;
    `;

    const docRes = await poolClient.query(selectQuery, [compId, subId]);

    if (docRes.rows.length === 0) {
      console.warn(
        `⚠️ No document number config found for subsidiary_id: ${subId}, company_id: ${compId}. Falling back.`,
      );
      return await fallbackRandomRef();
    }

    const { prefix, end_number, increment_value } = docRes.rows[0];
    const currentNumber = end_number;
    const nextNumber = currentNumber + increment_value;

    // 2. Update end_number to the next value in document_numbers table
    const updateQuery = `
      UPDATE public.document_numbers 
      SET end_number = $1, updated_at = NOW()
      WHERE company_id = $2 
        AND subsidiary_id = $3 
        AND document_table = 'booking';
    `;

    await poolClient.query(updateQuery, [nextNumber, compId, subId]);

    // 3. Return combined reference number (e.g., "NTG11111")
    return `${prefix}${currentNumber}`;
  } catch (err) {
    console.error("❌ Error generating document reference number:", err);
    throw err;
  }
}

// ---------------------------------------------------------
// FALLBACK RANDOM REFERENCE NUMBER GENERATOR IF CONFIG MISSING
// ---------------------------------------------------------
async function fallbackRandomRef() {
  let ref;
  let exists = true;
  while (exists) {
    const digits = Math.floor(10000 + Math.random() * 90000).toString();
    ref = "NTG" + digits;
    const checkQuery = `SELECT reference_number FROM bookings WHERE reference_number = $1 LIMIT 1`;
    const result = await pool.query(checkQuery, [ref]);
    if (result.rows.length === 0) exists = false;
  }
  return ref;
}

// ---------------------------------------------------------
// NORMALIZE BOOKING PAYLOAD
// ---------------------------------------------------------
async function normalizeBookingPayload(poolClient, src) {
  const b = { ...src };

  const jsonFields = [
    "viapoints",
    "restricted_drivers",
    "child_seat",
    "notes",
    "skipped_bookings",
    "driver_attributes",
  ];

  for (const f of jsonFields) {
    if (b[f] !== undefined && b[f] !== null) {
      b[f] = typeof b[f] === "string" ? b[f] : JSON.stringify(b[f]);
    } else {
      b[f] = "[]";
    }
  }

  // Integer fields
  const intFields = [
    "journey_type_id",
    "account_id",
    "vehicle_type_id",
    "vehicle_id",
    "driver_id",
    "passengers",
    "luggages",
    "hand_luggages",
    "payment_type_id",
    "subsidiary_id",
    "booking_status_id",
    "booking_type_id",
    "employee_id",
    "department",
    "escort_id",
    "multi_booking_id",
    "associated_booking",
    "company_id",
  ];

  intFields.forEach((field) => {
    if (b[field] !== undefined) {
      b[field] = toNullableInt(b[field]);
    }
  });

  // Float fields
  const floatFields = [
    "fares",
    "total_charges",
    "company_price",
    "parking_charges",
    "waiting_charges",
    "extra_drop_charges",
    "credit_card_charges",
    "congestion_charges",
    "miles",
    "pickup_latitude",
    "pickup_longitude",
    "dropoff_latitude",
    "dropoff_longitude",
  ];

  floatFields.forEach((field) => {
    if (b[field] !== undefined) {
      b[field] = toNullableFloat(b[field]);
    }
  });

  b.quotation = b.quotation || false;
  b.quoted = b.quoted || false;
  b.commission = b.commission === undefined ? true : !!b.commission;
  b.on_route = false;
  b.employee_id = b.employee_id || DEFAULT_EMPLOYEE_ID;

  // 🔥 Generate Reference Number from document_numbers table using transaction client
  if (!b.reference_number) {
    b.reference_number = await genRef(
      poolClient,
      b.company_id,
      b.subsidiary_id,
    );
  }
  if (b.total_charges === undefined || b.total_charges === null) {
    b.total_charges = b.fares ?? 0;
  }

  if (b.emailFlag !== undefined) {
    b.emailflag = b.emailFlag;
    delete b.emailFlag;
  }

  return b;
}

// ---------------------------------------------------------
// INSERT BOOKING ROW
// ---------------------------------------------------------
async function createBookingRow(pool, bookingObj) {
  // List of allowed DB columns
  const allowed = [
    "reference_number",
    "subsidiary_id",
    "booking_type_id",
    "booking_status_id",
    "journey_type_id",
    "account_id",
    "customer_id",
    "employee_id",
    "pickup",
    "dropoff",
    "pickup_date",
    "pickup_time",
    "dropoff_date",
    "dropoff_time",
    "pickup_door_number",
    "dropoff_door_number",
    "pickup_plot",
    "dropoff_plot",
    "pickup_location_type_id",
    "dropoff_location_type_id",
    "pickup_latitude",
    "pickup_longitude",
    "dropoff_latitude",
    "dropoff_longitude",
    "viapoints",
    "restricted_drivers",
    "flight_number",
    "arriving_from",
    "vehicle_type_id",
    "vehicle_id",
    "driver_id",
    "passengers",
    "luggages",
    "hand_luggages",
    "child_seat",
    "name",
    "email",
    "mobile",
    "telephone",
    "lead_time",
    "notes",
    "special_instructions",
    "payment_type_id",
    "company_price",
    "fares",
    "total_charges",
    "parking_charges",
    "waiting_charges",
    "extra_drop_charges",
    "credit_card_charges",
    "congestion_charges",
    "miles",
    "meet_and_greet",
    "department",
    "escort_id",
    "order_number",
    "booked_by",
    "add_return_fare",
    "fare_meter_status",
    "fare_meter",
    "quotation",
    "quoted",
    "dispatch",
    "dispatch_as",
    "sms",
    "emailflag",
    "trash",
    "hidden",
    "multi_booking_id",
    "associated_booking",
    "invoice_status",
    "commission_status",
    "commission",
    "skipped_bookings",
    "permanent",
    "toggle_driver_text",
    "toggle_passenger_text",
    "cancelled_reason",
    "booking_source",
    "on_route",
    "arrived",
    "passenger_on_board",
    "completed",
    "controller_completed",
    "driver_waiting_time",
    "dispatched_at",
    "booked_at",
    "stripe_customer_id",
    "stripe_payment_id",
    "invoice_number",
    "initial_subsidiary_id",
    "eta",
    "company_id",
    "driver_attributes",
  ];

  // 🔥 FIX: Properly DEFINE row before using it
  const row = {};
  for (const k of allowed) {
    if (
      Object.prototype.hasOwnProperty.call(bookingObj, k) &&
      bookingObj[k] !== undefined
    ) {
      row[k] = bookingObj[k];
    }
  }

  // defaults
  if (!row.booked_at) row.booked_at = new Date();
  if (row.multi_booking_id === undefined) row.multi_booking_id = 0;

  // INSERT
  console.log("INSERTING EMPLOYEE ID BEFORE:", row.employee_id);
  const inserted = await insertBookingRow(pool, row);
  console.log("INSERTING EMPLOYEE ID AFTER:", row.employee_id);

  // 🔥 SAFE AUDIT LOG CREATION
  try {
    await AuditModel.createAuditLog({
      type: "booking",
      operation: "activity",
      previous: [],
      next: ["booking created"],
      // Agar employee_id invalid ya foreign key error de, toh ise safe rakhein
      employee_id: inserted.employee_id ? Number(inserted.employee_id) : null,
      booking_id: inserted.id,
      driver_id: inserted.driver_id ? Number(inserted.driver_id) : null,
      company_id: inserted.company_id ? Number(inserted.company_id) : 1,
    });
    console.log("✅ Audit Log Created for Booking ID:", inserted.id);
  } catch (auditErr) {
    console.error("❌ Audit Log Error on Create (Ignored):", auditErr.message);
  }

  return inserted;
}

// ---------------------------------------------------------
// CREATE SIMPLE BOOKING
// ---------------------------------------------------------
async function createSimpleBooking(payload) {
  try {
    await pool.query("BEGIN");

    let customerId = payload.customer_id || null;

    // 🔥 Customer Upsert Logic (Insert if new, Update details if mobile exists)
    if (!customerId) {
      customerId = await upsertCustomer(pool, payload);
    }
    if (payload.driver_id) {
      const driverFeatures = await driverAppFeatureModel.getByDriverId(
        payload.driver_id,
        payload.company_id,
      );

      if (driverFeatures) {
        payload.fare_meter = !!driverFeatures.fare_meter;
      } else {
        // Agar record hi nahi mila to default true rakh do
        payload.fare_meter = true;
      }
    }
    const normalized = await normalizeBookingPayload(pool, payload);
    if (customerId) normalized.customer_id = customerId;

    // Set dispatched_at here if driver exists to keep DB operations inside transaction
    if (normalized.driver_id) {
      normalized.dispatched_at = new Date();

      // Update Booking Status ID 1(Waiting) to 2(Pending) if driver is assigned
      normalized.booking_status_id = 2; // Pending
    }

    const inserted = await createBookingRow(pool, normalized);
    console.log("BOOKING INSERTED", inserted.id);

    // Commit database state FIRST
    await pool.query("COMMIT");
    console.log("BOOKING COMMITTED", inserted.id);

    // READ & SEND DATA AFTER COMMIT (DB is now consistent)
    const enriched = await getBookingDriverCustomerById(inserted.id);

    if (!enriched) {
      throw new Error(
        `Booking ${inserted.id} committed, but post-commit fetch returned null`,
      );
    }

    const clean = parseJSONFields(enriched);

    console.log("BOOKING DATA FOR SENDING SMS: ", clean);

    // Run notifications asynchronously after commit WITH EMAIL SUPPORT
    try {
      // 1. SEND SMS
      await sendBookingSMS(clean);

      // 📧 2. SEND EMAIL (Check: emailflag is true and email present)
      if (clean.emailflag && (clean.email || clean.customer?.email)) {
        const recipientEmail = clean.email || clean.customer?.email;
        const templateData = buildEmailData(clean);

        console.log("📩 Sending Confirmation Email to:", recipientEmail);

        await sendEmailWithTemplate({
          subsidiaryId: clean.subsidiary_id || payload?.subsidiary_id || null, // 👈 Subsidiary ID
          company_id: clean.company_id || payload?.company_id || 1, // 👈 Company ID (Fallback)
          template_id: 9, // Booking Confirmation Email Template ID (DB se)
          to: recipientEmail,
          data: templateData,
        });
      }

      // 3. SEND NOTIFICATION TO DRIVER
      if (clean.driver_id) {
        await sendBookingNotification(clean.driver_id, clean);
        //Create Booking Audit Log for Driver Assignment
        try {
          await AuditModel.createAuditLog({
            type: "booking",
            operation: "activity",
            previous: [],
            next: ["booking dispatch"],
            employee_id: clean.employee_id || null, // Request user ya existing employee id
            booking_id: clean.id,
            driver_id: clean.driver_id || null,
            company_id: payload.company_id || 1,
          });
        } catch (auditErr) {
          console.error("❌ Audit Log Error on Status Update:", auditErr);
        }
      }

      // 4. SEND NOTIFICATION TO WEB IF BOOKING SOURCE IS APP
      if (clean.booking_source === "app") {
        await sendAppBookingNotification(clean, payload.company_id);
      }

      // 5. SEND NOTIFICATION TO WEB IF BOOKING SOURCE IS WEB
      if (clean.booking_source === "web") {
        await sendWebBookingNotification(clean, payload.company_id);
      }
    } catch (notifErr) {
      console.error(
        "NOTIFICATION / SMS / EMAIL ERROR (Booking saved):",
        notifErr,
      );
    }

    return { bookings: [clean] };
  } catch (err) {
    console.error("ROLLBACK ERROR", err);
    await pool.query("ROLLBACK");
    throw err;
  }
}

// ---------------------------------------------------------
// RETURN WAY BOOKING (Journey Type = 3)
// ---------------------------------------------------------
async function createReturnWayBooking(payload) {
  try {
    await pool.query("BEGIN");

    /* ---------------- CUSTOMER ---------------- */
    let customerId = payload.customer_id || null;

    // 🔥 Customer Upsert Logic (Insert if new, Update details if mobile exists)
    if (!customerId) {
      customerId = await upsertCustomer(pool, payload);
    }

    /* ---------------- FARE METER FROM DRIVER FEATURES ---------------- */
    let outboundFareMeter = payload.fare_meter;
    if (payload.driver_id) {
      const outboundFeatures = await driverAppFeatureModel.getByDriverId(
        payload.driver_id,
        payload.company_id,
      );
      outboundFareMeter = outboundFeatures
        ? Boolean(outboundFeatures.fare_meter)
        : true;
    }

    const returnDriverId = payload.return_driver_id ?? payload.driver_id;
    let returnFareMeter = payload.return_fare_meter ?? outboundFareMeter;
    if (returnDriverId) {
      const returnFeatures = await driverAppFeatureModel.getByDriverId(
        returnDriverId,
        payload.company_id,
      );
      returnFareMeter = returnFeatures
        ? Boolean(returnFeatures.fare_meter)
        : true;
    }

    /* ---------------- OUTBOUND ---------------- */
    // 🔥 FIX: Pehla argument poolClient (pool) hona chahiye, baqi payload spread karein
    const outboundPayload = {
      ...payload,
      journey_type_id: 3,
      fare_meter: outboundFareMeter ?? false,
    };
    const outbound = await normalizeBookingPayload(pool, outboundPayload);

    outbound.customer_id = customerId;
    outbound.reference_number = await genRef(
      pool,
      payload.company_id,
      payload.subsidiary_id,
    );

    // Driver notification timestamp update directly inside transaction
    if (outbound.driver_id) {
      outbound.dispatched_at = new Date();
    }

    const outboundInserted = await createBookingRow(pool, outbound);

    /* ---------------- RETURN ---------------- */
    const returnPayload = {
      ...payload,

      pickup: payload.return_pickup,
      dropoff: payload.return_dropoff,

      arriving_from: payload.return_arriving_from,
      flight_number: payload.return_flight_number,

      pickup_latitude: payload.return_pickup_latitude,
      pickup_longitude: payload.return_pickup_longitude,
      dropoff_latitude: payload.return_dropoff_latitude,
      dropoff_longitude: payload.return_dropoff_longitude,
      pickup_date: payload.return_pickup_date,
      pickup_time: payload.return_pickup_time,

      pickup_door_number: payload.return_pickup_door_number,
      dropoff_door_number: payload.return_dropoff_door_number,

      pickup_plot: payload.return_pickup_plot,
      dropoff_plot: payload.return_dropoff_plot,

      pickup_location_type_id: payload.return_pickup_location_type_id,
      dropoff_location_type_id: payload.return_dropoff_location_type_id,

      viapoints: payload.return_viapoints || [],
      driver_attributes: payload.driver_attributes || [],
      notes: payload.return_notes || [],
      special_instructions: payload.return_special_instructions,

      fares: payload.return_fare,
      company_price: payload.return_company_price,
      waiting_charges: payload.return_waiting_charges,
      parking_charges: payload.return_parking_charges,
      congestion_charges: payload.return_congestion_charges,
      extra_drop_charges: payload.return_extra_drop_charges,
      meet_and_greet: payload.return_meet_and_greet,
      total_charges: payload.return_total_charges || payload.return_fare,

      vehicle_type_id: payload.return_vehicle_type_id,
      driver_id: payload.return_driver_id,
      associated_booking: outboundInserted.id,
      journey_type_id: 3,
      fare_meter: returnFareMeter ?? false,
    };

    const normalizedReturn = await normalizeBookingPayload(pool, returnPayload);
    normalizedReturn.customer_id = customerId;
    normalizedReturn.reference_number = await genRef(
      pool,
      payload.company_id,
      payload.subsidiary_id,
    );

    if (normalizedReturn.driver_id) {
      normalizedReturn.dispatched_at = new Date();
    }

    const returnInserted = await createBookingRow(pool, normalizedReturn);

    /* ---------------- COMMIT TRANSACTION FIRST ---------------- */
    await pool.query("COMMIT");
    console.log(
      "RETURN-WAY BOOKINGS COMMITTED",
      outboundInserted.id,
      returnInserted.id,
    );

    /* ---------------- READ ENRICHED DATA POST-COMMIT ---------------- */
    const outboundEnriched = parseJSONFields(
      await getBookingDriverCustomerById(outboundInserted.id),
    );
    const returnEnriched = parseJSONFields(
      await getBookingDriverCustomerById(returnInserted.id),
    );

    /* ---------------- ASYNCHRONOUS NOTIFICATIONS (SAFE) ---------------- */
    try {
      // 1. OUTBOUND & RETURN SMS
      await sendBookingSMS(outboundEnriched);
      await sendBookingSMS(returnEnriched);

      // 2. DRIVER NOTIFICATIONS
      if (outboundEnriched.driver_id) {
        await sendBookingNotification(
          outboundEnriched.driver_id,
          outboundEnriched,
        );
      }

      if (returnEnriched.driver_id) {
        await sendBookingNotification(returnEnriched.driver_id, returnEnriched);
      }

      // 3. WEB / APP SOURCE NOTIFICATIONS
      if (outboundEnriched.booking_source === "web") {
        await sendWebBookingNotification(outboundEnriched, payload.company_id);
      } else if (outboundEnriched.booking_source === "app") {
        await sendAppBookingNotification(outboundEnriched, payload.company_id);
      }
    } catch (notifErr) {
      // Catch notification delivery issues without breaking response or rolling back
      console.error("NOTIFICATION / SMS ERROR (Bookings saved):", notifErr);
    }
    return {
      bookings: [outboundEnriched],
      return_booking: [returnEnriched],
    };
  } catch (err) {
    console.error("RETURN WAY BOOKING ROLLBACK ERROR:", err);
    await pool.query("ROLLBACK");
    throw err;
  }
}

//
// ---------------------------------------------------------
// MULTI VEHICLE BOOKING SERVICE
// ---------------------------------------------------------
async function createMultiVehicleBooking(payload) {
  try {
    await pool.query("BEGIN");

    // -----------------------------
    // CREATE / FETCH CUSTOMER
    // -----------------------------
    let customerId = payload.customer_id || null;

    if (!customerId) {
      customerId = await upsertCustomer(pool, payload);
    }

    // -----------------------------
    // INSERT BOOKINGS PER VEHICLE
    // -----------------------------
    const createdBookingIds = [];

    for (const vehicle of payload.multi_vehicle) {
      if (vehicle.exclude === true) continue;

      const bookingRow = {
        ...payload,
        vehicle_type_id: vehicle.vehicle_type,
      };

      // Remove non-DB fields
      delete bookingRow.multi_vehicle;
      delete bookingRow.multi_reservation;

      // Normalize payload
      const normalized = await normalizeBookingPayload(pool, bookingRow);

      normalized.customer_id = customerId;
      normalized.reference_number = await genRef(
        pool,
        payload.company_id,
        payload.subsidiary_id,
      );

      // INSERT
      const inserted = await createBookingRow(pool, normalized);
      createdBookingIds.push(inserted.id);
    }

    // -----------------------------
    // FETCH ENRICHED BOOKINGS
    // -----------------------------
    const enrichedBookings = [];

    for (const id of createdBookingIds) {
      const res = await getBookingDriverCustomerById(id);
      const parsed = parseJSONFields(res);
      enrichedBookings.push(parsed);
    }

    await pool.query("COMMIT");

    return {
      status: true,
      bookings: enrichedBookings,
    };
  } catch (err) {
    await pool.query("ROLLBACK");
    throw err;
  }
}

// ---------------------------------------------------------
// CREATE MULTI BOOKINGS
// ---------------------------------------------------------
async function createMultiBookings(payload) {
  return createMultiVehicleBooking(payload);
}

// ---------------------------------------------------------
// MULTI RESERVATION WITH RETURN WAY BOOKING
// ---------------------------------------------------------
async function createMultiReservationBooking(payload) {
  try {
    await pool.query("BEGIN");

    /* -----------------------------
     * CREATE / FETCH CUSTOMER
     * ----------------------------- */
    const customerPayload = payload.customer?.[0] || payload.customer;
    let customerId = payload.customer_id || null;

    if (!customerId) {
      customerId = await upsertCustomer(pool, payload);
    }

    /* -----------------------------
     * INSERT BOOKINGS
     * ----------------------------- */
    const createdBookingIds = [];

    let multiBookingId = null;
    /* ==========================
     MULTI RESERVATION WITH FARE
  ========================== */
    for (const mr of payload.multi_reservation) {
      if (mr.exclude === true) continue;

      /* ==========================
     OUTBOUND BOOKING
  ========================== */

      const outboundClone = { ...payload };

      outboundClone.pickup = payload.pickup;
      outboundClone.dropoff = payload.dropoff;

      outboundClone.pickup_date = mr.pickup_date;
      outboundClone.pickup_time = mr.pickup_time;

      delete outboundClone.multi_reservation;
      delete outboundClone.multi_vehicle;

      /* ---- CALCULATE OUTBOUND FARE ---- */
      const outboundFare = await calculateSingleFare({
        ...outboundClone,
        pickup_date: mr.pickup_date,
        pickup_time: mr.pickup_time,
        journey_type_id: 3,
      });

      outboundClone.fares = outboundFare.fare;
      outboundClone.total_charges = outboundFare.total_fare;

      const normalizedOutbound = await normalizeBookingPayload(
        pool,
        outboundClone,
      );

      normalizedOutbound.customer_id = customerId;
      normalizedOutbound.reference_number = await genRef(
        pool,
        payload.company_id,
        payload.subsidiary_id,
      );

      // IMPORTANT:
      // First booking ka multi_booking_id pehle set nahi hoga.
      // Pehle booking INSERT hogi aur uska actual ID milega.
      delete normalizedOutbound.multi_booking_id;

      const outboundInserted = await createBookingRow(pool, normalizedOutbound);

      // First booking ka actual ID hi multi_booking_id hoga
      if (multiBookingId === null) {
        multiBookingId = Number(outboundInserted.id);

        // First booking ko usi ki ID ke saath update karo
        await pool.query(
          `UPDATE bookings
     SET multi_booking_id = $1
     WHERE id = $1`,
          [multiBookingId],
        );
      } else {
        // Baqi outbound bookings ko same group ID do
        await pool.query(
          `UPDATE bookings
     SET multi_booking_id = $1
     WHERE id = $2`,
          [multiBookingId, outboundInserted.id],
        );
      }

      createdBookingIds.push(outboundInserted.id);

      /* ==========================
        RETURN BOOKING
      ========================== */

      const shouldCreateReturn =
        Number(payload.journey_type_id) === 3 && mr.return_pickup_time;

      if (shouldCreateReturn) {
        const returnClone = {
          ...payload,

          pickup: payload.return_pickup,
          dropoff: payload.return_dropoff,

          pickup_date: mr.pickup_date,
          pickup_time: mr.return_pickup_time,

          pickup_plot_id: payload.return_pickup_plot_id,
          dropoff_plot_id: payload.return_dropoff_plot_id,

          vehicle_type_id:
            payload.return_vehicle_type_id || payload.vehicle_type_id,

          associated_booking: outboundInserted.id,
          journey_type_id: 3,
        };

        delete returnClone.multi_reservation;
        delete returnClone.multi_vehicle;

        /* ---- CALCULATE RETURN FARE ---- */
        const returnFare = await calculateSingleFare({
          ...returnClone,
          pickup_date: mr.pickup_date,
          pickup_time: mr.return_pickup_time,
          journey_type_id: 1,
        });

        returnClone.fares = returnFare.fare;
        returnClone.total_charges = returnFare.total_fare;

        const normalizedReturn = await normalizeBookingPayload(
          pool,
          returnClone,
        );

        normalizedReturn.customer_id = customerId;
        normalizedReturn.multi_booking_id = multiBookingId;
        normalizedReturn.reference_number = await genRef(
          pool,
          payload.company_id,
          payload.subsidiary_id,
        );

        const returnInserted = await createBookingRow(pool, normalizedReturn);

        createdBookingIds.push(returnInserted.id);
      }
    }

    /* -----------------------------
     * FETCH ENRICHED BOOKINGS
     * ----------------------------- */
    const enrichedBookings = [];

    for (const id of createdBookingIds) {
      const res = await getBookingDriverCustomerById(id);
      enrichedBookings.push(parseJSONFields(res));
    }

    await pool.query("COMMIT");

    // ✅ Poore multi-reservation ke liye sirf ek SMS bhejein
    try {
      if (enrichedBookings.length > 0) {
        const firstBookingWithRange = {
          ...enrichedBookings[0],
          multi_reservation: payload.multi_reservation,
        };

        await sendBookingSMS(firstBookingWithRange);

        // Optional: Agar har assigned driver ko notification bhejni ho
        for (const b of enrichedBookings) {
          if (b.driver_id) {
            await sendBookingNotification(b.driver_id, b);
          }
        }
      }
    } catch (notifErr) {
      console.error(
        "❌ Multi-Reservation SMS / Notification Error (Bookings saved):",
        notifErr,
      );
    }

    return {
      status: true,
      bookings: enrichedBookings,
    };
  } catch (err) {
    await pool.query("ROLLBACK");
    throw err;
  }
}

// ---------------------------------------------------------
// MAIN CONTROLLER FOR CREATE BOOKING
// ---------------------------------------------------------
async function create(payload) {
  // Force parse multi_reservation if string
  if (typeof payload.multi_reservation === "string") {
    try {
      payload.multi_reservation = JSON.parse(payload.multi_reservation);
    } catch {
      payload.multi_reservation = [];
    }
  }

  // Force parse multi_vehicle if it is coming as string
  if (typeof payload.multi_vehicle === "string") {
    try {
      payload.multi_vehicle = JSON.parse(payload.multi_vehicle);
    } catch {
      payload.multi_vehicle = [];
    }
  }

  // -------------------------
  // MULTI RESERVATION
  // -------------------------
  if (
    Array.isArray(payload.multi_reservation) &&
    payload.multi_reservation.length > 0
  ) {
    payload.multi_reservation = payload.multi_reservation.filter(
      (b) => !b.exclude,
    );

    if (payload.multi_reservation.length === 0)
      throw new Error("All multi reservations excluded — nothing to insert.");

    return createMultiReservationBooking(payload);
  }

  // -------------------------
  // MULTI VEHICLE
  // -------------------------
  if (
    Array.isArray(payload.multi_vehicle) &&
    payload.multi_vehicle.length > 0
  ) {
    payload.multi_vehicle = payload.multi_vehicle.filter((v) => !v.exclude);

    if (payload.multi_vehicle.length === 0)
      throw new Error("All vehicles excluded — nothing to insert.");

    return createMultiVehicleBooking(payload);
  }

  // -------------------------
  // MULTI BOOKINGS (OLD)
  // -------------------------
  if (Array.isArray(payload.booking) && payload.booking.length > 0) {
    if (payload.booking_type_id === 2 || payload.booking_type_id == "2") {
      return createMultiBookings(payload);
    } else {
      return createMultiVehicleBooking(payload);
    }
  }
  // -------------------------
  // RETURN WAY (Journey Type = 3)
  // -------------------------
  if (payload.journey_type_id === 3 || payload.journey_type_id == "3") {
    return createReturnWayBooking(payload);
  }

  // Two-way Bookings
  if (payload.journey_type_id === 2 || payload.journey_type_id == "2") {
    return createSimpleBooking(payload);
  }

  // Simple Bookings
  return createSimpleBooking(payload);
}

// ---------------------------------------------------------
// UPDATE BOOKING BY ID
// SUPPORTS NORMAL + RETURN WAY BOOKINGS
// ---------------------------------------------------------
async function updateBookingService(bookingId, payload) {
  const COMPLETED_STATUS_ID = 11;

  // =====================================================
  // 1. FIND BOOKING + ASSOCIATED BOOKING
  // =====================================================

  const bookingPair = await findBookingPairById(bookingId);

  if (!bookingPair || bookingPair.length === 0) {
    return null;
  }

  // -----------------------------------------------------
  // Find primary/outbound booking
  // associated_booking = null
  // -----------------------------------------------------

  const primaryBooking =
    bookingPair.find(
      (booking) =>
        booking.associated_booking === null ||
        booking.associated_booking === undefined,
    ) || bookingPair[0];

  // -----------------------------------------------------
  // Find associated/return booking
  // -----------------------------------------------------

  const returnBooking =
    bookingPair.find(
      (booking) =>
        Number(booking.associated_booking) === Number(primaryBooking.id),
    ) || null;

  const oldReturnDriverId = returnBooking ? returnBooking.driver_id : null;

  const isEditingReturnLeg =
    Boolean(returnBooking) && Number(bookingId) === Number(returnBooking.id);

  const hasExplicitReturnPayload = Object.keys(payload).some(
    (key) => key.startsWith("return_") && payload[key] !== undefined,
  );

  // Agar return booking ID (e.g. 2684) par edit aaya aur payload mein return_* keys nahi hain,
  // to sirf requested return booking ID ko update karein (primary ko touch na karein).
  const shouldUpdatePrimary = !(
    isEditingReturnLeg && !hasExplicitReturnPayload
  );

  console.log("==========================================");
  console.log("EDIT BOOKING ID:", bookingId);
  console.log("PRIMARY BOOKING ID:", primaryBooking.id);
  console.log("RETURN BOOKING ID:", returnBooking ? returnBooking.id : null);
  console.log("JOURNEY TYPE:", payload.journey_type_id);
  console.log("==========================================");

  // =====================================================
  // 2. CHECK COMPLETED
  // =====================================================

  const isCompleted =
    Number(primaryBooking.booking_status_id) === COMPLETED_STATUS_ID;

  // =====================================================
  // 3. ALLOWED NORMAL BOOKING FIELDS
  // =====================================================

  const allowed = [
    // Booking operational
    "booking_status_id",
    "driver_id",
    "vehicle_id",
    "vehicle_type_id",

    // Locations
    "pickup",
    "dropoff",
    "pickup_date",
    "pickup_time",
    "dropoff_date",
    "dropoff_time",
    "pickup_latitude",
    "pickup_longitude",
    "dropoff_latitude",
    "dropoff_longitude",
    "pickup_door_number",
    "dropoff_door_number",
    "pickup_plot",
    "dropoff_plot",
    "pickup_location_type_id",
    "dropoff_location_type_id",

    // JSON
    "viapoints",
    "restricted_drivers",
    "child_seat",
    "notes",
    "driver_attributes",

    // Passenger
    "passengers",
    "luggages",
    "hand_luggages",
    "name",
    "email",
    "mobile",
    "telephone",

    // Booking
    "special_instructions",
    "fares",
    "total_charges",
    "waiting_charges",
    "parking_charges",
    "extra_drop_charges",
    "congestion_charges",
    "credit_card_charges",
    "company_price",
    "eta",
    "miles",

    // Payment
    "payment_type_id",
    "account_id",

    // Status
    "on_route",
    "arrived",
    "passenger_on_board",
    "completed",
    "cancelled_reason",

    // Dispatch
    "dispatch",
    "dispatch_as",

    // Other
    "department",
    "journey_type_id",
    // "booking_type_id",
    "booking_source",
    "quotation",
    "sms",
    "emailFlag",
    "escort_id",
    "meet_and_greet",
    "add_return_fare",
    "fare_meter_status",
    "fare_meter",
    "toggle_driver_text",
    "toggle_passenger_text",
    "permanent",
    "flight_number",
    "arriving_from",

    // Finance
    "invoice_status",
    "commission_status",
    "commission",

    // Misc
    "skipped_bookings",
    "booked_by",
    "lead_time",
    "company_id",
  ];

  // =====================================================
  // 4. CREATE NORMAL/OUTBOUND UPDATES
  // =====================================================

  const updates = {};

  for (const key of allowed) {
    if (payload[key] !== undefined) {
      updates[key] = payload[key];
    }
  }

  // =====================================================
  // 5. JSON STRINGIFY NORMAL BOOKING FIELDS
  // =====================================================

  const jsonFields = [
    "viapoints",
    "restricted_drivers",
    "child_seat",
    "notes",
    "skipped_bookings",
    "driver_attributes",
  ];

  for (const field of jsonFields) {
    if (updates[field] !== undefined) {
      updates[field] =
        typeof updates[field] === "string"
          ? updates[field]
          : JSON.stringify(updates[field]);
    }
  }

  // Sanitize empty strings ("") -> null before audit tracking & DB update
  Object.assign(updates, sanitizeUpdateFields(updates));

  // =====================================================
  // 5.5 DYNAMIC AUDIT CHANGES TRACKING (PREVIOUS VS NEXT)
  // =====================================================
  const changesPrevious = [];
  const changesNext = [];

  if (shouldUpdatePrimary) {
    for (const key of Object.keys(updates)) {
      const oldValue = primaryBooking[key];
      const newValue = updates[key];

      const oldStr =
        oldValue !== null && oldValue !== undefined
          ? String(oldValue).trim()
          : "";
      const newStr =
        newValue !== null && newValue !== undefined
          ? String(newValue).trim()
          : "";

      if (oldStr !== newStr) {
        changesPrevious.push(`${key}: ${oldStr || "-"}`);
        changesNext.push(`${key}: ${newStr || "-"}`);
      }
    }
  }

  // =====================================================
  // 6. JOURNEY TYPE 3 = RETURN WAY
  // =====================================================

  let returnChanged = false;

  if (Number(payload.journey_type_id) === 3 && returnBooking) {
    console.log("🔄 RETURN WAY EDIT DETECTED");

    // ===================================================
    // RETURN BOOKING UPDATES
    // ===================================================

    const returnUpdates = {};

    if (hasExplicitReturnPayload) {
      // Locations
      if (payload.return_pickup !== undefined) {
        returnUpdates.pickup = payload.return_pickup;
      }
      if (payload.return_dropoff !== undefined) {
        returnUpdates.dropoff = payload.return_dropoff;
      }
      if (payload.return_pickup_latitude !== undefined) {
        returnUpdates.pickup_latitude = payload.return_pickup_latitude;
      }
      if (payload.return_pickup_longitude !== undefined) {
        returnUpdates.pickup_longitude = payload.return_pickup_longitude;
      }
      if (payload.return_dropoff_latitude !== undefined) {
        returnUpdates.dropoff_latitude = payload.return_dropoff_latitude;
      }
      if (payload.return_dropoff_longitude !== undefined) {
        returnUpdates.dropoff_longitude = payload.return_dropoff_longitude;
      }
      if (payload.return_pickup_door_number !== undefined) {
        returnUpdates.pickup_door_number = payload.return_pickup_door_number;
      }
      if (payload.return_dropoff_door_number !== undefined) {
        returnUpdates.dropoff_door_number = payload.return_dropoff_door_number;
      }
      if (payload.return_pickup_plot !== undefined) {
        returnUpdates.pickup_plot = payload.return_pickup_plot;
      }
      if (payload.return_dropoff_plot !== undefined) {
        returnUpdates.dropoff_plot = payload.return_dropoff_plot;
      }
      if (payload.return_pickup_location_type_id !== undefined) {
        returnUpdates.pickup_location_type_id =
          payload.return_pickup_location_type_id;
      }
      if (payload.return_dropoff_location_type_id !== undefined) {
        returnUpdates.dropoff_location_type_id =
          payload.return_dropoff_location_type_id;
      }

      // Date / Time
      if (payload.return_pickup_date !== undefined) {
        returnUpdates.pickup_date = payload.return_pickup_date;
      }
      if (payload.return_pickup_time !== undefined) {
        returnUpdates.pickup_time = payload.return_pickup_time;
      }

      // Return Flight
      if (payload.return_flight_number !== undefined) {
        returnUpdates.flight_number = payload.return_flight_number;
      }
      if (payload.return_arriving_from !== undefined) {
        returnUpdates.arriving_from = payload.return_arriving_from;
      }

      // Return Via Points
      if (payload.return_viapoints !== undefined) {
        returnUpdates.viapoints =
          typeof payload.return_viapoints === "string"
            ? payload.return_viapoints
            : JSON.stringify(payload.return_viapoints);
      }

      // Return Notes
      if (payload.return_notes !== undefined) {
        returnUpdates.notes =
          typeof payload.return_notes === "string"
            ? payload.return_notes
            : JSON.stringify(payload.return_notes);
      }

      // Return Driver Attributes
      if (payload.driver_attributes !== undefined) {
        returnUpdates.driver_attributes =
          typeof payload.driver_attributes === "string"
            ? payload.driver_attributes
            : JSON.stringify(payload.driver_attributes);
      }

      // Return Special Instructions
      if (payload.return_special_instructions !== undefined) {
        returnUpdates.special_instructions =
          payload.return_special_instructions;
      }

      // Return Vehicle
      if (payload.return_vehicle_type_id !== undefined) {
        returnUpdates.vehicle_type_id = payload.return_vehicle_type_id;
      }
      if (payload.return_vehicle_id !== undefined) {
        returnUpdates.vehicle_id = payload.return_vehicle_id;
      }
      if (payload.return_driver_id !== undefined) {
        returnUpdates.driver_id = payload.return_driver_id;
      }

      // Return Fare
      if (payload.return_fare !== undefined) {
        returnUpdates.fares = payload.return_fare;
      }
      if (payload.return_company_price !== undefined) {
        returnUpdates.company_price = payload.return_company_price;
      }
      if (payload.return_total_charges !== undefined) {
        returnUpdates.total_charges = payload.return_total_charges;
      }
      if (payload.return_waiting_charges !== undefined) {
        returnUpdates.waiting_charges = payload.return_waiting_charges;
      }
      if (payload.return_parking_charges !== undefined) {
        returnUpdates.parking_charges = payload.return_parking_charges;
      }
      if (payload.return_extra_drop_charges !== undefined) {
        returnUpdates.extra_drop_charges = payload.return_extra_drop_charges;
      }
      if (payload.return_congestion_charges !== undefined) {
        returnUpdates.congestion_charges = payload.return_congestion_charges;
      }
      if (payload.return_credit_card_charges !== undefined) {
        returnUpdates.credit_card_charges = payload.return_credit_card_charges;
      }
      if (payload.return_meet_and_greet !== undefined) {
        returnUpdates.meet_and_greet = payload.return_meet_and_greet;
      }

      // Return Passenger / Common Fields
      if (payload.return_passengers !== undefined) {
        returnUpdates.passengers = payload.return_passengers;
      }
      if (payload.return_luggages !== undefined) {
        returnUpdates.luggages = payload.return_luggages;
      }
      if (payload.return_hand_luggages !== undefined) {
        returnUpdates.hand_luggages = payload.return_hand_luggages;
      }
      if (payload.return_child_seat !== undefined) {
        returnUpdates.child_seat =
          typeof payload.return_child_seat === "string"
            ? payload.return_child_seat
            : JSON.stringify(payload.return_child_seat);
      }

      // Return Payment
      if (payload.return_payment_type_id !== undefined) {
        returnUpdates.payment_type_id = payload.return_payment_type_id;
      }

      // Return Lead Time
      if (payload.return_lead_time !== undefined) {
        returnUpdates.lead_time = payload.return_lead_time;
      }
    } else if (isEditingReturnLeg) {
      // Return booking ID par edit aaya aur payload mein return_* nahi aaya:
      // Allowed fields ko sirf returnBooking par apply karein
      for (const key of allowed) {
        if (payload[key] !== undefined) {
          returnUpdates[key] = payload[key];
        }
      }

      for (const field of jsonFields) {
        if (returnUpdates[field] !== undefined) {
          returnUpdates[field] =
            typeof returnUpdates[field] === "string"
              ? returnUpdates[field]
              : JSON.stringify(returnUpdates[field]);
        }
      }
    }

    returnUpdates.journey_type_id = 3;

    // Sanitize empty strings ("") -> null before change detection & DB update
    Object.assign(returnUpdates, sanitizeUpdateFields(returnUpdates));

    for (const [k, newVal] of Object.entries(returnUpdates)) {
      const oldVal = returnBooking[k];
      const oldStr =
        oldVal !== null && oldVal !== undefined ? String(oldVal).trim() : "";
      const newStr =
        newVal !== null && newVal !== undefined ? String(newVal).trim() : "";
      if (oldStr !== newStr) {
        returnChanged = true;
        break;
      }
    }

    if (Object.keys(returnUpdates).length > 0) {
      console.log("🔄 RETURN UPDATES:", returnUpdates);

      await updateBooking(returnBooking.id, returnUpdates);
    }
  }

  // =====================================================
  // 7. SINGLE BOOKING / PRIMARY BOOKING UPDATE
  // =====================================================

  if (!isCompleted) {
    const oldDriverId = primaryBooking.driver_id;

    let primaryClean = null;

    if (shouldUpdatePrimary) {
      console.log("📝 PRIMARY UPDATES:", updates);

      const updated = await updateBooking(primaryBooking.id, updates);

      if (!updated) {
        return null;
      }

      // ---------------------------------------------------
      // 🔥 INSERT AUDIT LOG IF ANY FIELD CHANGED
      // ---------------------------------------------------
      if (changesNext.length > 0) {
        try {
          await AuditModel.createAuditLog({
            type: "booking",
            operation: "update",
            previous: changesPrevious,
            next: changesNext,
            employee_id:
              payload.employee_id || primaryBooking.employee_id || null,
            booking_id: primaryBooking.id,
            driver_id: primaryBooking.driver_id || null,
            company_id: primaryBooking.company_id || 3,
          });
        } catch (auditErr) {
          console.error("❌ Audit Log Error on Update:", auditErr);
        }
      }

      // ---------------------------------------------------
      // GET FRESH PRIMARY BOOKING
      // ---------------------------------------------------
      const primaryEnriched = await getBookingDriverCustomerById(
        primaryBooking.id,
      );

      primaryClean = parseJSONFields(primaryEnriched);

      // ---------------------------------------------------
      // DRIVER NOTIFICATION - PRIMARY
      // ---------------------------------------------------
      const currentPrimaryDriverId = updates.driver_id ?? oldDriverId;
      const isPrimaryDriverChanged =
        updates.driver_id !== undefined &&
        Number(updates.driver_id) !== Number(oldDriverId);

      if (currentPrimaryDriverId) {
        if (isPrimaryDriverChanged) {
          if (
            payload.booking_status_id &&
            (Number(payload.booking_status_id) === 1 ||
              Number(payload.booking_status_id) === 2)
          ) {
            await sendBookingNotification(currentPrimaryDriverId, primaryClean);
          } else if (!shouldSkipUpdateNotification(primaryClean, payload)) {
            console.log("BOOKING UPDATE NOTIFICATION SENT");
            await sendBookingUpdateNotification(
              currentPrimaryDriverId,
              primaryClean,
            );
          } else {
            console.log(
              "⏭️ Skipping BOOKING UPDATE Notification (booking_status_id === 15 and fob === true)",
            );
          }
        } else if (changesNext.length > 0) {
          if (shouldSkipUpdateNotification(primaryClean, payload)) {
            console.log(
              "⏭️ Skipping BOOKING UPDATE Notification (booking_status_id === 15 and fob === true)",
            );
          } else {
            console.log(
              "📢 BOOKING UPDATE NOTIFICATION SENT TO:",
              currentPrimaryDriverId,
            );
            await sendBookingUpdateNotification(
              currentPrimaryDriverId,
              primaryClean,
            );
          }
        }
      }
    } else {
      const primaryEnriched = await getBookingDriverCustomerById(
        primaryBooking.id,
      );
      primaryClean = parseJSONFields(primaryEnriched);
    }

    // ===================================================
    // RETURN WAY
    // ===================================================

    if (Number(payload.journey_type_id) === 3 && returnBooking) {
      const returnEnriched = await getBookingDriverCustomerById(
        returnBooking.id,
      );

      const returnClean = parseJSONFields(returnEnriched);

      // -------------------------------------------------
      // DRIVER NOTIFICATION - RETURN
      // -------------------------------------------------
      const incomingReturnDriverId =
        payload.return_driver_id !== undefined
          ? payload.return_driver_id
          : isEditingReturnLeg && !hasExplicitReturnPayload
            ? payload.driver_id
            : undefined;

      const currentReturnDriverId = incomingReturnDriverId ?? oldReturnDriverId;
      const isReturnDriverChanged =
        incomingReturnDriverId !== undefined &&
        Number(incomingReturnDriverId) !== Number(oldReturnDriverId);

      if (currentReturnDriverId) {
        if (isReturnDriverChanged) {
          if (
            payload.booking_status_id &&
            (Number(payload.booking_status_id) === 1 ||
              Number(payload.booking_status_id) === 2)
          ) {
            await sendBookingNotification(currentReturnDriverId, returnClean);
          } else if (!shouldSkipUpdateNotification(returnClean, payload)) {
            await sendBookingUpdateNotification(
              currentReturnDriverId,
              returnClean,
            );
          } else {
            console.log(
              "⏭️ Skipping RETURN BOOKING UPDATE Notification (booking_status_id === 15 and fob === true)",
            );
          }
        } else if (returnChanged) {
          if (shouldSkipUpdateNotification(returnClean, payload)) {
            console.log(
              "⏭️ Skipping RETURN BOOKING UPDATE Notification (booking_status_id === 15 and fob === true)",
            );
          } else {
            console.log(
              "📢 RETURN BOOKING UPDATE NOTIFICATION SENT TO:",
              currentReturnDriverId,
            );
            await sendBookingUpdateNotification(
              currentReturnDriverId,
              returnClean,
            );
          }
        }
      }

      return {
        booking: primaryClean,
        return_booking: returnClean,
      };
    }

    // ===================================================
    // SINGLE BOOKING
    // ===================================================

    return primaryClean;
  }

  // =====================================================
  // 8. COMPLETED BOOKING
  // =====================================================

  const newBookingPayload = {
    ...primaryBooking,
    ...updates,

    id: undefined,

    booking_status_id: payload.booking_status_id || 1,

    completed: false,

    reference_number: await genRef(
      pool,
      payload.company_id,
      payload.subsidiary_id,
    ),

    created_at: new Date(),
    updated_at: new Date(),

    company_id: payload.company_id,
  };

  delete newBookingPayload.id;

  const normalized = await normalizeBookingPayload(pool, newBookingPayload);

  const inserted = await insertBookingRow(pool, normalized);

  const enriched = await getBookingDriverCustomerById(inserted.id);

  const clean = parseJSONFields(enriched);

  return clean;
}

// ---------------------------------------------------------
// CREATE CLI BOOKING
// ---------------------------------------------------------
async function cloneOneWayBookingService(payload) {
  const {
    booking_id,
    vehicle_type_id,
    pickup_date,
    pickup_time,
    driver_id,
    company_id,
  } = payload;

  // 1️ Fetch existing booking
  const existing = await findBookingsById(booking_id);
  if (!existing) {
    throw new Error("Original booking not found");
  }

  // 2️ Determine fare_meter status based on driver features
  let fare_meter = false;
  if (driver_id) {
    const driverFeatures = await driverAppFeatureModel.getByDriverId(
      driver_id,
      company_id,
    );
    console.log("DRIVER FEATURES:", driverFeatures);
    if (driverFeatures) {
      fare_meter = Boolean(driverFeatures.fare_meter);
    }
  }
  console.log("FARE METER STATUS FOR NEW BOOKING:", fare_meter);

  // 2️ Prepare new booking object
  const newBooking = {
    ...existing,
    id: undefined,
    reference_number: await genRef(pool, company_id, existing.subsidiary_id),
    journey_type_id: 1, // FORCE ONE WAY
    vehicle_type_id,
    pickup_date,
    pickup_time,
    driver_id: driver_id || null,
    booking_status_id: 1,
    fare_meter: fare_meter, // Pass fare_meter status to new clone
    completed: false,
    on_route: false,
    arrived: false,
    passenger_on_board: false,
    associated_booking: null,
    multi_booking_id: 0,
    created_at: new Date(),
    updated_at: new Date(),
    dispatched_at: driver_id ? new Date() : null,
    invoice_number: null,
    invoice_status: "open",
  };

  delete newBooking.id;

  // 3️ Normalize payload
  const normalized = await normalizeBookingPayload(pool, newBooking);

  // 4️ Insert booking
  const inserted = await createBookingRow(pool, normalized);

  // 5️ Calculate fare
  const farePayload = {
    ...normalized,
    booking_id: inserted.id,
    miles: payload.miles || 0,
    parking_charges: payload.parking_charges || 0,
    congestion_charges: payload.congestion_charges || 0,
    meet_and_greet: payload.meet_and_greet || 0,
    waiting_charges: payload.waiting_charges || 0,
    extra_drop_charges: payload.extra_drop_charges || 0,
    credit_card_charges: payload.credit_card_charges || 0,
    company_price: payload.company_price || 0,
  };

  const fare = await calculateSingleFare(farePayload);

  // Update booking
  await pool.query(`UPDATE bookings SET total_charges = $1 WHERE id = $2`, [
    fare.total_fare,
    inserted.id,
  ]);

  // 7️ Enrich & return
  const enriched = await getBookingDriverCustomerById(inserted.id);
  const clean = parseJSONFields(enriched);

  // 8️ SEND NOTIFICATION
  if (clean.driver_id) {
    await sendBookingNotification(clean.driver_id, clean);
  }

  return clean;
}

// ---------------------------------------------------------
//  ASSIGN DRIVER TO PRESENT BOOKINGS
// ---------------------------------------------------------
async function assignDriverService(
  bookingId,
  driverId,
  company_id,
  isSinBin = false,
  forceDispatch = false,
) {
  let fare_meter = false;
  if (driverId) {
    const driverFeatures = await driverAppFeatureModel.getByDriverId(
      driverId,
      company_id,
    );
    if (driverFeatures) {
      fare_meter = !!driverFeatures.fare_meter;
    }
  }

  // 1️ Update booking with driver
  const updated = await updateBooking(bookingId, {
    driver_id: driverId,
    booking_status_id: 2,
    fare_meter: fare_meter,
    dispatched_at: new Date(),
  });

  if (!updated) return null;

  // 2️ Get enriched booking
  const enriched = await getBookingDriverCustomerById(bookingId);

  // 3️ Notification Logic:
  // - Agar driver SinBin me Nahi hai -> Send Notification (NORMAL FLOW)
  // - Agar driver SinBin me hai LEKIN frontend se YES click hua hai (forceDispatch: true) -> Send Notification
  // - Agar driver SinBin me hai AUR forceDispatch: false hai -> Skip Notification
  const isForce = forceDispatch === true || forceDispatch === "true";
  console.log("forceDispatch:", isForce);
  const shouldSendNotification = !isSinBin || (isSinBin && isForce);
  // const shouldSendNotification =
  //   !isSinBin || (isSinBin && forceDispatch === true);

  if (shouldSendNotification) {
    console.log("📲 Sending Notification & SMS to Driver...");

    // Send notification to driver
    await sendBookingNotification(driverId, enriched);

    //Create Booking Audit Log for Driver Assignment
    try {
      await AuditModel.createAuditLog({
        type: "booking",
        operation: "activity",
        previous: [],
        next: ["booking dispatch"],
        employee_id: enriched.employee_id || null, // Request user ya existing employee id
        booking_id: bookingId,
        driver_id: driverId || null,
        company_id: company_id || 1,
      });
    } catch (auditErr) {
      console.error("❌ Audit Log Error on Status Update:", auditErr);
    }

    // 📩 DISPATCH SMS (TEMPLATE 3)
    try {
      if (enriched?.mobile && enriched?.driver_id) {
        const totalFare = enriched?.total_charges ?? "0.00";

        const template3Data = {
          company_name: enriched?.subsidiary?.name ?? "",
          company_telephone: enriched?.subsidiary?.telephone_number ?? "",
          company_email: enriched?.subsidiary?.email ?? "",
          vehicle_type: enriched?.vehicle_type?.name ?? "",
          vehicle_color: enriched?.driver?.vehicle?.color ?? "",
          vehicle_make: enriched?.driver?.vehicle?.make ?? "",
          vehicle_model: enriched?.driver?.vehicle?.model ?? "",
          vehicle_number: enriched?.driver?.vehicle?.vehicle_number ?? "",
          driver_name: enriched?.driver?.name ?? "",
          fares: totalFare,
        };

        await sendSMSWithTemplate({
          template_id: 3,
          mobile: enriched.mobile,
          port: 5,
          data: template3Data,
        });
      }
    } catch (err) {
      console.error("❌ Dispatch SMS Error:", err);
    }
  } else {
    console.log(
      "⚠️ Driver is in SinBin. Skipping Notification until user confirms YES.",
    );
  }

  return enriched;
}

// ---------------------------------------------------------
//  ASSIGN DRIVER TO FOLLOW ON BOOKINGS
// ---------------------------------------------------------
async function assignFOBDriverService(bookingId, driverId, company_id) {
  let fare_meter = false;
  if (driverId) {
    const driverFeatures = await driverAppFeatureModel.getByDriverId(
      driverId,
      company_id,
    );

    if (driverFeatures) {
      fare_meter = !!driverFeatures.fare_meter;
    }
  }

  // 1️ Update booking with driver
  const updated = await updateBooking(bookingId, {
    driver_id: driverId,
    booking_status_id: 13,
    fare_meter: fare_meter,
    fob: true,
    dispatched_at: new Date(),
  });

  if (!updated) return null;

  console.log(
    "=================== FARE METER STATUS =================",
    fare_meter,
  );

  // 2️ Get enriched booking
  const enriched = await getBookingDriverCustomerById(bookingId);

  console.log("ENRICHED BOOKING DATA", enriched);

  // 3️ Send notification to driver
  await sendFOBBookingNotification(driverId, enriched);

  //Create Booking Audit Log for Driver Assignment
  try {
    await AuditModel.createAuditLog({
      type: "booking",
      operation: "activity",
      previous: [],
      next: ["booking dispatch"],
      employee_id: enriched.employee_id || null, // Request user ya existing employee id
      booking_id: bookingId,
      driver_id: driverId || null,
      company_id: company_id || 1,
    });
  } catch (auditErr) {
    console.error("❌ Audit Log Error on Status Update:", auditErr);
  }

  return enriched;
}

// ---------------------------------------------------------
// ASSIGN DRIVER TO FUTURE ON BOOKINGS
// ---------------------------------------------------------
async function assignFutureBookingDriverService(
  bookingId,
  driverId,
  company_id,
) {
  let fare_meter = false;
  let driverFeatures = null;
  console.log("driverId:", driverId);
  console.log("company_id:", company_id);
  if (driverId) {
    const driverFeatures = await driverAppFeatureModel.getByDriverId(
      driverId,
      company_id,
    );

    if (driverFeatures) {
      fare_meter = !!driverFeatures.fare_meter;
    }
  }
  console.log("DRIVER FEATURES: ", driverFeatures);
  console.log(
    "=================FARE METER=========================: ",
    fare_meter,
  );
  // 1️ Update booking with driver
  const updated = await updateBooking(bookingId, {
    driver_id: driverId,
    booking_status_id: 14,
    fare_meter: fare_meter,
    dispatched_at: new Date(),
    future: true,
  });

  if (!updated) return null;

  // 2️ Get enriched booking
  const enriched = await getBookingDriverCustomerById(bookingId);

  console.log("ENRICHED BOOKING DATA", enriched);

  // 3️ Send notification to driver
  await sendFutureBookingNotification(driverId, enriched);

  //Create Booking Audit Log for Driver Assignment
  try {
    await AuditModel.createAuditLog({
      type: "booking",
      operation: "activity",
      previous: [],
      next: ["booking dispatch"],
      employee_id: enriched.employee_id || null, // Request user ya existing employee id
      booking_id: bookingId,
      driver_id: driverId || null,
      company_id: company_id || 1,
    });
  } catch (auditErr) {
    console.error("❌ Audit Log Error on Status Update:", auditErr);
  }

  return enriched;
}

// ---------------------------------------------------------
// UPDATE MULTI BOOKINGS SERVICE
// ---------------------------------------------------------
async function updateMultiBookingsService(bookingIds, payload) {
  const updatedBookings = [];

  for (const bookingId of bookingIds) {
    try {
      console.log(`------------------------------------------`);
      console.log(`🔄 Processing Multi Update for Booking ID: ${bookingId}`);

      const updated = await updateBookingService(bookingId, payload);

      if (updated) {
        // Agar return way ki wajah se primary aur return dono aayein, toh unhein flatten kar lein
        if (updated.booking && updated.return_booking) {
          updatedBookings.push(updated.booking, updated.return_booking);
        } else if (Array.isArray(updated)) {
          updatedBookings.push(...updated);
        } else {
          updatedBookings.push(updated);
        }
      }
    } catch (error) {
      console.error(`Error updating booking ID ${bookingId}:`, error);
    }
  }

  return updatedBookings;
}

// EXPORTS
module.exports = {
  create,
  genRef,
  normalizeBookingPayload,
  updateBookingService,
  assignDriverService,
  assignFOBDriverService,
  cloneOneWayBookingService,
  assignFutureBookingDriverService,
  updateMultiBookingsService,
};
