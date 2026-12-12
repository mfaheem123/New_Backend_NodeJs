const db = require("../db");

function getDistanceInMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (value) => (Number(value) * Math.PI) / 180;

  const dLat = toRad(Number(lat2) - Number(lat1));
  const dLon = toRad(Number(lon2) - Number(lon1));

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

async function getDriverWithVehicleById(driverId) {
  const result = await db.query(
    `SELECT
      d.id,
      d.name,
      d.username,
      d.zone,
      d.latitude,
      d.longitude,
      d.booking_status,
      d.session_status,
      d.driver_status,
      d.last_login_at,
      d.has_pda,
      CASE WHEN d.use_company_vehicle = true THEN vt_cv.name ELSE vt_v.name END AS vehicle_type,
      CASE WHEN d.use_company_vehicle = true THEN cv.vehicle_number ELSE v.vehicle_number END AS vehicle_no,
      CASE WHEN d.use_company_vehicle = true THEN cv.make ELSE v.make END AS make,
      CASE WHEN d.use_company_vehicle = true THEN cv.model ELSE v.model END AS model,
      CASE WHEN d.use_company_vehicle = true THEN cv.color ELSE v.color END AS color
    FROM drivers d
    LEFT JOIN company_vehicles cv ON cv.id = d.company_vehicle_id
    LEFT JOIN vehicle_types vt_cv ON vt_cv.id = cv.vehicle_type_id
    LEFT JOIN vehicles v ON v.id = d.vehicle_id
    LEFT JOIN vehicle_types vt_v ON vt_v.id = v.vehicle_type_id
    WHERE d.id = $1`,
    [driverId],
  );

  return result.rows[0] || null;
}

async function updateDriverLocation(driverId, lat, lng, zone = null) {
  await db.query(
    `UPDATE drivers
     SET latitude = $1, longitude = $2, zone = COALESCE($3, zone)
     WHERE id = $4`,
    [lat, lng, zone, driverId],
  );
}

async function insertDriverLocationLog(driverId, lat, lng) {
  await db.query(
    `INSERT INTO driver_location_logs (driver_id, latitude, longitude)
     VALUES ($1, $2, $3)`,
    [driverId, lat, lng],
  );
}

async function getBookingSnapshot(bookingId, overrideDriverId = null) {
  const result = await db.query(
    `SELECT
      b.id AS booking_id,
      b.booking_status_id,
      bs.booking_status,
      b.driver_id,
      b.customer_id,
      d.name,
      d.username,
      d.zone,
      d.latitude,
      d.longitude,
      d.driver_status,
      CASE WHEN d.use_company_vehicle = true THEN vt_cv.name ELSE vt_v.name END AS vehicle_type,
      CASE WHEN d.use_company_vehicle = true THEN cv.vehicle_number ELSE v.vehicle_number END AS vehicle_no,
      CASE WHEN d.use_company_vehicle = true THEN cv.make ELSE v.make END AS make,
      CASE WHEN d.use_company_vehicle = true THEN cv.model ELSE v.model END AS model,
      CASE WHEN d.use_company_vehicle = true THEN cv.color ELSE v.color END AS color
    FROM bookings b
    LEFT JOIN public.booking_statuses bs ON bs.id = b.booking_status_id
    LEFT JOIN drivers d ON d.id = COALESCE($2, b.driver_id)
    LEFT JOIN company_vehicles cv ON cv.id = d.company_vehicle_id
    LEFT JOIN vehicle_types vt_cv ON vt_cv.id = cv.vehicle_type_id
    LEFT JOIN vehicles v ON v.id = d.vehicle_id
    LEFT JOIN vehicle_types vt_v ON vt_v.id = v.vehicle_type_id
    WHERE b.id = $1`,
    [bookingId, overrideDriverId],
  );

  return result.rows[0] || null;
}

async function getActiveBookingsByDriverId(driverId) {
  const result = await db.query(
    `SELECT
      b.id,
      b.booking_status_id,
      bs.booking_status
     FROM bookings b
     LEFT JOIN public.booking_statuses bs ON bs.id = b.booking_status_id
     WHERE b.driver_id = $1
       AND b.booking_status_id IN (3, 6, 9, 10, 15)`,
    [driverId],
  );

  return result.rows;
}

async function getBookingStatusById(statusId) {
  const result = await db.query(
    `SELECT id, booking_status
     FROM public.booking_statuses
     WHERE id = $1`,
    [statusId],
  );

  return result.rows[0] || null;
}

module.exports = {
  getDistanceInMeters,
  getDriverWithVehicleById,
  updateDriverLocation,
  insertDriverLocationLog,
  getBookingSnapshot,
  getActiveBookingsByDriverId,
  getBookingStatusById,
};
