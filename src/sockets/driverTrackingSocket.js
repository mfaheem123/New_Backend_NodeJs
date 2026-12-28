// const WebSocket = require("ws");
// const logger = require("../utils/logger");
// const db = require("../db");

// // ==============================
// // 📏 DISTANCE CALCULATION
// // ==============================
// function getDistanceInMeters(lat1, lon1, lat2, lon2) {
//   const R = 6371000;
//   const toRad = (value) => (value * Math.PI) / 180;

//   const dLat = toRad(lat2 - lat1);
//   const dLon = toRad(lon2 - lon1);

//   const a =
//     Math.sin(dLat / 2) ** 2 +
//     Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;

//   const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
//   return R * c;
// }

// // ==============================
// // 🧠 MEMORY STORE
// // ==============================
// const lastDriverLocation = new Map(); // driverId -> { lat, lng }

// // Dashboard clients
// const trackingDashboardClients = new Set();

// // Throttle map
// const lastSavedAt = new Map();

// // ==============================
// // 🟢 DASHBOARD SOCKET
// // ==============================
// function handleTrackingDashboardSocket(ws) {
//   trackingDashboardClients.add(ws);

//   logger.info("ws:tracking-dashboard-connected", {
//     socketId: ws.id,
//   });

//   ws.on("close", () => {
//     trackingDashboardClients.delete(ws);
//     logger.info("ws:tracking-dashboard-disconnected", {
//       socketId: ws.id,
//     });
//   });

//   ws.on("error", (err) => {
//     logger.error("ws:error", {
//       socketId: ws.id,
//       error: err.message,
//     });
//   });
// }

// // ==============================
// // 🔴 DRIVER TRACKING SOCKET
// // ==============================
// function handleDriverTrackingSocket(ws) {
//   logger.info("ws:driver-tracking-connected", {
//     socketId: ws.id,
//   });

//   ws.on("message", async (message) => {
//     try {
//       const data = JSON.parse(message);
//       const { driverId, lat, lng, zone } = data;

//       console.log("🚀 DRIVER TRACKING DATA:", data);

//       if (!driverId || !lat || !lng) return;

//       // ==============================
//       // 1️⃣ DRIVER FETCH
//       // ==============================
//       const result = await db.query(
//         `SELECT
//       d.id,
//       d.name,
//       d.username,
//       d.zone,
//       d.latitude,
//       d.longitude,
//       d.booking_status,
//       d.session_status,
//       d.driver_status,
//       d.last_login_at,
//       d.has_pda,

//       -- Vehicle Type (Dynamic)
//       CASE
//         WHEN d.use_company_vehicle = true THEN vt_cv.name
//         ELSE vt_v.name
//       END AS vehicle_type,

//       -- Vehicle Number (Dynamic)
//       CASE
//         WHEN d.use_company_vehicle = true THEN cv.vehicle_number
//         ELSE v.vehicle_number
//       END AS vehicle_no,

//       -- Vehicle Make (Dynamic)
//       CASE
//         WHEN d.use_company_vehicle = true THEN cv.make
//         ELSE v.make
//       END AS make,

//       -- Vehicle Model (Dynamic)
//       CASE
//         WHEN d.use_company_vehicle = true THEN cv.model
//         ELSE v.model
//       END AS model,

//       -- Vehicle Color (Dynamic)
//       CASE
//         WHEN d.use_company_vehicle = true THEN cv.color
//         ELSE v.color
//       END AS color

//     FROM drivers d

//     -- Company vehicle joins
//     LEFT JOIN company_vehicles cv
//       ON cv.id = d.company_vehicle_id

//     LEFT JOIN vehicle_types vt_cv
//       ON vt_cv.id = cv.vehicle_type_id

//     -- Personal vehicle joins
//     LEFT JOIN vehicles v
//       ON v.id = d.vehicle_id

//     LEFT JOIN vehicle_types vt_v
//       ON vt_v.id = v.vehicle_type_id
//       WHERE d.id = $1`,
//         [driverId],
//       );

//       if (!result.rows.length) return;

//       const driver = result.rows[0];

//       // ==============================
//       // 2️⃣ PREVIOUS LOCATION
//       // ==============================
//       let prevLocation = lastDriverLocation.get(driverId);

//       // 🔥 fallback (server restart case)
//       if (!prevLocation && driver.latitude && driver.longitude) {
//         prevLocation = {
//           lat: parseFloat(driver.latitude),
//           lng: parseFloat(driver.longitude),
//           zone: driver.zone || null,
//         };
//       }

//       // ==============================
//       // 3️⃣ DISTANCE CHECK
//       // ==============================
//       let shouldBroadcast = false;

//       if (!prevLocation) {
//         shouldBroadcast = true;
//       } else {
//         const distance = getDistanceInMeters(
//           prevLocation.lat,
//           prevLocation.lng,
//           lat,
//           lng,
//         );

//         console.log(
//           `📏 Driver ${driverId} moved: ${distance.toFixed(2)} meters`,
//         );

//         if (distance >= 3) {
//           shouldBroadcast = true;
//         }
//       }

//       // update memory
//       lastDriverLocation.set(driverId, { lat, lng, zone });

//       // ==============================
//       // 4️⃣ UPDATE DB
//       // ==============================
//       await db.query(
//         `UPDATE drivers SET latitude=$1, longitude=$2, zone=$3 WHERE id=$4`,
//         [lat, lng, zone || null, driverId],
//       );

//       // ==============================
//       // 5️⃣ INSERT LOG (THROTTLED)
//       // ==============================
//       const now = Date.now();
//       const last = lastSavedAt.get(driverId) || 0;

//       if (now - last > 10000) {
//         await db.query(
//           `INSERT INTO driver_location_logs (driver_id, latitude, longitude)
//            VALUES ($1,$2,$3)`,
//           [driverId, lat, lng],
//         );

//         lastSavedAt.set(driverId, now);
//       }

//       // ==============================
//       // 6️⃣ BROADCAST (ONLY IF MOVED)
//       // ==============================
//       if (shouldBroadcast) {
//         const payload = JSON.stringify({
//           event: "DRIVER_LOCATION_UPDATE",
//           data: {
//             id: driver.id,
//             username: driver.username,
//             name: driver.name,
//             zone: zone || driver.zone || null,
//             latitude: lat,
//             longitude: lng,
//             booking_status: driver.booking_status,
//             session_status: driver.session_status,
//             driver_status: driver.driver_status,
//             last_login_at: driver.last_login_at,
//             vehicle_type: driver.vehicle_type,
//             vehicle_no: driver.vehicle_no,
//             make: driver.make,
//             model: driver.model,
//             color: driver.color,
//           },
//         });

//         trackingDashboardClients.forEach((client) => {
//           if (client.readyState === WebSocket.OPEN) {
//             client.send(payload);
//           }
//         });
//       }
//     } catch (err) {
//       logger.error("ws:tracking-message-error", {
//         error: err.message,
//       });
//     }
//   });

//   ws.on("close", () => {
//     logger.info("ws:driver-tracking-disconnected", {
//       socketId: ws.id,
//     });
//   });

//   ws.on("error", (err) => {
//     logger.error("ws:error", {
//       socketId: ws.id,
//       error: err.message,
//     });
//   });
// }

// // ==============================
// // 🟡 BOOKING STATUS EVENT
// // ==============================
// async function notifyDriverBookingStatus(driverId, lat = null, lng = null) {
//   try {
//     const result = await db.query(
//       `SELECT
//       d.id,
//       d.name,
//       d.username,
//       d.zone,
//       d.latitude,
//       d.longitude,
//       d.booking_status,
//       d.session_status,
//       d.driver_status,
//       d.last_login_at,
//       d.has_pda,

//       -- Vehicle Type (Dynamic)
//       CASE
//         WHEN d.use_company_vehicle = true THEN vt_cv.name
//         ELSE vt_v.name
//       END AS vehicle_type,

//       -- Vehicle Number (Dynamic)
//       CASE
//         WHEN d.use_company_vehicle = true THEN cv.vehicle_number
//         ELSE v.vehicle_number
//       END AS vehicle_no,

//       -- Vehicle Make (Dynamic)
//       CASE
//         WHEN d.use_company_vehicle = true THEN cv.make
//         ELSE v.make
//       END AS make,

//       -- Vehicle Model (Dynamic)
//       CASE
//         WHEN d.use_company_vehicle = true THEN cv.model
//         ELSE v.model
//       END AS model,

//       -- Vehicle Color (Dynamic)
//       CASE
//         WHEN d.use_company_vehicle = true THEN cv.color
//         ELSE v.color
//       END AS color

//     FROM drivers d

//     -- Company vehicle joins
//     LEFT JOIN company_vehicles cv
//       ON cv.id = d.company_vehicle_id

//     LEFT JOIN vehicle_types vt_cv
//       ON vt_cv.id = cv.vehicle_type_id

//     -- Personal vehicle joins
//     LEFT JOIN vehicles v
//       ON v.id = d.vehicle_id

//     LEFT JOIN vehicle_types vt_v
//       ON vt_v.id = v.vehicle_type_id
//       WHERE d.id = $1`,
//       [driverId],
//     );

//     if (!result.rows.length) return;

//     const driver = result.rows[0];

//     const payload = JSON.stringify({
//       event: "DRIVER_BOOKING_STATUS_UPDATE",
//       data: {
//         id: driver.id,
//         username: driver.username,
//         name: driver.name,
//         zone: driver.zone,
//         latitude: lat ?? driver.latitude,
//         longitude: lng ?? driver.longitude,
//         booking_status: driver.booking_status,
//         session_status: driver.session_status,
//         driver_status: driver.driver_status,
//         last_login_at: driver.last_login_at,
//         vehicle_type: driver.vehicle_type,
//         vehicle_no: driver.vehicle_no,
//         make: driver.make,
//         model: driver.model,
//         color: driver.color,
//       },
//     });

//     trackingDashboardClients.forEach((client) => {
//       if (client.readyState === WebSocket.OPEN) {
//         client.send(payload);
//       }
//     });

//     logger.info("ws:booking-status-broadcast", {
//       driverId: driver.id,
//     });
//   } catch (err) {
//     logger.error("ws:booking-status-error", {
//       error: err.message,
//     });
//   }
// }

// // ==============================
// // EXPORTS
// // ==============================
// module.exports = {
//   handleDriverTrackingSocket,
//   handleTrackingDashboardSocket,
//   notifyDriverBookingStatus,
// };

const WebSocket = require("ws");
const logger = require("../utils/logger");
const trackingModel = require("../models/trackingModel");

const lastDriverLocation = new Map(); // driverId -> { lat, lng, zone }
const lastSavedAt = new Map(); // driverId -> timestamp
const trackingDashboardClients = new Set(); // Set<WebSocket>
const bookingSubscribers = new Map(); // bookingId -> Set<WebSocket>

function addBookingSubscriber(bookingId, ws) {
  const key = String(bookingId);
  if (!bookingSubscribers.has(key)) {
    bookingSubscribers.set(key, new Set());
  }
  bookingSubscribers.get(key).add(ws);
}

function removeBookingSubscriber(bookingId, ws) {
  if (!bookingId) return;
  const key = String(bookingId);
  const clients = bookingSubscribers.get(key);
  if (!clients) return;
  clients.delete(ws);
  if (clients.size === 0) {
    bookingSubscribers.delete(key);
  }
}

function sendToClients(clientsSet, payloadObj) {
  if (!clientsSet || !clientsSet.size) return;
  const raw = JSON.stringify(payloadObj);
  clientsSet.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(raw);
    }
  });
}

function buildDriverPayload(driver, overrides = {}) {
  return {
    id: driver.id,
    username: driver.username,
    name: driver.name,
    zone: overrides.zone ?? driver.zone ?? null,
    latitude: overrides.lat ?? driver.latitude,
    longitude: overrides.lng ?? driver.longitude,
    booking_status: overrides.booking_status ?? driver.booking_status,
    session_status: driver.session_status,
    driver_status: driver.driver_status,
    last_login_at: driver.last_login_at,
    vehicle_type: driver.vehicle_type,
    vehicle_no: driver.vehicle_no,
    make: driver.make,
    model: driver.model,
    color: driver.color,
  };
}

function handleTrackingDashboardConnection(ws) {
  trackingDashboardClients.add(ws);
  logger.info("ws:tracking-dashboard-connected", { socketId: ws.id });

  ws.on("close", () => {
    trackingDashboardClients.delete(ws);
    logger.info("ws:tracking-dashboard-disconnected", { socketId: ws.id });
  });

  ws.on("error", (err) => {
    trackingDashboardClients.delete(ws);
    logger.error("ws:dashboard-error", { socketId: ws.id, error: err.message });
  });
}

function handleCustomerTrackingConnection(ws, req) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const bookingId = url.searchParams.get("bookingId");
  const customerId = url.searchParams.get("customerId");

  if (!bookingId) {
    ws.close(4001, "bookingId is required");
    return;
  }

  ws.bookingId = String(bookingId);
  ws.customerId = customerId ? String(customerId) : null;

  (async () => {
    try {
      const snapshot = await trackingModel.getBookingSnapshot(bookingId);
      if (!snapshot) {
        ws.close(4004, "Booking not found");
        return;
      }

      if (
        ws.customerId &&
        snapshot.customer_id &&
        String(snapshot.customer_id) !== ws.customerId
      ) {
        ws.close(4003, "Unauthorized booking access");
        return;
      }

      addBookingSubscriber(ws.bookingId, ws);
      logger.info("ws:customer-booking-subscribed", {
        bookingId: ws.bookingId,
        customerId: ws.customerId,
      });

      if (ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            event: "BOOKING_TRACKING_INIT",
            data: {
              bookingId: snapshot.booking_id,
              bookingStatusId: snapshot.booking_status_id,
              bookingStatus: snapshot.booking_status || null,
              driver: snapshot.driver_id
                ? {
                    id: snapshot.driver_id,
                    name: snapshot.name,
                    username: snapshot.username,
                    zone: snapshot.zone,
                    latitude: snapshot.latitude,
                    longitude: snapshot.longitude,
                    driver_status: snapshot.driver_status,
                    vehicle_type: snapshot.vehicle_type,
                    vehicle_no: snapshot.vehicle_no,
                    make: snapshot.make,
                    model: snapshot.model,
                    color: snapshot.color,
                  }
                : null,
            },
          }),
        );
      }
    } catch (err) {
      logger.error("ws:customer-booking-init-error", {
        bookingId: ws.bookingId,
        error: err.message,
      });
      ws.close(4000, "Failed to initialize booking tracking");
    }
  })();

  ws.on("message", (raw) => {
    try {
      const msg = JSON.parse(raw);
      if (msg.type === "PING") {
        ws.send(JSON.stringify({ event: "PONG", ts: Date.now() }));
      }
    } catch (_) {
      // Ignore invalid JSON frames
    }
  });

  ws.on("close", () => {
    removeBookingSubscriber(ws.bookingId, ws);
    logger.info("ws:customer-booking-disconnected", {
      bookingId: ws.bookingId,
    });
  });

  ws.on("error", (err) => {
    removeBookingSubscriber(ws.bookingId, ws);
    logger.error("ws:customer-booking-error", {
      bookingId: ws.bookingId,
      error: err.message,
    });
  });
}

async function broadcastToActiveBookingCustomers(
  driverId,
  lat,
  lng,
  zone = null,
) {
  const activeBookings =
    await trackingModel.getActiveBookingsByDriverId(driverId);
  if (!activeBookings.length) return;

  for (const booking of activeBookings) {
    const clients = bookingSubscribers.get(String(booking.id));
    if (!clients || !clients.size) continue;

    const snapshot = await trackingModel.getBookingSnapshot(
      booking.id,
      driverId,
    );
    if (!snapshot) continue;

    sendToClients(clients, {
      event: "BOOKING_DRIVER_LOCATION_UPDATE",
      data: {
        bookingId: booking.id,
        bookingStatusId: booking.booking_status_id,
        bookingStatus:
          booking.booking_status || snapshot.booking_status || null,
        driver: {
          id: snapshot.driver_id,
          name: snapshot.name,
          username: snapshot.username,
          zone: zone ?? snapshot.zone ?? null,
          latitude: lat,
          longitude: lng,
          driver_status: snapshot.driver_status,
          vehicle_type: snapshot.vehicle_type,
          vehicle_no: snapshot.vehicle_no,
          make: snapshot.make,
          model: snapshot.model,
          color: snapshot.color,
        },
        updatedAt: new Date().toISOString(),
      },
    });
  }
}

function handleDriverTrackingConnection(ws) {
  logger.info("ws:driver-tracking-connected", { socketId: ws.id });

  ws.on("message", async (message) => {
    try {
      const data = JSON.parse(message);
      const { driverId, lat, lng, zone } = data;
      console.log(
      "🚀 INCOMING DRIVER LOCATION BODY:",
      JSON.stringify(data, null, 2),
    );

      if (!driverId || lat == null || lng == null) return;

      const driver = await trackingModel.getDriverWithVehicleById(driverId);
      if (!driver) return;

      let prevLocation = lastDriverLocation.get(driverId);
      if (
        !prevLocation &&
        driver.latitude != null &&
        driver.longitude != null
      ) {
        prevLocation = {
          lat: parseFloat(driver.latitude),
          lng: parseFloat(driver.longitude),
          zone: driver.zone || null,
        };
      }

      let shouldBroadcast = false;
      if (!prevLocation) {
        shouldBroadcast = true;
      } else {
        const distance = trackingModel.getDistanceInMeters(
          prevLocation.lat,
          prevLocation.lng,
          lat,
          lng,
        );
        if (distance >= 3) {
          shouldBroadcast = true;
        }
      }

      lastDriverLocation.set(driverId, { lat, lng, zone });

      await trackingModel.updateDriverLocation(
        driverId,
        lat,
        lng,
        zone || null,
      );

      const now = Date.now();
      const last = lastSavedAt.get(driverId) || 0;
      if (now - last > 10000) {
        await trackingModel.insertDriverLocationLog(driverId, lat, lng);
        lastSavedAt.set(driverId, now);
      }

      if (shouldBroadcast) {
        sendToClients(trackingDashboardClients, {
          event: "DRIVER_LOCATION_UPDATE",
          data: buildDriverPayload(driver, { lat, lng, zone }),
        });

        await broadcastToActiveBookingCustomers(driverId, lat, lng, zone);
      }
    } catch (err) {
      logger.error("ws:tracking-message-error", { error: err.message });
    }
  });

  ws.on("close", () => {
    logger.info("ws:driver-tracking-disconnected", { socketId: ws.id });
  });

  ws.on("error", (err) => {
    logger.error("ws:driver-error", { socketId: ws.id, error: err.message });
  });
}

async function notifyDriverBookingStatus(driverId, lat = null, lng = null) {
  try {
    const driver = await trackingModel.getDriverWithVehicleById(driverId);
    if (!driver) return;

    sendToClients(trackingDashboardClients, {
      event: "DRIVER_BOOKING_STATUS_UPDATE",
      data: buildDriverPayload(driver, { lat, lng }),
    });
  } catch (err) {
    logger.error("ws:booking-status-error", { error: err.message });
  }
}

async function notifyBookingStatusToCustomer(bookingId, bookingStatusId) {
  try {
    const clients = bookingSubscribers.get(String(bookingId));
    if (!clients || !clients.size) return;

    const statusRow = await trackingModel.getBookingStatusById(bookingStatusId);

    sendToClients(clients, {
      event: "BOOKING_STATUS_UPDATE",
      data: {
        bookingId,
        bookingStatusId,
        bookingStatus: statusRow ? statusRow.booking_status : null,
        updatedAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    logger.error("ws:customer-booking-status-error", { error: err.message });
  }
}

module.exports = {
  handleDriverTrackingConnection,
  handleTrackingDashboardConnection,
  handleCustomerTrackingConnection,
  notifyDriverBookingStatus,
  notifyBookingStatusToCustomer,
};
