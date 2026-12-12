const pool = require("../db");

// ---------------------------------------------------------
// CREATE BOOKING MODEL
// ---------------------------------------------------------
const insertBookingRow = async (client, bookingRow) => {
  const cols = Object.keys(bookingRow);
  const vals = Object.values(bookingRow);
  const params = vals.map((_, i) => `$${i + 1}`).join(",");
  const sql = `INSERT INTO bookings (${cols.join(",")})
               VALUES (${params})
               RETURNING *;`;
  const res = await client.query(sql, vals);
  return res.rows[0];
};

// ---------------------------------------------------------
// UPDATE BOOKING BY ID
// ---------------------------------------------------------
const updateBooking = async (id, updates) => {
  const cols = Object.keys(updates);
  const vals = Object.values(updates);

  if (!cols.length) return null;

  const set = cols.map((c, i) => `${c} = $${i + 2}`).join(", ");

  const sql = `
    UPDATE bookings
    SET ${set}, updated_at = now()
    WHERE id = $1
    RETURNING *
  `;

  const res = await pool.query(sql, [id, ...vals]);
  return res.rows[0];
};

// ---------------------------------------------------------
// OLD BOOKING RESPONSE JSON WITHOUT ATTRIBUTES AND ESCORT
// ---------------------------------------------------------
// const ENRICHED_SELECT = `
// SELECT
//   b.id,
//   b.reference_number,
//   b.subsidiary_id,
//   b.booking_type_id,
//   b.booking_status_id,
//   b.journey_type_id,
//   b.account_id,
//   b.customer_id,
//   b.employee_id,
//   b.pickup,
//   b.dropoff,
//   b.pickup_date,
//   b.pickup_time,
//   b.dropoff_date,
//   b.dropoff_time,
//   b.pickup_door_number,
//   b.dropoff_door_number,
//   b.pickup_plot,
//   b.dropoff_plot,
//   b.pickup_location_type_id,
//   b.dropoff_location_type_id,
//   b.pickup_latitude,
//   b.pickup_longitude,
//   b.dropoff_latitude,
//   b.dropoff_longitude,
//   b.viapoints,
//   b.restricted_drivers,
//   b.flight_number,
//   b.arriving_from,
//   b.vehicle_type_id,
//   b.vehicle_id,
//   b.driver_id,
//   b.passengers,
//   b.luggages,
//   b.hand_luggages,
//   b.child_seat,
//   b.name,
//   b.email,
//   b.mobile,
//   b.telephone,
//   b.lead_time,
//   b.notes,
//   b.special_instructions,
//   b.payment_type_id,
//   b.company_price,
//   b.fares,
//   b.total_charges,
//   b.parking_charges,
//   b.waiting_charges,
//   b.extra_drop_charges,
//   b.credit_card_charges,
//   b.congestion_charges,
//   b.miles,
//   b.meet_and_greet,
//   b.department,
//   b.escort_id,
//   b.order_number,
//   b.booked_by,
//   b.add_return_fare,
//   b.fare_meter_status,
//   b.fare_meter,
//   b.quotation,
//   b.quoted,
//   b.dispatch,
//   b.dispatch_as,
//   b.sms,
//   b.emailflag,
//   b.trash,
//   b.hidden,
//   b.multi_booking_id,
//   b.associated_booking,
//   b.invoice_status,
//   b.commission_status,
//   b.commission,
//   b.skipped_bookings,
//   b.permanent,
//   b.toggle_driver_text,
//   b.toggle_passenger_text,
//   b.cancelled_reason,
//   b.booking_source,
//   b.on_route,
//   b.arrived,
//   b.passenger_on_board,
//   b.completed,
//   b.controller_completed,
//   b.driver_waiting_time,
//   b.dispatched_at,
//   b.booked_at,
//   b.stripe_customer_id,
//   b.stripe_payment_id,
//   b.invoice_number,
//   b.initial_subsidiary_id,
//   b.created_at,
//   b.updated_at,
//   b.eta,
//   b.fob,
//   b.future,

//   json_build_object(
//     'booking_status', bs.booking_status
//   ) AS booking_status,

//   json_build_object(
//     'booking_type', bt.booking_type
//   ) AS booking_type,

//   json_build_object(
//     'journey_type', jt.journey_type
//   ) AS journey_type,

//   json_build_object(
//     'id', s.id,
//     'name', s.name,
//     'telephone_number', s.telephone_number
//   ) AS subsidiary,

//   json_build_object(
//     'name', vt.name,
//     'background_color', vt.background_color,
//     'foreground_color', vt.foreground_color
//   ) AS vehicle_type,

//   json_build_object(
//     'id', pt.id,
//     'name', pt.name,
//     'background_color', pt.background_color,
//     'foreground_color', pt.foreground_color
//   ) AS payment_type,

//   json_build_object(
//     'id', a.id,
//     'name', a.name,
//     'background_color', a.background_color,
//     'foreground_color', a.foreground_color,
//     'has_vat', a.has_vat,
//     'bank_information', a.bank_information,
//     'fare_controller', a.fare_controller,
//     'account_fees_type', a.account_fees_type,
//     'account_fees', a.account_fees,
//     'account_fees_vat', a.account_fees_vat
//   ) AS account,

//   json_build_object(
//     'id', d.id,
//     'username', d.username,
//     'name', d.name,
//     'mobile_device_id', d.mobile_device_id,
//     'phc_vehicle_number', d.phc_vehicle_number,
//     'phc_driver_number', d.phc_driver_number,
//     'vehicle_id', d.vehicle_id,
//     'driver_commission', d.driver_commission,
//     'session_status', d.session_status,

//     'vehicle', json_build_object(
//       'make', v.make,
//       'model', v.model,
//       'color', v.color,
//       'vehicle_number', v.vehicle_number
//     )
//   ) AS driver,

//   json_build_object(
//     'door_number', c.door_number,
//     'address1', c.address1,
//     'address2', c.address2,
//     'blacklist', c.blacklist
//   ) AS customer,

//   json_build_object(
//     'username', e.username,
//     'role_id', e.role_id
//   ) AS employee,

//   json_build_object(
//     'pickup',
//     CASE
//       WHEN lp.id IS NOT NULL THEN
//         json_build_object(
//           'id', lp.id,
//           'name', lp.name,
//           'location_type', json_build_object(
//             'id', ltp.id,
//             'name', ltp.name,
//             'background_color', ltp.background_color,
//             'foreground_color', ltp.foreground_color
//           )
//         )
//       ELSE
//         json_build_object(
//           'id', null,
//           'name', null,
//           'location_type', json_build_object(
//             'id', null,
//             'name', null,
//             'background_color', null,
//             'foreground_color', null
//           )
//         )
//     END,

//     'dropoff',
//     CASE
//       WHEN ld.id IS NOT NULL THEN
//         json_build_object(
//           'id', ld.id,
//           'name', ld.name,
//           'location_type', json_build_object(
//             'id', ltd.id,
//             'name', ltd.name,
//             'background_color', ltd.background_color,
//             'foreground_color', ltd.foreground_color
//           )
//         )
//       ELSE
//         json_build_object(
//           'id', null,
//           'name', null,
//           'location_type', json_build_object(
//             'id', null,
//             'name', null,
//             'background_color', null,
//             'foreground_color', null
//           )
//         )
//     END
//   ) AS airport

// FROM bookings b

// LEFT JOIN booking_statuses bs
//   ON b.booking_status_id = bs.id

// LEFT JOIN booking_types bt
//   ON b.booking_type_id = bt.id

// LEFT JOIN journey_types jt
//   ON b.journey_type_id = jt.id

// LEFT JOIN subsidiaries s
//   ON b.subsidiary_id = s.id

// LEFT JOIN vehicle_types vt
//   ON b.vehicle_type_id = vt.id

// LEFT JOIN payment_types pt
//   ON b.payment_type_id = pt.id

// LEFT JOIN accounts a
//   ON b.account_id = a.id

// LEFT JOIN drivers d
//   ON b.driver_id = d.id

// LEFT JOIN vehicles v
//   ON d.vehicle_id = v.id

// LEFT JOIN customers c
//   ON b.customer_id = c.id

// LEFT JOIN employees e
//   ON b.employee_id = e.id

// -- PICKUP LOCATION
// -- Select only the most specific matching location
// LEFT JOIN LATERAL (
//   SELECT l.*
//   FROM locations l
//   WHERE l.location_type_id = 2
//     AND b.pickup ILIKE '%' || l.name || '%'
//   ORDER BY LENGTH(l.name) DESC, l.id ASC
//   LIMIT 1
// ) lp ON true

// -- DROPOFF LOCATION
// -- Select only the most specific matching location
// LEFT JOIN LATERAL (
//   SELECT l.*
//   FROM locations l
//   WHERE l.location_type_id = 2
//     AND b.dropoff ILIKE '%' || l.name || '%'
//   ORDER BY LENGTH(l.name) DESC, l.id ASC
//   LIMIT 1
// ) ld ON true

// LEFT JOIN location_types ltp
//   ON lp.location_type_id = ltp.id

// LEFT JOIN location_types ltd
//   ON ld.location_type_id = ltd.id

// `;

// ---------------------------------------------------------
// NEW BOOKING RESPONSE JSON WITH ATTRIBUTES AND ESCORT
// ---------------------------------------------------------
const ENRICHED_SELECT = `
SELECT
  b.id,
  b.reference_number,
  b.subsidiary_id,
  b.booking_type_id,
  b.booking_status_id,
  b.journey_type_id,
  b.account_id,
  b.customer_id,
  b.employee_id,
  b.pickup,
  b.dropoff,
  b.pickup_date,
  b.pickup_time,
  b.dropoff_date,
  b.dropoff_time,
  b.pickup_door_number,
  b.dropoff_door_number,
  b.pickup_plot,
  b.dropoff_plot,
  b.pickup_location_type_id,
  b.dropoff_location_type_id,
  b.pickup_latitude,
  b.pickup_longitude,
  b.dropoff_latitude,
  b.dropoff_longitude,
  b.viapoints,
  b.restricted_drivers,
  b.flight_number,
  b.arriving_from,
  b.vehicle_type_id,
  b.vehicle_id,
  b.driver_id,
  b.passengers,
  b.luggages,
  b.hand_luggages,
  b.child_seat,
  b.name,
  b.email,
  b.mobile,
  b.telephone,
  b.lead_time,
  b.notes,
  b.special_instructions,
  b.payment_type_id,
  b.company_price,
  b.fares,
  b.total_charges,
  b.parking_charges,
  b.waiting_charges,
  b.extra_drop_charges,
  b.credit_card_charges,
  b.congestion_charges,
  b.miles,
  b.meet_and_greet,
  b.department,
  b.escort_id,
  b.order_number,
  b.booked_by,
  b.add_return_fare,
  b.fare_meter_status,
  b.fare_meter,
  b.quotation,
  b.quoted,
  b.dispatch,
  b.dispatch_as,
  b.sms,
  b.emailflag,
  b.trash,
  b.hidden,
  b.multi_booking_id,
  b.associated_booking,
  b.invoice_status,
  b.commission_status,
  b.commission,
  b.skipped_bookings,
  b.permanent,
  b.toggle_driver_text,
  b.toggle_passenger_text,
  b.cancelled_reason,
  b.booking_source,
  b.on_route,
  b.arrived,
  b.passenger_on_board,
  b.completed,
  b.controller_completed,
  b.driver_waiting_time,
  b.dispatched_at,
  b.booked_at,
  b.stripe_customer_id,
  b.stripe_payment_id,
  b.invoice_number,
  b.initial_subsidiary_id,
  b.created_at,
  b.updated_at,
  b.eta,
  b.fob,
  b.future,
  b.driver_attributes,

  json_build_object(
    'booking_status', bs.booking_status
  ) AS booking_status,

  json_build_object(
    'booking_type', bt.booking_type
  ) AS booking_type,

  json_build_object(
    'journey_type', jt.journey_type
  ) AS journey_type,

  json_build_object(
    'id', s.id,
    'name', s.name,
    'telephone_number', s.telephone_number,
    'email', s.email
  ) AS subsidiary,

  json_build_object(
    'name', vt.name,
    'background_color', vt.background_color,
    'foreground_color', vt.foreground_color
  ) AS vehicle_type,

  json_build_object(
    'id', pt.id,
    'name', pt.name,
    'background_color', pt.background_color,
    'foreground_color', pt.foreground_color
  ) AS payment_type,

  json_build_object(
    'id', a.id,
    'name', a.name,
    'background_color', a.background_color,
    'foreground_color', a.foreground_color,
    'has_vat', a.has_vat,
    'bank_information', a.bank_information,
    'fare_controller', a.fare_controller,
    'account_fees_type', a.account_fees_type,
    'account_fees', a.account_fees,
    'account_fees_vat', a.account_fees_vat
  ) AS account,

  json_build_object(
    'id', esc.id,
    'name', esc.name,
    'email', esc.email,
    'mobile', esc.mobile,
    'address', esc.address,
    'active', esc.active
  ) AS escort,

  json_build_object(
    'id', d.id,
    'username', d.username,
    'name', d.name,
    'mobile_device_id', d.mobile_device_id,
    'phc_vehicle_number', d.phc_vehicle_number,
    'phc_driver_number', d.phc_driver_number,
    'vehicle_id', d.vehicle_id,
    'driver_commission', d.driver_commission,
    'session_status', d.session_status,

    'vehicle', json_build_object(
      'make', v.make,
      'model', v.model,
      'color', v.color,
      'vehicle_number', v.vehicle_number
    )
  ) AS driver,

  json_build_object(
    'door_number', c.door_number,
    'address1', c.address1,
    'address2', c.address2,
    'blacklist', c.blacklist
  ) AS customer,

  json_build_object(
    'username', emp.username,
    'role_id', emp.role_id
  ) AS employee,

  json_build_object(
    'pickup',
    CASE
      WHEN lp.id IS NOT NULL THEN
        json_build_object(
          'id', lp.id,
          'name', lp.name,
          'location_type', json_build_object(
            'id', ltp.id,
            'name', ltp.name,
            'background_color', ltp.background_color,
            'foreground_color', ltp.foreground_color
          )
        )
      ELSE
        json_build_object(
          'id', null,
          'name', null,
          'location_type', json_build_object(
            'id', null,
            'name', null,
            'background_color', null,
            'foreground_color', null
          )
        )
    END,

    'dropoff',
    CASE
      WHEN ld.id IS NOT NULL THEN
        json_build_object(
          'id', ld.id,
          'name', ld.name,
          'location_type', json_build_object(
            'id', ltd.id,
            'name', ltd.name,
            'background_color', ltd.background_color,
            'foreground_color', ltd.foreground_color
          )
        )
      ELSE
        json_build_object(
          'id', null,
          'name', null,
          'location_type', json_build_object(
            'id', null,
            'name', null,
            'background_color', null,
            'foreground_color', null
          )
        )
    END
  ) AS airport

FROM bookings b

LEFT JOIN booking_statuses bs
  ON b.booking_status_id = bs.id

LEFT JOIN booking_types bt
  ON b.booking_type_id = bt.id

LEFT JOIN journey_types jt
  ON b.journey_type_id = jt.id

LEFT JOIN subsidiaries s
  ON b.subsidiary_id = s.id

LEFT JOIN vehicle_types vt
  ON b.vehicle_type_id = vt.id

LEFT JOIN payment_types pt
  ON b.payment_type_id = pt.id

LEFT JOIN accounts a
  ON b.account_id = a.id

LEFT JOIN escorts esc
  ON b.escort_id = esc.id

LEFT JOIN drivers d
  ON b.driver_id = d.id

LEFT JOIN vehicles v
  ON d.vehicle_id = v.id

LEFT JOIN customers c
  ON b.customer_id = c.id

LEFT JOIN employees emp
  ON b.employee_id = emp.id

-- PICKUP LOCATION
LEFT JOIN LATERAL (
  SELECT l.*
  FROM locations l
  WHERE l.location_type_id = 2
    AND b.pickup ILIKE '%' || l.name || '%'
  ORDER BY LENGTH(l.name) DESC, l.id ASC
  LIMIT 1
) lp ON true

-- DROPOFF LOCATION
LEFT JOIN LATERAL (
  SELECT l.*
  FROM locations l
  WHERE l.location_type_id = 2
    AND b.dropoff ILIKE '%' || l.name || '%'
  ORDER BY LENGTH(l.name) DESC, l.id ASC
  LIMIT 1
) ld ON true

LEFT JOIN location_types ltp
  ON lp.location_type_id = ltp.id

LEFT JOIN location_types ltd
  ON ld.location_type_id = ltd.id
`;

// ---------------------------------------------------------
// GET TODAY BOOKINGS (STATUS = WAITING)
// ---------------------------------------------------------
const getTodayBookings = async () => {
  const sql = `
    ${ENRICHED_SELECT}
    WHERE 
      DATE(b.pickup_date) = CURRENT_DATE
      AND b.booking_status_id = 1 AND trash = false
    ORDER BY 
      TRIM(b.pickup_time)::time ASC
  `;
  return (await pool.query(sql)).rows;
};

// ---------------------------------------------------------
// GET ALL BOOKINGS
// ---------------------------------------------------------
const getAllBookings = async () => {
  const sql = `
    ${ENRICHED_SELECT}
    ORDER BY b.id DESC
  `;
  return (await pool.query(sql)).rows;
};

// ---------------------------------------------------------
// GET PRE BOOKINGS (DATE > TODAY)
// ---------------------------------------------------------
const getPreBookings = async () => {
  const sql = `
    ${ENRICHED_SELECT}
    WHERE DATE(b.pickup_date) > CURRENT_DATE AND trash = false
    ORDER BY b.pickup_date ASC
  `;
  return (await pool.query(sql)).rows;
};

// ---------------------------------------------------------
// GET RECENT BOOKINGS (NOT COMPLETED)
// ---------------------------------------------------------
const getRecentBookings = async () => {
  const sql = `
    ${ENRICHED_SELECT}
    WHERE b.booking_status_id != 11 AND b.booking_status_id != 1 AND trash = false
    ORDER BY b.id DESC
  `;
  return (await pool.query(sql)).rows;
};

// ---------------------------------------------------------
// GET COMPLETED BOOKINGS
// ---------------------------------------------------------
const getCompletedBookings = async () => {
  const sql = `
    ${ENRICHED_SELECT}
    WHERE b.booking_status_id = 11 AND trash = false
    ORDER BY b.id DESC
  `;
  return (await pool.query(sql)).rows;
};

// ---------------------------------------------------------
// GET WEB BOOKINGS
// ---------------------------------------------------------
const getWebBookings = async () => {
  const sql = `
    ${ENRICHED_SELECT}
    WHERE b.booking_source = 'web' AND trash = false
    ORDER BY b.id DESC
  `;
  return (await pool.query(sql)).rows;
};

// ---------------------------------------------------------
// GET APP BOOKINGS
// ---------------------------------------------------------
const getAppBookings = async () => {
  const sql = `
    ${ENRICHED_SELECT}
    WHERE b.booking_source = 'app' AND trash = false
    ORDER BY b.id DESC
  `;
  return (await pool.query(sql)).rows;
};

// ---------------------------------------------------------
// GET IVR BOOKINGS
// ---------------------------------------------------------
const getIvrBookings = async () => {
  const sql = `
    ${ENRICHED_SELECT}
    WHERE b.booking_source = 'ivr' AND trash = false
    ORDER BY b.id DESC
  `;
  return (await pool.query(sql)).rows;
};

// ---------------------------------------------------------
// GET QUOTED BOOKINGS
// ---------------------------------------------------------
const getQuotedBookings = async () => {
  const sql = `
    ${ENRICHED_SELECT}
    WHERE b.quoted = true AND trash = false
    ORDER BY b.id DESC
  `;
  return (await pool.query(sql)).rows;
};

// ---------------------------------------------------------
// GET BOOKINGS BY TABS (PAGINATION + SEARCHING)
// ---------------------------------------------------------
const getBookingsByTab = async ({
  tabWhere,
  offset = 0,
  limit = 20,
  filters = {},
  orderBy = `
  (b.pickup_date::date + TRIM(b.pickup_time)::time) DESC
`, // default
}) => {
  const conditions = [];
  const params = [];
  let idx = 1;

  // 🔍 SEARCH FIELDS
  if (filters.reference_number) {
    conditions.push(`b.reference_number ILIKE $${idx++}`);
    params.push(`%${filters.reference_number}%`);
  }

  if (filters.pickup_date) {
    conditions.push(`CAST(b.pickup_date AS TEXT) ILIKE $${idx++}`);
    params.push(`%${filters.pickup_date}%`);
  }

  if (filters.pickup_time) {
    conditions.push(`CAST(b.pickup_time AS TEXT) ILIKE $${idx++}`);
    params.push(`%${filters.pickup_time}%`);
  }

  if (filters.name) {
    conditions.push(`b.name ILIKE $${idx++}`);
    params.push(`%${filters.name}%`);
  }

  if (filters.pickup) {
    conditions.push(`b.pickup ILIKE $${idx++}`);
    params.push(`%${filters.pickup}%`);
  }

  if (filters.dropoff) {
    conditions.push(`b.dropoff ILIKE $${idx++}`);
    params.push(`%${filters.dropoff}%`);
  }

  if (filters.account_name) {
    conditions.push(`a.name ILIKE $${idx++}`);
    params.push(`%${filters.account_name}%`);
  }

  if (filters.driver_name) {
    conditions.push(`d.name ILIKE $${idx++}`);
    params.push(`%${filters.driver_name}%`);
  }

  if (filters.vehicle_type_name) {
    conditions.push(`vt.name ILIKE $${idx++}`);
    params.push(`%${filters.vehicle_type_name}%`);
  }

  if (filters.notes) {
    conditions.push(`b.notes::text ILIKE $${idx++}`);
    params.push(`%${filters.notes}%`);
  }

  if (filters.fares) {
    conditions.push(`CAST(b.fares AS TEXT) ILIKE $${idx++}`);
    params.push(`%${filters.fares}%`);
  }

  if (filters.booking_status) {
    conditions.push(`bs.booking_status ILIKE $${idx++}`);
    params.push(`%${filters.booking_status}%`);
  }

  if (filters.journey_type) {
    conditions.push(`jt.journey_type ILIKE $${idx++}`);
    params.push(`%${filters.journey_type}%`);
  }

  if (filters.payment_type) {
    conditions.push(`pt.name ILIKE $${idx++}`);
    params.push(`%${filters.payment_type}%`);
  }

  if (filters.company_id) {
    conditions.push(`b.company_id = $${idx++}`);
    params.push(filters.company_id);
  }

  const whereClause = `
    WHERE ${tabWhere}
    ${conditions.length ? "AND " + conditions.join(" AND ") : ""}
  `;

  // 🔢 COUNT QUERY
  const countSql = `
    SELECT COUNT(*) AS total
    FROM bookings b
    LEFT JOIN booking_statuses bs ON b.booking_status_id = bs.id
    LEFT JOIN journey_types jt ON b.journey_type_id = jt.id
    LEFT JOIN payment_types pt ON b.payment_type_id = pt.id
    LEFT JOIN accounts a ON b.account_id = a.id
    LEFT JOIN drivers d ON b.driver_id = d.id
    LEFT JOIN vehicle_types vt ON b.vehicle_type_id = vt.id
    ${whereClause}
  `;

  const countResult = await pool.query(countSql, params);
  const total = parseInt(countResult.rows[0].total);

  // 📦 DATA QUERY
  const dataSql = `
  ${ENRICHED_SELECT}
  ${whereClause}
  ORDER BY ${orderBy}
  OFFSET $${idx++} LIMIT $${idx++}
`;

  params.push(offset, limit);

  const result = await pool.query(dataSql, params);

  return { rows: result.rows, total };
};

// ---------------------------------------------------------
// GET BOOKINGS BY ID
// ---------------------------------------------------------
const getBookingByIdEnriched = async (id) => {
  const sql = `
    ${ENRICHED_SELECT}
    WHERE b.id = $1 OR b.associated_booking = $1
    ORDER BY b.id ASC
  `;

  const res = await pool.query(sql, [id]);

  if (res.rows.length === 0) {
    return null;
  }

  // Single booking
  if (res.rows.length === 1) {
    return res.rows[0];
  }

  // Main + associated bookings
  return res.rows;
};

// ---------------------------------------------------------
// CHECKING ID IS PRESENT OR NOT (FOR UPDATE STATUS AND FARES)
// ---------------------------------------------------------
const findBookingById = async (id) => {
  const query = `
    SELECT 
      b.*,
      vt.name as vehicle_type_name,
      d.name as driver_name,
      v.color,
      v.make,
      v.model,
      v.vehicle_number
    FROM bookings b
    LEFT JOIN vehicle_types vt ON b.vehicle_type_id = vt.id
    LEFT JOIN drivers d ON b.driver_id = d.id
    LEFT JOIN vehicles v ON d.vehicle_id = v.id
    WHERE b.id = $1 AND trash = false
  `;

  return pool.query(query, [id]);
};

// ---------------------------------------------------------
// FIND ALL DATA OF BOOKING BY ID (FOR UPDATE)
// ---------------------------------------------------------
const findBookingsById = async (id) => {
  const res = await pool.query(`SELECT * FROM bookings WHERE id = $1`, [id]);
  return res.rows[0];
};

// ---------------------------------------------------------
// CREATE TRASH BOOKING
// ---------------------------------------------------------
const trashBooking = async (id) => {
  const query = `
    UPDATE bookings
    SET trash = true
    WHERE id = $1
  `;
  return pool.query(query, [id]);
};

// ---------------------------------------------------------
// FIND EXISTING BOOKING
// ---------------------------------------------------------
const findExistingBookings = async (ids) => {
  const query = `
    SELECT id FROM bookings
    WHERE id = ANY($1::int[])
  `;
  return pool.query(query, [ids]);
};

// ---------------------------------------------------------
// CREATE MULTIPLE TRASH BOOKING
// ---------------------------------------------------------
const trashMultipleBookings = async (ids) => {
  const query = `
    UPDATE bookings
    SET trash = true
    WHERE id = ANY($1::int[])
  `;
  return pool.query(query, [ids]);
};

// ---------------------------------------------------------
// UPDATE BOOKING STATUS
// ---------------------------------------------------------
const updateBookingStatus = async (id, statusId) => {
  const query = `
    UPDATE bookings
    SET booking_status_id = $1
    WHERE id = $2
  `;
  return pool.query(query, [statusId, id]);
};

// ---------------------------------------------------------
// UPDATE BOOKING ON ROUTE STATUS
// ---------------------------------------------------------
const updateBookingonRoute = async (
  id,
  on_route,
  completed,
  arrived,
  passenger_on_board,
) => {
  const query = `
    UPDATE bookings
    SET on_route = $1,
        completed = $2, 
        arrived = $3, 
        passenger_on_board = $4
    WHERE id = $5
  `;
  return pool.query(query, [
    on_route,
    completed,
    arrived,
    passenger_on_board,
    id,
  ]);
};

// ---------------------------------------------------------
// UPDATE BOOKING FARES
// ---------------------------------------------------------
const updateBookingFares = async (
  id,
  fares,
  parking_charges,
  waiting_charges,
  extra_drop_charges,
  total_charges,
) => {
  const query = `
    UPDATE bookings
    SET fares = $1, parking_charges = $2, waiting_charges = $3, extra_drop_charges =$4, total_charges = $5
    WHERE id = $6
  `;
  return pool.query(query, [
    fares,
    parking_charges,
    waiting_charges,
    extra_drop_charges,
    total_charges,
    id,
  ]);
};

// ---------------------------------------------------------
// GET BOOKINGS BY DRIVER ID
// ---------------------------------------------------------
const getBookingByDriverId = async (driver_id, lastdays) => {
  let whereClause = `
    WHERE b.driver_id = $1
      AND b.booking_status_id = 11
      AND b.trash = false
  `;

  const values = [driver_id];

  if (lastdays) {
    whereClause += `
      AND b.pickup_date::date >= CURRENT_DATE - ($2 * INTERVAL '1 day')
    `;
    values.push(lastdays);
  }

  const sql = `
    ${ENRICHED_SELECT}
    ${whereClause}
    ORDER BY
      b.pickup_date::date DESC,
      COALESCE(NULLIF(b.pickup_time, ''), '00:00:00')::time DESC,
      b.id DESC
  `;

  const res = await pool.query(sql, values);
  return res.rows;
};

// ---------------------------------------------------------
// GET BOOKING BY DRIVER COMMISSION
// ---------------------------------------------------------
// const getBookingByDriverCommission = async (
//   driver_id,
//   payment_type_ids,
//   from_date,
//   to_date,
// ) => {
//   const sql = `
//     ${ENRICHED_SELECT}
//     WHERE b.driver_id = $1
//     AND b.payment_type_id = ANY($2::int[])
//     AND b.booking_status_id = 11
//     AND b.commission_status = 'open'
//     AND b.commission = true
//     AND b.pickup_date::date BETWEEN $3::date AND $4::date
//   `;

//   const res = await pool.query(sql, [
//     driver_id,
//     payment_type_ids,
//     from_date,
//     to_date,
//   ]);

//   return res.rows;
// };

// ---------------------------------------------------------
// GET BOOKING BY DRIVER COMMISSION (WITH DYNAMIC SEARCH FILTERS)
// ---------------------------------------------------------
const getBookingByDriverCommission = async (
  driver_id,
  payment_type_ids,
  from_date,
  to_date,
  filters = {},
) => {
  const {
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
  } = filters;

  const conditions = [];
  const values = [];
  let idx = 1;

  // 1. Mandatory / Base Filters
  conditions.push(`b.driver_id = $${idx++}`);
  values.push(driver_id);

  conditions.push(`b.payment_type_id = ANY($${idx++}::int[])`);
  values.push(payment_type_ids);

  conditions.push(`b.booking_status_id = 11`);
  conditions.push(`b.commission_status = 'open'`);
  conditions.push(`b.commission = true`);

  conditions.push(
    `b.pickup_date::date BETWEEN $${idx++}::date AND $${idx++}::date`,
  );
  values.push(from_date, to_date);

  // 2. Search Filters
  // REF#
  if (ref_number) {
    conditions.push(`b.reference_number ILIKE $${idx++}`);
    values.push(`%${ref_number}%`);
  }

  // DATETIME
  if (datetime) {
    conditions.push(
      `(b.pickup_date::text || ' ' || b.pickup_time) ILIKE $${idx++}`,
    );
    values.push(`%${datetime}%`);
  }

  // PICKUP
  if (pickup) {
    conditions.push(`b.pickup ILIKE $${idx++}`);
    values.push(`%${pickup}%`);
  }

  // DROPOFF
  if (dropoff) {
    conditions.push(`b.dropoff ILIKE $${idx++}`);
    values.push(`%${dropoff}%`);
  }

  // VEH
  if (vehicle) {
    conditions.push(`vt.name ILIKE $${idx++}`);
    values.push(`%${vehicle}%`);
  }

  // ACC (Account Name)
  if (account) {
    conditions.push(`a.name ILIKE $${idx++}`);
    values.push(`%${account}%`);
  }

  // J/T
  if (journey_type) {
    conditions.push(`jt.journey_type ILIKE $${idx++}`);
    values.push(`%${journey_type}%`);
  }

  // P/T
  if (payment_type) {
    conditions.push(`pt.name ILIKE $${idx++}`);
    values.push(`%${payment_type}%`);
  }

  // FARE
  if (fare) {
    conditions.push(`b.fares::text ILIKE $${idx++}`);
    values.push(`%${fare}%`);
  }

  // PC (Parking Charges)
  if (parking_charges) {
    conditions.push(`b.parking_charges::text ILIKE $${idx++}`);
    values.push(`%${parking_charges}%`);
  }

  // WC (Waiting Charges)
  if (waiting_charges) {
    conditions.push(`b.waiting_charges::text ILIKE $${idx++}`);
    values.push(`%${waiting_charges}%`);
  }

  // EDC (Extra Drop Charges)
  if (extra_drop_charges) {
    conditions.push(`b.extra_drop_charges::text ILIKE $${idx++}`);
    values.push(`%${extra_drop_charges}%`);
  }

  // CC (Congestion Charges)
  if (congestion_charges) {
    conditions.push(`b.congestion_charges::text ILIKE $${idx++}`);
    values.push(`%${congestion_charges}%`);
  }

  // W/COMM (agar aapke DB mein alag column hai jaise b.with_commission ya b.commission_status, to yahan adjust kar sakte hain)
  if (commission_status) {
    conditions.push(`b.commission_status::text ILIKE $${idx++}`);
    values.push(`%${commission_status}%`);
  }

  // COMM
  if (commission !== undefined && commission !== "") {
    conditions.push(`b.commission::text ILIKE $${idx++}`);
    values.push(`%${commission}%`);
  }

  // TOTAL
  if (total_charges) {
    conditions.push(`b.total_charges::text ILIKE $${idx++}`);
    values.push(`%${total_charges}%`);
  }

  const sql = `
    ${ENRICHED_SELECT}
    WHERE ${conditions.join(" AND ")}
    ORDER BY b.pickup_date ASC, b.pickup_time ASC
  `;

  const res = await pool.query(sql, values);

  return res.rows;
};

// ---------------------------------------------------------
// GET TOTAL BOOKING BY CUSTOMER ID
// ---------------------------------------------------------
const getTotalBookingsByCustomer = async (customerId) => {
  const query = `
    SELECT COUNT(*) 
    FROM bookings 
    WHERE customer_id = $1
  `;
  const { rows } = await pool.query(query, [customerId]);
  return Number(rows[0].count);
};

// ---------------------------------------------------------
// GET CANCELLED BOOKING BY CUSTOMER ID
// ---------------------------------------------------------
const getCancelledBookingsByCustomer = async (customerId) => {
  const query = `
    SELECT COUNT(*) 
    FROM bookings 
    WHERE customer_id = $1 
    AND booking_status_id = 12
  `;
  const { rows } = await pool.query(query, [customerId]);
  return Number(rows[0].count);
};

// ---------------------------------------------------------
// GET TOTAL AMOUNT BY CUSTOMER ID
// ---------------------------------------------------------
const getTotalAmountByCustomer = async (customerId) => {
  const query = `
    SELECT COALESCE(SUM(fares), 0) as total
    FROM bookings
    WHERE customer_id = $1
    AND booking_status_id = 11
  `;
  const { rows } = await pool.query(query, [customerId]);
  return Number(rows[0].total);
};

// ---------------------------------------------------------
// GET BOOKING STATUS BY ID
// ---------------------------------------------------------
const getBookingStatusById = async (bookingId) => {
  const query = `
    SELECT booking_status_id 
    FROM bookings
    WHERE id = $1
  `;

  const result = await pool.query(query, [bookingId]);
  return result.rows[0];
};

// ---------------------------------------------------------
// GET BOOKINGS BY DRIVER ID AND STATUS
// ---------------------------------------------------------
const getBookingByDriverIdAndStatus = async (driver_id, booking_status_id) => {
  const whereClause = `
    WHERE b.driver_id = $1 
    AND b.booking_status_id = $2
  `;

  const values = [driver_id, booking_status_id];

  const sql = `
    ${ENRICHED_SELECT}
    ${whereClause}
    ORDER BY 
      b.pickup_date DESC,
      b.pickup_time DESC
  `;

  const res = await pool.query(sql, values);
  return res.rows;
};

// ---------------------------------------------------------
// CHECK ACTIVE BOOKING TODAY
// ---------------------------------------------------------
// const hasActiveBookingToday = async (driverId) => {
//   const query = `
//     SELECT id
//     FROM bookings
//     WHERE driver_id = $1
//       AND booking_status_id IN (3,6,9,10,13,14,15)
//       AND TO_DATE(pickup_date, 'YYYY-FMMM-FMDD') = CURRENT_DATE
//     LIMIT 1;
//   `;

//   const result = await pool.query(query, [driverId]);

//   if (result.rows.length > 0) {
//     return {
//       has_active: true,
//       booking_id: result.rows[0].id,
//     };
//   }

//   return {
//     has_active: false,
//     booking_id: null,
//   };
// };

// ---------------------------------------------------------
// CHECK ACTIVE BOOKING (TODAY & YESTERDAY FOR MIDNIGHT RIDES)
// ---------------------------------------------------------
const hasActiveBookingToday = async (driverId) => {
  const query = `
    SELECT id
    FROM bookings
    WHERE driver_id = $1
      AND booking_status_id IN (3, 6, 9, 10, 13, 14, 15)
      AND TO_DATE(pickup_date, 'YYYY-FMMM-FMDD') BETWEEN (CURRENT_DATE - INTERVAL '1 day')::date AND CURRENT_DATE
    LIMIT 1;
  `;

  const result = await pool.query(query, [driverId]);

  if (result.rows.length > 0) {
    return {
      has_active: true,
      booking_id: result.rows[0].id,
    };
  }

  return {
    has_active: false,
    booking_id: null,
  };
};

// ---------------------------------------------------------
// GET DRIVER CURRENT BOOKING
// ---------------------------------------------------------
const getDriverCurrentJob = async (driverId) => {
  const query = `
    ${ENRICHED_SELECT}
    WHERE b.driver_id = $1
      AND b.booking_status_id IN (1,2,3,6,10,14,15)
      AND TO_DATE(b.pickup_date, 'YYYY-FMMM-FMDD') = CURRENT_DATE
    ORDER BY b.id DESC
    LIMIT 1
  `;

  const result = await pool.query(query, [driverId]);

  return result.rows[0] || null;
};

// ---------------------------------------------------------
// UPDATE BOOKING FARE CHARGES
// ---------------------------------------------------------
const updateBookingFareCharges = async (
  id,
  fares,
  parking_charges,
  waiting_charges,
  extra_drop_charges,
  meet_and_greet,
  congestion_charges,
  total_charges,
) => {
  const query = `
    UPDATE bookings
    SET 
      fares = $1, 
      parking_charges = $2 , 
      waiting_charges = $3 , 
      extra_drop_charges = $4 , 
      meet_and_greet = $5 , 
      congestion_charges = $6 , 
      total_charges= $7
    WHERE id = $8
  `;
  return pool.query(query, [
    fares,
    parking_charges,
    waiting_charges,
    extra_drop_charges,
    meet_and_greet,
    congestion_charges,
    total_charges,
    id,
  ]);
};

// ---------------------------------------------------------
// GET DRIVER TOTAL EARNING
// ---------------------------------------------------------
const getDriverTotalEarning = async (driver_id) => {
  const query = `
    SELECT 
      COALESCE(SUM(fares), 0) AS total_earning,
      COUNT(id) AS total_bookings
    FROM bookings
    WHERE driver_id = $1
    AND booking_status_id = 11
  `;

  const { rows } = await pool.query(query, [driver_id]);
  return rows[0];
};

// ---------------------------------------------------------
// GET BOOKING BY DRIVER RENT
// ---------------------------------------------------------
const getBookingByDriverRent = async (
  driver_id,
  payment_type_ids,
  from_date,
  to_date,
) => {
  const sql = `
    ${ENRICHED_SELECT}
    WHERE b.driver_id = $1 
    AND b.payment_type_id = ANY($2::int[])
    AND b.booking_status_id = 11
    AND b.commission_status = 'open'
    AND b.commission = true
    AND b.pickup_date::date BETWEEN $3::date AND $4::date
    AND trash = false
  `;

  const res = await pool.query(sql, [
    driver_id,
    payment_type_ids,
    from_date,
    to_date,
  ]);

  return res.rows;
};

// ---------------------------------------------------------
// GET BOOKING BY CUSTOMER ID
// ---------------------------------------------------------
const getBookingByCustomerId = async (customer_id) => {
  let whereClause = `WHERE b.customer_id = $1 AND b.booking_status_id = 11 AND trash = false`;
  const values = [customer_id];

  const sql = `
    ${ENRICHED_SELECT}
    ${whereClause}
    ORDER BY 
      b.pickup_date DESC,
      b.pickup_time DESC
  `;

  const res = await pool.query(sql, values);
  return res.rows;
};

// ---------------------------------------------------------
// GET BOOKING CUSTOMER MOBILE
// ---------------------------------------------------------
const getBookingByCustomerMobile = async (mobile, name, company_id) => {
  let whereClause = `WHERE (b.mobile = $1 OR b.name = $2) AND b.company_id = $3 AND trash = false`;
  const values = [mobile, name, company_id];

  const sql = `
    ${ENRICHED_SELECT}
    ${whereClause}
    ORDER BY 
      b.pickup_date DESC,
      b.pickup_time DESC
  `;

  const res = await pool.query(sql, values);
  return res.rows;
};

// ---------------------------------------------------------
// GET SCHEDULE BOOKING BY CUSTOMER ID
// ---------------------------------------------------------
const getScheduleBookingByCustomerId = async (customer_id) => {
  let whereClause = `
    WHERE b.customer_id = $1 
    AND b.booking_status_id = 1 
    AND trash = false
    AND (b.pickup_date::date + b.pickup_time::time) > NOW()
  `;

  const values = [customer_id];

  const sql = `
    ${ENRICHED_SELECT}
    ${whereClause}
    ORDER BY 
      b.pickup_date ASC,
      b.pickup_time ASC
  `;

  const res = await pool.query(sql, values);
  return res.rows;
};

// ---------------------------------------------------------
// CHECK DRIVER FOLLOW ON BOOKING
// ---------------------------------------------------------
const checkDriverFobBooking = async (driver_id) => {
  const sql = `
    ${ENRICHED_SELECT}
    WHERE b.driver_id = $1 
    AND b.fob = true
    AND b.booking_status_id = 15 
    ORDER BY b.dispatched_at ASC
    LIMIT 1
  `;

  const values = [driver_id];

  const res = await pool.query(sql, values);
  return res.rows[0] || null; // 👈 only one booking
};

// ---------------------------------------------------------
// GET FOLLOW ON BOOKING HISTORY BY DRIVER ID
// ---------------------------------------------------------
const getFOBBookingHIstoryByDriverId = async (driver_id) => {
  const whereClause = `
    WHERE b.driver_id = $1 
    AND b.fob = true
  `;

  const values = [driver_id];

  const sql = `
    ${ENRICHED_SELECT}
    ${whereClause}
    ORDER BY 
      b.pickup_date DESC,
      b.pickup_time DESC
  `;

  const res = await pool.query(sql, values);
  return res.rows;
};

// ---------------------------------------------------------
// COMPLETE BOOKING BY CONTROLLER
// ---------------------------------------------------------
const completeBoookingByController = async (id, driver_id) => {
  const query = `
    UPDATE bookings
    SET booking_status_id = 11, completed = true , controller_completed = true , driver_id = $1
    WHERE id = $2
  `;
  return pool.query(query, [driver_id, id]);
};

// ---------------------------------------------------------
// UPDATE DASHBOARD BOOKING FARES
// ---------------------------------------------------------
const updateDashboardBookingFares = async (id, total_charges) => {
  const query = `
    UPDATE bookings
    SET fares= $1
    WHERE id = $2
  `;
  return pool.query(query, [total_charges, id]);
};

// ---------------------------------------------------------
// RECOVER DASHBOARD BOOKING
// ---------------------------------------------------------
const recoverDashboardBooking = async (id) => {
  const query = `
    UPDATE bookings
    SET booking_status_id = 1,
        driver_id = NULL
    WHERE id = $1
  `;
  return pool.query(query, [id]);
};

// ---------------------------------------------------------
// GET COMPLETE BOOKING LOGS BY DRIVER ID
// ---------------------------------------------------------
const getCompletedBookingLogsByDriverId = async (driver_id, filters = {}) => {
  const {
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

    page = 1,
    limit = 20,
  } = filters;

  let whereClause = `
    WHERE b.driver_id = $1
    AND b.booking_status_id = 11
  `;

  const values = [driver_id];
  let index = 2;

  // DATE RANGE FILTER
  if (from_date && to_date) {
    whereClause += `
      AND b.pickup_date::DATE
      BETWEEN $${index}::DATE AND $${index + 1}::DATE
    `;

    values.push(from_date, to_date);
    index += 2;
  }

  // TIME RANGE FILTER
  if (from_time && to_time) {
    whereClause += `
      AND b.pickup_time BETWEEN $${index} AND $${index + 1}
    `;

    values.push(from_time, to_time);
    index += 2;
  }

  // REF SEARCH
  if (ref) {
    whereClause += `
      AND b.reference_number ILIKE $${index}
    `;

    values.push(`%${ref}%`);
    index++;
  }

  // VEHICLE SEARCH
  if (vehicle) {
    whereClause += `
      AND vt.name ILIKE $${index}
    `;

    values.push(`%${vehicle}%`);
    index++;
  }

  // PICKUP SEARCH
  if (pickup) {
    whereClause += `
      AND b.pickup ILIKE $${index}
    `;

    values.push(`%${pickup}%`);
    index++;
  }

  // DROPOFF SEARCH
  if (dropoff) {
    whereClause += `
      AND b.dropoff ILIKE $${index}
    `;

    values.push(`%${dropoff}%`);
    index++;
  }

  // FARES SEARCH
  if (fares) {
    whereClause += `
      AND CAST(b.fares AS TEXT) ILIKE $${index}
    `;

    values.push(`%${fares}%`);
    index++;
  }

  // DATETIME SEARCH
  if (datetime) {
    whereClause += `
      AND (
        TO_CHAR(b.pickup_date::DATE, 'YYYY-MM-DD') || ' ' ||
        TO_CHAR(b.pickup_time::TIME, 'HH24:MI')
      ) ILIKE $${index}
    `;

    values.push(`%${datetime}%`);
    index++;
  }

  // PAGINATION LOGIC
  const pageNum = parseInt(page, 10) || 1;
  const limitNum = parseInt(limit, 10) || 20;
  const offset = (pageNum - 1) * limitNum;

  // Wrapper Query approach to safely combine ENRICHED_SELECT with window function
  const sql = `
    WITH main_query AS (
      ${ENRICHED_SELECT}
      ${whereClause}
      ORDER BY
        b.pickup_date DESC,
        b.pickup_time DESC
    )
    SELECT *, COUNT(*) OVER() AS total_count
    FROM main_query
    LIMIT $${index} OFFSET $${index + 1}
  `;

  values.push(limitNum, offset);

  const res = await pool.query(sql, values);

  const totalRecords =
    res.rows.length > 0 ? parseInt(res.rows[0].total_count, 10) : 0;

  // Clean total_count key from output rows
  const rows = res.rows.map((row) => {
    const { total_count, ...record } = row;
    return record;
  });

  return {
    data: rows,
    total: totalRecords,
    total_pages: Math.ceil(totalRecords / limitNum),
    page: pageNum,
    limit: limitNum,
    count: rows.length,
  };
};

// ---------------------------------------------------------
// GET DRIVER BOOKING AND EARNING STATISTICS
// ---------------------------------------------------------
const getDriverEarningsStatistics = async ({
  view,
  date,
  from_date,
  to_date,
  driver_id,
}) => {
  const values = [];
  let index = 1;

  let whereClause = `
    WHERE b.trash = false
    AND b.booking_status_id = 11
  `;

  if (driver_id) {
    whereClause += ` AND b.driver_id = $${index}`;
    values.push(driver_id);
    index++;
  }

  // DATE FILTERS

  if (view === "daily") {
    whereClause += `
      AND b.pickup_date::date = $${index}::date
    `;

    values.push(date);
    index++;
  } else if (view === "weekly") {
    whereClause += `
      AND DATE_TRUNC('week', b.pickup_date::date)
      =
      DATE_TRUNC('week', $${index}::date)
    `;

    values.push(date);
    index++;
  } else if (view === "monthly") {
    whereClause += `
      AND DATE_TRUNC('month', b.pickup_date::date)
      =
      DATE_TRUNC('month', $${index}::date)
    `;

    values.push(date);
    index++;
  } else if (view === "custom" && from_date && to_date) {
    whereClause += `
      AND b.pickup_date::date
      BETWEEN $${index}::date
      AND $${index + 1}::date
    `;

    values.push(from_date, to_date);
    index += 2;
  }

  // SUMMARY DATA

  const summarySql = `
    SELECT

      COUNT(*) AS total_trips,

      COALESCE(
        SUM(b.total_charges),
        0
      ) AS total_earnings,

      COALESCE(
        AVG(b.total_charges),
        0
      ) AS average_per_trip,

      COALESCE(
        SUM(
          CASE
            WHEN b.payment_type_id = 1
            THEN b.total_charges
            ELSE 0
          END
        ),
        0
      ) AS cash_collected

    FROM bookings b

    ${whereClause}
  `;

  const summaryResult = await pool.query(summarySql, values);

  // CHART DATA

  let groupByQuery = "";

  if (view === "daily") {
    groupByQuery = `
      TO_CHAR(
        b.pickup_time::time,
        'HH24'
      )
    `;
  } else if (view === "weekly") {
    groupByQuery = `
      TO_CHAR(
        b.pickup_date::date,
        'Dy'
      )
    `;
  } else if (view === "monthly") {
    groupByQuery = `
      TO_CHAR(
        b.pickup_date::date,
        'DD'
      )
    `;
  } else {
    groupByQuery = `
      TO_CHAR(
        b.pickup_date::date,
        'YYYY-MM-DD'
      )
    `;
  }

  const chartSql = `
    SELECT

      ${groupByQuery}
      AS label,

      COALESCE(
        SUM(b.total_charges),
        0
      ) AS earnings

    FROM bookings b

    ${whereClause}

    GROUP BY label

    ORDER BY label
  `;

  const chartResult = await pool.query(chartSql, values);

  return {
    total_trips: Number(summaryResult.rows[0].total_trips),

    total_earnings: Number(summaryResult.rows[0].total_earnings),

    average_per_trip: Number(summaryResult.rows[0].average_per_trip),

    cash_collected: Number(summaryResult.rows[0].cash_collected),

    chart_data: chartResult.rows,
  };
};

// ---------------------------------------------------------
// GET BOOKING STATISTICS DATA
// ---------------------------------------------------------
const getBookingStatisticsData = async ({
  page = 1,
  limit = 100,
  filters = {},
}) => {
  const offset = (page - 1) * limit;

  const conditions = ["b.trash = false"];
  const params = [];
  let idx = 1;

  // =========================
  // DATE RANGE
  // =========================
  if (filters.from_date) {
    conditions.push(`
      TO_DATE(b.pickup_date, 'YYYY-FMMM-FMDD')
      >= TO_DATE($${idx++}, 'YYYY-MM-DD')
    `);
    params.push(filters.from_date);
  }

  if (filters.to_date) {
    conditions.push(`
      TO_DATE(b.pickup_date, 'YYYY-FMMM-FMDD')
      <= TO_DATE($${idx++}, 'YYYY-MM-DD')
    `);
    params.push(filters.to_date);
  }

  // =========================
  // TIME RANGE
  // =========================
  if (filters.from_time) {
    conditions.push(`TRIM(b.pickup_time)::time >= $${idx++}::time`);
    params.push(filters.from_time);
  }

  if (filters.to_time) {
    conditions.push(`TRIM(b.pickup_time)::time <= $${idx++}::time`);
    params.push(filters.to_time);
  }

  // =========================
  // DROPDOWN / ID FILTERS
  // =========================
  if (filters.booking_status_id) {
    const statuses = String(filters.booking_status_id)
      .split(",")
      .map((id) => Number(id.trim()))
      .filter((id) => !isNaN(id));

    if (statuses.length === 1) {
      conditions.push(`b.booking_status_id = $${idx++}`);
      params.push(statuses[0]);
    } else if (statuses.length > 1) {
      conditions.push(`b.booking_status_id = ANY($${idx++}::int[])`);
      params.push(statuses);
    }
  }

  if (filters.payment_type_id) {
    const paymentTypes = String(filters.payment_type_id)
      .split(",")
      .map((id) => Number(id.trim()))
      .filter((id) => !isNaN(id));

    if (paymentTypes.length === 1) {
      conditions.push(`b.payment_type_id = $${idx++}`);
      params.push(paymentTypes[0]);
    } else if (paymentTypes.length > 1) {
      conditions.push(`b.payment_type_id = ANY($${idx++}::int[])`);
      params.push(paymentTypes);
    }
  }

  if (filters.account_id) {
    conditions.push(`b.account_id = $${idx++}`);
    params.push(filters.account_id);
  }

  if (filters.employee_id) {
    conditions.push(`b.employee_id = $${idx++}`);
    params.push(filters.employee_id);
  }

  if (filters.subsidiary_id) {
    conditions.push(`b.subsidiary_id = $${idx++}`);
    params.push(filters.subsidiary_id);
  }

  if (filters.driver_id) {
    conditions.push(`b.driver_id = $${idx++}`);
    params.push(Number(filters.driver_id));
  }

  // =========================
  // TEXT & INLINE TABLE SEARCH FILTERS
  // =========================
  if (filters.customer) {
    conditions.push(`b.name ILIKE $${idx++}`);
    params.push(`%${filters.customer}%`);
  }

  if (filters.mobile) {
    conditions.push(`b.mobile ILIKE $${idx++}`);
    params.push(`%${filters.mobile}%`);
  }

  if (filters.telephone) {
    conditions.push(`b.telephone ILIKE $${idx++}`);
    params.push(`%${filters.telephone}%`);
  }

  if (filters.department) {
    conditions.push(`b.department ILIKE $${idx++}`);
    params.push(`%${filters.department}%`);
  }

  if (filters.order_number) {
    conditions.push(`b.order_number ILIKE $${idx++}`);
    params.push(`%${filters.order_number}%`);
  }

  if (filters.booked_by) {
    conditions.push(`b.booked_by ILIKE $${idx++}`);
    params.push(`%${filters.booked_by}%`);
  }

  if (filters.reference_number) {
    conditions.push(`b.reference_number ILIKE $${idx++}`);
    params.push(`%${filters.reference_number}%`);
  }

  if (filters.pickup) {
    conditions.push(`b.pickup ILIKE $${idx++}`);
    params.push(`%${filters.pickup}%`);
  }

  if (filters.dropoff) {
    conditions.push(`b.dropoff ILIKE $${idx++}`);
    params.push(`%${filters.dropoff}%`);
  }

  if (filters.invoice_number) {
    conditions.push(`b.invoice_number ILIKE $${idx++}`);
    params.push(`%${filters.invoice_number}%`);
  }

  // DateTime text search
  if (filters.datetime) {
    conditions.push(`(b.pickup_date || ' ' || b.pickup_time) ILIKE $${idx++}`);
    params.push(`%${filters.datetime}%`);
  }

  // Joined Tables
  if (filters.account_name) {
    conditions.push(`a.name ILIKE $${idx++}`);
    params.push(`%${filters.account_name}%`);
  }

  if (filters.payment_type_name) {
    conditions.push(`pt.name ILIKE $${idx++}`);
    params.push(`%${filters.payment_type_name}%`);
  }

  if (filters.driver_name) {
    conditions.push(`d.name ILIKE $${idx++}`);
    params.push(`%${filters.driver_name}%`);
  }

  if (filters.subsidiary_name) {
    conditions.push(`s.name ILIKE $${idx++}`);
    params.push(`%${filters.subsidiary_name}%`);
  }

  if (filters.status_name) {
    conditions.push(`bs.booking_status ILIKE $${idx++}`);
    params.push(`%${filters.status_name}%`);
  }

  if (filters.journey_type) {
    conditions.push(`jt.journey_type ILIKE $${idx++}`);
    params.push(`%${filters.journey_type}%`);
  }

  if (filters.vehicle_type) {
    conditions.push(`vt.name ILIKE $${idx++}`);
    params.push(`%${filters.vehicle_type}%`);
  }

  if (filters.fare) {
    conditions.push(`b.fares::text ILIKE $${idx++}`);
    params.push(`%${filters.fare}%`);
  }

  if (filters.acc_fare) {
    conditions.push(`b.company_price::text ILIKE $${idx++}`);
    params.push(`%${filters.acc_fare}%`);
  }

  // =========================
  // CHARGES & TOTAL INLINE FILTERS
  // =========================
  // PC (Parking Charges) - Ensure column name matches your DB table (e.g. b.parking_charges or b.pc)
  if (filters.pc) {
    conditions.push(`b.parking_charges::text ILIKE $${idx++}`);
    params.push(`%${filters.pc}%`);
  }

  // WC (Waiting Charges)
  if (filters.wc) {
    conditions.push(`b.waiting_charges::text ILIKE $${idx++}`);
    params.push(`%${filters.wc}%`);
  }

  // EDC (Extra Charges / Extra Distance)
  if (filters.edc) {
    conditions.push(`b.extra_drop_charges::text ILIKE $${idx++}`);
    params.push(`%${filters.edc}%`);
  }

  // M&G (Meet & Greet)
  if (filters.mg) {
    conditions.push(`b.meet_and_greet::text ILIKE $${idx++}`);
    params.push(`%${filters.mg}%`);
  }

  // CC (Congestion Charges)
  if (filters.cc) {
    conditions.push(`b.congestion_charges::text ILIKE $${idx++}`);
    params.push(`%${filters.cc}%`);
  }

  // TOTAL
  if (filters.total_val) {
    conditions.push(`b.total_charges::text ILIKE $${idx++}`);
    params.push(`%${filters.total_val}%`);
  }

  const whereClause = `
    WHERE ${conditions.join(" AND ")}
  `;

  // =========================
  // COMMON JOINS
  // =========================
  const joinsClause = `
    LEFT JOIN vehicle_types vt ON b.vehicle_type_id = vt.id
    LEFT JOIN journey_types jt ON b.journey_type_id = jt.id
    LEFT JOIN accounts a ON b.account_id = a.id
    LEFT JOIN payment_types pt ON b.payment_type_id = pt.id
    LEFT JOIN drivers d ON b.driver_id = d.id
    LEFT JOIN subsidiaries s ON b.subsidiary_id = s.id
    LEFT JOIN booking_statuses bs ON b.booking_status_id = bs.id
  `;

  // =========================
  // TOTAL COUNT
  // =========================
  const countSql = `
    SELECT COUNT(*) AS total
    FROM bookings b
    ${joinsClause}
    ${whereClause}
  `;

  const countResult = await pool.query(countSql, params);
  const total = parseInt(countResult.rows[0].total);

  // =========================
  // DASHBOARD TOTALS
  // =========================
  const totalsSql = `
    SELECT
      COUNT(*) AS total_bookings,
      COALESCE(SUM(b.fares), 0) AS total_earnings,
      COALESCE(
        SUM(
          CASE
            WHEN b.account_id IS NOT NULL
            THEN b.fares
            ELSE 0
          END
        ),
        0
      ) AS total_account_earnings
    FROM bookings b
    ${joinsClause}
    ${whereClause}
  `;

  const totalsResult = await pool.query(totalsSql, params);

  // =========================
  // SORTING
  // =========================
  const sortDirection =
    filters.sort_order?.toUpperCase() === "DESC" ? "DESC" : "ASC";

  let orderColumn;

  switch (filters.sort_by) {
    case "reference_number":
      orderColumn = "b.reference_number";
      break;

    case "datetime":
      orderColumn = `(
        TO_DATE(b.pickup_date,'YYYY-FMMM-FMDD')
        +
        TRIM(b.pickup_time)::time
      )`;
      break;

    case "customer":
      orderColumn = "b.name";
      break;

    case "mobile":
      orderColumn = "b.mobile";
      break;

    case "telephone":
      orderColumn = "b.telephone";
      break;

    case "pickup":
      orderColumn = "b.pickup";
      break;

    case "dropoff":
      orderColumn = "b.dropoff";
      break;

    case "fare":
      orderColumn = "b.fares";
      break;

    case "account":
      orderColumn = "a.name";
      break;

    case "order_number":
      orderColumn = "b.order_number";
      break;

    case "payment_type":
      orderColumn = "pt.name";
      break;

    case "driver":
      orderColumn = "d.name";
      break;

    case "vehicle_type":
      orderColumn = "vt.name";
      break;

    case "status":
      orderColumn = "bs.booking_status";
      break;

    case "pc":
      orderColumn = "b.parking_charges";
      break;

    case "wc":
      orderColumn = "b.waiting_charges";
      break;

    case "edc":
      orderColumn = "b.extra_charges";
      break;

    case "mg":
      orderColumn = "b.meet_and_greet";
      break;

    case "cc":
      orderColumn = "b.congestion_charges";
      break;

    case "total_val":
      orderColumn = "b.total_amount";
      break;

    default:
      orderColumn = `(
        TO_DATE(b.pickup_date,'YYYY-FMMM-FMDD')
        +
        TRIM(b.pickup_time)::time
      )`;
  }

  // =========================
  // DATA QUERY
  // =========================
  const dataSql = `
    ${ENRICHED_SELECT}
    ${whereClause}
    ORDER BY ${orderColumn} ${sortDirection}
    OFFSET $${idx++}
    LIMIT $${idx++}
  `;

  const dataParams = [...params, offset, limit];

  const result = await pool.query(dataSql, dataParams);

  return {
    rows: result.rows,
    total,
    totals: {
      total_bookings: Number(totalsResult.rows[0].total_bookings || 0),
      total_earnings: Number(totalsResult.rows[0].total_earnings || 0),
      total_account_earnings: Number(
        totalsResult.rows[0].total_account_earnings || 0,
      ),
    },
  };
};

// ---------------------------------------------------------
// GET BOOKING STATISTICS GRAPH DATA
// ---------------------------------------------------------
const getBookingStatisticsGraphData = async (filters = {}) => {
  const conditions = ["b.trash = false"];
  const params = [];

  let idx = 1;

  // =========================
  // DATE FILTER
  // =========================

  if (filters.from_date) {
    conditions.push(`b.pickup_date >= $${idx++}`);
    params.push(filters.from_date);
  }

  if (filters.to_date) {
    conditions.push(`b.pickup_date <= $${idx++}`);
    params.push(filters.to_date);
  }

  // =========================
  // BOOKING STATUS
  // =========================

  // if (filters.booking_status_id) {
  //   conditions.push(`b.booking_status_id = $${idx++}`);
  //   params.push(filters.booking_status_id);
  // }

  if (filters.booking_status_id) {
    const statuses = String(filters.booking_status_id)
      .split(",")
      .map((id) => Number(id.trim()))
      .filter((id) => !isNaN(id));

    if (statuses.length === 1) {
      conditions.push(`b.booking_status_id = $${idx++}`);
      params.push(statuses[0]);
    } else if (statuses.length > 1) {
      conditions.push(`b.booking_status_id = ANY($${idx++}::int[])`);
      params.push(statuses);
    }
  }

  // =========================
  // PAYMENT TYPE
  // =========================

  if (filters.payment_type_id) {
    conditions.push(`b.payment_type_id = $${idx++}`);
    params.push(filters.payment_type_id);
  }

  // =========================
  // SUBSIDIARY
  // =========================

  if (filters.subsidiary_id) {
    conditions.push(`b.subsidiary_id = $${idx++}`);
    params.push(filters.subsidiary_id);
  }

  const whereClause = `
    WHERE ${conditions.join(" AND ")}
  `;

  // =========================
  // GRAPH QUERY
  // =========================

  const sql = `
  SELECT
    TO_CHAR(b.pickup_date::date, 'YYYY-MM-DD') AS date,

    pt.name AS payment_type,

    COUNT(b.id) AS total_bookings,

    COALESCE(SUM(b.fares), 0) AS total_fares

  FROM bookings b

  LEFT JOIN payment_types pt
    ON pt.id = b.payment_type_id

  ${whereClause}

  GROUP BY
    b.pickup_date::date,
    pt.name

  ORDER BY
    b.pickup_date::date ASC
`;

  const result = await pool.query(sql, params);

  // =========================
  // FORMAT RESPONSE
  // =========================

  const formatted = {};

  for (const row of result.rows) {
    const date = row.date;

    if (!formatted[date]) {
      formatted[date] = {
        date,
        payments: [],
      };
    }

    formatted[date].payments.push({
      payment_type: row.payment_type || "Unknown",
      total_bookings: Number(row.total_bookings),
      total_fares: Number(row.total_fares),
    });
  }

  return Object.values(formatted);
};

// ---------------------------------------------------------
// GET INCOME REPORT DATA
// ---------------------------------------------------------
const getIncomeReportData = async ({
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

  // Pagination Params
  page = 1,
  limit = 20,
}) => {
  const conditions = [
    "b.trash = false",
    "b.booking_status_id = 11", // completed only
  ];

  const params = [];
  let idx = 1;

  // =========================
  // MAIN FILTERS
  // =========================

  if (from_date) {
    conditions.push(
      `TO_DATE(b.pickup_date, 'YYYY-FMMM-FMDD') >= TO_DATE($${idx++}, 'YYYY-MM-DD')`,
    );
    params.push(from_date);
  }

  if (to_date) {
    conditions.push(
      `TO_DATE(b.pickup_date, 'YYYY-FMMM-FMDD') <= TO_DATE($${idx++}, 'YYYY-MM-DD')`,
    );
    params.push(to_date);
  }

  if (driver_id) {
    conditions.push(`b.driver_id = $${idx++}`);
    params.push(driver_id);
  }

  if (account_id) {
    conditions.push(`b.account_id = $${idx++}`);
    params.push(account_id);
  }

  if (subsidiary_id) {
    conditions.push(`b.subsidiary_id = $${idx++}`);
    params.push(subsidiary_id);
  }

  if (payment_type_id) {
    conditions.push(`b.payment_type_id = $${idx++}`);
    params.push(payment_type_id);
  }

  // =========================
  // COLUMN SEARCH FILTERS
  // =========================

  if (search_ref) {
    conditions.push(`b.reference_number ILIKE $${idx++}`);
    params.push(`%${search_ref.trim()}%`);
  }

  if (search_datetime) {
    conditions.push(`(b.pickup_date || ' ' || b.pickup_time) ILIKE $${idx++}`);
    params.push(`%${search_datetime.trim()}%`);
  }

  if (search_pickup) {
    conditions.push(`b.pickup ILIKE $${idx++}`);
    params.push(`%${search_pickup.trim()}%`);
  }

  if (search_dropoff) {
    conditions.push(`b.dropoff ILIKE $${idx++}`);
    params.push(`%${search_dropoff.trim()}%`);
  }

  if (search_vehicle) {
    conditions.push(`vt.name ILIKE $${idx++}`);
    params.push(`%${search_vehicle.trim()}%`);
  }

  if (search_driver) {
    conditions.push(`(d.name ILIKE $${idx} OR d.username ILIKE $${idx})`);
    idx++;
    params.push(`%${search_driver.trim()}%`);
  }

  if (search_account) {
    conditions.push(`a.name ILIKE $${idx++}`);
    params.push(`%${search_account.trim()}%`);
  }

  if (search_fares) {
    conditions.push(`COALESCE(b.fares, 0)::text ILIKE $${idx++}`);
    params.push(`%${search_fares.trim()}%`);
  }

  if (search_parking) {
    conditions.push(`COALESCE(b.parking_charges, 0)::text ILIKE $${idx++}`);
    params.push(`%${search_parking.trim()}%`);
  }

  if (search_waiting) {
    conditions.push(`COALESCE(b.waiting_charges, 0)::text ILIKE $${idx++}`);
    params.push(`%${search_waiting.trim()}%`);
  }

  if (search_extra_drop) {
    conditions.push(`COALESCE(b.extra_drop_charges, 0)::text ILIKE $${idx++}`);
    params.push(`%${search_extra_drop.trim()}%`);
  }

  if (search_total) {
    conditions.push(`COALESCE(b.total_charges, 0)::text ILIKE $${idx++}`);
    params.push(`%${search_total.trim()}%`);
  }

  const whereClause = `
    WHERE ${conditions.join(" AND ")}
  `;

  // =========================
  // TOTALS QUERY (Calculates grand total for filtered records)
  // =========================

  const totalsSql = `
    SELECT
      COUNT(*) AS total_bookings,

      ROUND(
        COALESCE(
          SUM(
            COALESCE(b.fares, 0)
            + COALESCE(b.parking_charges, 0)
            + COALESCE(b.waiting_charges, 0)
            + COALESCE(b.extra_drop_charges, 0)
          ),
          0
        )::numeric,
        2
      ) AS total_earnings

    FROM bookings b
    LEFT JOIN drivers d ON d.id = b.driver_id
    LEFT JOIN vehicle_types vt ON vt.id = b.vehicle_type_id
    LEFT JOIN accounts a ON a.id = b.account_id
    ${whereClause}
  `;

  const totalsResult = await pool.query(totalsSql, params);

  const totalBookingsCount = Number(totalsResult.rows[0].total_bookings || 0);
  const totalEarningsAmount = Number(totalsResult.rows[0].total_earnings || 0);

  // =========================
  // PAGINATION LOGIC
  // =========================

  const pageNum = parseInt(page, 10) || 1;
  const limitNum = parseInt(limit, 10) || 20;
  const offset = (pageNum - 1) * limitNum;

  const dataParams = [...params, limitNum, offset];

  // =========================
  // DATA QUERY WITH PAGINATION
  // =========================

  const sql = `
    SELECT
      b.id,
      UPPER(b.reference_number) AS reference_number,
      b.pickup_date,
      b.pickup_time,
      b.pickup,
      b.dropoff,
      COALESCE(vt.name, '') AS vehicle,
      d.username AS driver_username,
      d.name AS driver_name,
      a.name AS account,
      COALESCE(b.fares, 0) AS fares,
      COALESCE(b.parking_charges, 0) AS parking,
      COALESCE(b.waiting_charges, 0) AS waiting,
      COALESCE(b.extra_drop_charges, 0) AS extra_drop,
      ROUND(
        (
          COALESCE(b.fares, 0)
          + COALESCE(b.parking_charges, 0)
          + COALESCE(b.waiting_charges, 0)
          + COALESCE(b.extra_drop_charges, 0)
        )::numeric,
        2
      ) AS total
    FROM bookings b
    LEFT JOIN drivers d ON d.id = b.driver_id
    LEFT JOIN vehicle_types vt ON vt.id = b.vehicle_type_id
    LEFT JOIN accounts a ON a.id = b.account_id
    ${whereClause}
    ORDER BY
      TO_DATE(b.pickup_date, 'YYYY-FMMM-FMDD') ASC,
      TRIM(b.pickup_time)::time ASC
    LIMIT $${idx} OFFSET $${idx + 1}
  `;

  const result = await pool.query(sql, dataParams);

  return {
    rows: result.rows,
    total_bookings: totalBookingsCount,
    total_earnings: totalEarningsAmount,
    page: pageNum,
    limit: limitNum,
    total_pages: Math.ceil(totalBookingsCount / limitNum),
    count: result.rows.length,
  };
};

// ---------------------------------------------------------
// GET DRIVER TODAY EARNING
// ---------------------------------------------------------
const getDriverTodayEarning = async (driver_id) => {
  const query = `
    SELECT 
      COALESCE(SUM(fares), 0) AS today_earning,
      COUNT(id) AS total_bookings
    FROM bookings
    WHERE driver_id = $1
      AND booking_status_id = 11
      AND TO_DATE(pickup_date, 'YYYY-MM-DD') = CURRENT_DATE
  `;

  const { rows } = await pool.query(query, [driver_id]);
  return rows[0];
};

// ---------------------------------------------------------
// GET BOOKINGS FOR CUSTOMER INVOICE
// ---------------------------------------------------------
const getBookingsForCustomerInvoice = async (filters) => {
  const {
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
  } = filters;

  const conditions = [];
  const values = [];
  let idx = 1;

  // 1. Mandatory / Base Filters (Dynamic Indexing ke sath)
  conditions.push(`b.customer_id = $${idx++}`);
  values.push(customer_id);

  conditions.push(`b.pickup_date::date BETWEEN $${idx++} AND $${idx++}`);
  values.push(from_date, to_date);

  conditions.push(`b.payment_type_id = ANY($${idx++}::int[])`);
  values.push(payment_type_ids);

  conditions.push(`b.booking_status_id = 11`);

  // 2. Search Filters
  if (ref_number) {
    conditions.push(`b.reference_number ILIKE $${idx++}`);
    values.push(`%${ref_number}%`);
  }

  if (pickup) {
    conditions.push(`b.pickup ILIKE $${idx++}`);
    values.push(`%${pickup}%`);
  }

  if (dropoff) {
    conditions.push(`b.dropoff ILIKE $${idx++}`);
    values.push(`%${dropoff}%`);
  }

  if (customer) {
    conditions.push(`b.name ILIKE $${idx++}`);
    values.push(`%${customer}%`);
  }

  if (vehicle) {
    conditions.push(`vt.name ILIKE $${idx++}`);
    values.push(`%${vehicle}%`);
  }

  if (journey_type) {
    conditions.push(`jt.journey_type ILIKE $${idx++}`);
    values.push(`%${journey_type}%`);
  }

  // 👇 Payment Type Name (pt.name) search filter
  if (payment_type) {
    conditions.push(`pt.name ILIKE $${idx++}`);
    values.push(`%${payment_type}%`);
  }

  if (datetime) {
    conditions.push(
      `(b.pickup_date::text || ' ' || b.pickup_time) ILIKE $${idx++}`,
    );
    values.push(`%${datetime}%`);
  }

  if (fare) {
    conditions.push(`b.fares::text ILIKE $${idx++}`);
    values.push(`%${fare}%`);
  }

  if (parking_charges) {
    conditions.push(`b.parking_charges::text ILIKE $${idx++}`);
    values.push(`%${parking_charges}%`);
  }

  if (waiting_charges) {
    conditions.push(`b.waiting_charges::text ILIKE $${idx++}`);
    values.push(`%${waiting_charges}%`);
  }

  if (extra_drop_charges) {
    conditions.push(`b.extra_drop_charges::text ILIKE $${idx++}`);
    values.push(`%${extra_drop_charges}%`);
  }

  if (meet_and_greet) {
    conditions.push(`b.meet_and_greet::text ILIKE $${idx++}`);
    values.push(`%${meet_and_greet}%`);
  }

  if (congestion_charges) {
    conditions.push(`b.congestion_charges::text ILIKE $${idx++}`);
    values.push(`%${congestion_charges}%`);
  }

  if (total_charges) {
    conditions.push(`b.total_charges::text ILIKE $${idx++}`);
    values.push(`%${total_charges}%`);
  }

  const sql = `
    ${ENRICHED_SELECT}
    WHERE ${conditions.join(" AND ")}
    ORDER BY b.pickup_date ASC, b.pickup_time ASC
  `;

  const { rows } = await pool.query(sql, values);
  return rows;
};

// ---------------------------------------------------------
// GET BOOKINGS BY REFERENCE NUMBER
// ---------------------------------------------------------
const getBookingByReferenceNumber = async (reference_number) => {
  const sql = `
    ${ENRICHED_SELECT}
    WHERE b.reference_number = $1
  `;
  const res = await pool.query(sql, [reference_number]);
  return res.rows[0];
};

// ---------------------------------------------------------
// GET ALL BOOKINGS WHICH ARE NOT COMPLETED
// ---------------------------------------------------------
const getClearBookings = async ({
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
}) => {
  const values = [];
  let index = 1;

  let where = `
    WHERE b.booking_status_id IN (2,3,6,9,10)
    AND b.trash = false
  `;

  if (reference_number) {
    where += ` AND LOWER(b.reference_number) LIKE LOWER($${index})`;
    values.push(`%${reference_number}%`);
    index++;
  }

  if (pickup_date) {
    where += ` AND b.pickup_date = $${index}`;
    values.push(pickup_date);
    index++;
  }

  if (customer) {
    where += ` AND LOWER(b.name) LIKE LOWER($${index})`;
    values.push(`%${customer}%`);
    index++;
  }

  if (pickup) {
    where += ` AND LOWER(b.pickup) LIKE LOWER($${index})`;
    values.push(`%${pickup}%`);
    index++;
  }

  if (dropoff) {
    where += ` AND LOWER(b.dropoff) LIKE LOWER($${index})`;
    values.push(`%${dropoff}%`);
    index++;
  }

  if (driver) {
    where += ` AND LOWER(d.username) LIKE LOWER($${index})`;
    values.push(`%${driver}%`);
    index++;
  }

  if (booking_status) {
    where += ` AND LOWER(bs.booking_status) LIKE LOWER($${index})`;
    values.push(`%${booking_status}%`);
    index++;
  }

  if (company_id) {
    where += ` AND b.company_id = $${index}`;
    values.push(Number(company_id));
    index++;
  }

  // PAGINATION CALCULATIONS
  const pageNum = parseInt(page, 10) || 1;
  const limitNum = parseInt(limit, 10) || 20;
  const offset = (pageNum - 1) * limitNum;

  // Safe execution with CTE wrapper & window function
  const sql = `
    WITH main_query AS (
      ${ENRICHED_SELECT}
      ${where}
      ORDER BY
        b.pickup_date DESC,
        b.pickup_time DESC
    )
    SELECT *, COUNT(*) OVER() AS total_count
    FROM main_query
    LIMIT $${index} OFFSET $${index + 1}
  `;

  const queryValues = [...values, limitNum, offset];

  const result = await pool.query(sql, queryValues);

  const totalRecords =
    result.rows.length > 0 ? parseInt(result.rows[0].total_count, 10) : 0;

  // Clean total_count from each row object
  const rows = result.rows.map((row) => {
    const { total_count, ...record } = row;
    return record;
  });

  return {
    rows,
    total: totalRecords,
    total_pages: Math.ceil(totalRecords / limitNum),
    page: pageNum,
    limit: limitNum,
    count: rows.length,
  };
};

// ---------------------------------------------------------
// CLEAR SELECTED BOOKINGS
// ---------------------------------------------------------
const clearSelectedBookings = async (driver_id, ids) => {
  const sql = `
    UPDATE bookings
    SET
      booking_status_id = 11,
      completed = TRUE,
      controller_completed = TRUE,
      driver_id = $1,
      updated_at = NOW()
    WHERE id = ANY($2::int[])
  `;

  await pool.query(sql, [driver_id, ids]);
};

// ---------------------------------------------------------
// CLEAR ALL SELECTED BOOKINGS
// ---------------------------------------------------------
const clearAllBookings = async () => {
  const sql = `
    UPDATE bookings
    SET
        booking_status_id = 11,
        completed = true,
        controller_completed = true,
        updated_at = NOW()
    WHERE booking_status_id IN (2,3,6,9,10)
    AND trash = false
    `;

  await pool.query(sql);
};

// ---------------------------------------------------------
// GET DRIVERS EARNING BOOKINGS
// ---------------------------------------------------------
const getDriverEarningsBookings = async ({
  driver_id,
  from_date,
  to_date,
  booking_status_id = 11,
  company_id,
}) => {
  const params = [];
  let idx = 1;

  let where = `
    WHERE b.driver_id = $${idx++}
      AND b.booking_status_id = $${idx++}
      AND b.trash = false
  `;

  params.push(driver_id);
  params.push(booking_status_id);

  // Filter by Pickup Date
  if (from_date && to_date) {
    where += `
      AND b.pickup_date::date
      BETWEEN $${idx++}::date AND $${idx++}::date
    `;

    params.push(from_date);
    params.push(to_date);
  }

  // Company Filter
  if (company_id) {
    where += `
      AND b.company_id = $${idx++}
    `;
    params.push(Number(company_id));
  }

  const sql = `
    ${ENRICHED_SELECT}
    ${where}
    ORDER BY
      b.pickup_date::date DESC,
      TRIM(COALESCE(b.pickup_time, '00:00:00'))::time DESC,
      b.id DESC
  `;

  const result = await pool.query(sql, params);

  return result.rows;
};

// ---------------------------------------------------------
// NO PICKUP DASHBOARD BOOKING
// ---------------------------------------------------------
const noPickupDashboardBooking = async (id) => {
  const query = `
    UPDATE bookings
    SET booking_status_id = 8,
        driver_id = NULL
    WHERE id = $1
  `;
  return pool.query(query, [id]);
};

// ---------------------------------------------------------
// GET FOLLOW ON BOOKING HISTORY BY DRIVER ID
// ---------------------------------------------------------
const getFutureBookingHIstoryByDriverId = async (driver_id) => {
  const whereClause = `
    WHERE b.driver_id = $1 
    AND b.future = true
    AND b.booking_status_id != 11
  `;

  const values = [driver_id];

  const sql = `
    ${ENRICHED_SELECT}
    ${whereClause}
    ORDER BY 
      b.pickup_date DESC,
      b.pickup_time DESC
  `;

  const res = await pool.query(sql, values);
  return res.rows;
};

// ---------------------------------------------------------
// DELETE BOOKING BY ID
// ---------------------------------------------------------
const deleteBookingByIdModel = async (id) => {
  const q = `
    DELETE FROM bookings
    WHERE id = $1
    RETURNING *
  `;

  const { rows } = await pool.query(q, [id]);

  return rows[0] || null;
};

// ---------------------------------------------------------
// CHECKING ID IS PRESENT OR NOT (FOR PERMANENT DELETE)
// ---------------------------------------------------------
const findBookingforDelete = async (id) => {
  const query = `
    SELECT 
      b.*,
      vt.name as vehicle_type_name,
      d.name as driver_name,
      v.color,
      v.make,
      v.model,
      v.vehicle_number
    FROM bookings b
    LEFT JOIN vehicle_types vt ON b.vehicle_type_id = vt.id
    LEFT JOIN drivers d ON b.driver_id = d.id
    LEFT JOIN vehicles v ON d.vehicle_id = v.id
    WHERE b.id = $1
  `;

  return pool.query(query, [id]);
};

// ---------------------------------------------------------
// GET SEARCH BOOKINGS DATA
// ---------------------------------------------------------
const getSearchBookingsData = async ({
  // Top Filters
  name,
  mobile,
  telephone,
  from_date,
  to_date,

  // Table Column Specific Searches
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
}) => {
  const conditions = ["b.trash = false"];
  const params = [];
  let idx = 1;

  // =========================
  // TOP FILTERS LOGIC
  // =========================

  if (name) {
    conditions.push(`b.name ILIKE $${idx++}`);
    params.push(`%${name.trim()}%`);
  }

  if (mobile) {
    conditions.push(`b.mobile ILIKE $${idx++}`);
    params.push(`%${mobile.trim()}%`);
  }

  if (telephone) {
    conditions.push(`b.telephone ILIKE $${idx++}`);
    params.push(`%${telephone.trim()}%`);
  }

  if (from_date) {
    conditions.push(
      `TO_DATE(b.pickup_date, 'YYYY-FMMM-FMDD') >= TO_DATE($${idx++}, 'YYYY-MM-DD')`,
    );
    params.push(from_date);
  }

  if (to_date) {
    conditions.push(
      `TO_DATE(b.pickup_date, 'YYYY-FMMM-FMDD') <= TO_DATE($${idx++}, 'YYYY-MM-DD')`,
    );
    params.push(to_date);
  }

  // =========================
  // COLUMN SEARCH FILTERS
  // =========================

  if (search_ref) {
    conditions.push(`b.reference_number ILIKE $${idx++}`);
    params.push(`%${search_ref.trim()}%`);
  }

  if (search_datetime) {
    conditions.push(`(b.pickup_date || ' ' || b.pickup_time) ILIKE $${idx++}`);
    params.push(`%${search_datetime.trim()}%`);
  }

  if (search_vehicle) {
    conditions.push(`vt.name ILIKE $${idx++}`);
    params.push(`%${search_vehicle.trim()}%`);
  }

  if (search_pickup) {
    conditions.push(`b.pickup ILIKE $${idx++}`);
    params.push(`%${search_pickup.trim()}%`);
  }

  if (search_dropoff) {
    conditions.push(`b.dropoff ILIKE $${idx++}`);
    params.push(`%${search_dropoff.trim()}%`);
  }

  if (search_fares) {
    conditions.push(`COALESCE(b.fares, 0)::text ILIKE $${idx++}`);
    params.push(`%${search_fares.trim()}%`);
  }

  if (search_customer) {
    conditions.push(`b.name ILIKE $${idx++}`);
    params.push(`%${search_customer.trim()}%`);
  }

  if (search_account) {
    conditions.push(`a.name ILIKE $${idx++}`);
    params.push(`%${search_account.trim()}%`);
  }

  if (search_driver) {
    conditions.push(`(d.name ILIKE $${idx} OR d.username ILIKE $${idx})`);
    idx++;
    params.push(`%${search_driver.trim()}%`);
  }

  if (search_payment_type) {
    conditions.push(`pt.name ILIKE $${idx++}`);
    params.push(`%${search_payment_type.trim()}%`);
  }

  if (search_status) {
    conditions.push(`bs.booking_status ILIKE $${idx++}`);
    params.push(`%${search_status.trim()}%`);
  }

  if (company_id) {
    conditions.push(`b.company_id = $${idx++}`);
    params.push(Number(company_id));
  }

  const whereClause = `WHERE ${conditions.join(" AND ")}`;

  // =========================
  // MAIN QUERY
  // =========================

  const sql = `
    ${ENRICHED_SELECT}
    ${whereClause}
    ORDER BY
      TO_DATE(b.pickup_date, 'YYYY-FMMM-FMDD') DESC,
      TRIM(b.pickup_time)::time DESC
  `;

  const result = await pool.query(sql, params);

  // =========================
  // STATS QUERY
  // =========================

  const countsSql = `
    SELECT 
      COUNT(CASE WHEN bs.booking_status = 'prebooking' THEN 1 END) AS prebookings,
      COUNT(CASE WHEN bs.booking_status = 'quoted' THEN 1 END) AS quoted,
      COUNT(CASE WHEN b.booking_source = 'ivr' THEN 1 END) AS ivr,
      COUNT(CASE WHEN b.booking_source = 'web' THEN 1 END) AS web,
      COUNT(CASE WHEN b.booking_source = 'app' THEN 1 END) AS app,
      COUNT(CASE WHEN b.created_at >= NOW() - INTERVAL '1 day' THEN 1 END) AS recent,
      COUNT(*) AS total_bookings
    FROM bookings b
    LEFT JOIN booking_statuses bs ON b.booking_status_id = bs.id
    WHERE b.trash = false
  `;

  const countsResult = await pool.query(countsSql);
  const countsData = countsResult.rows[0];

  return {
    rows: result.rows,
    bookingCount: {
      status: true,
      bookings: parseInt(countsData.total_bookings, 10) || 0,
      prebookings: parseInt(countsData.prebookings, 10) || 0,
      recent: parseInt(countsData.recent, 10) || 0,
      quoted: parseInt(countsData.quoted, 10) || 0,
      web: parseInt(countsData.web, 10) || 0,
      app: parseInt(countsData.app, 10) || 0,
      ivr: parseInt(countsData.ivr, 10) || 0,
    },
  };
};

// ---------------------------------------------------------
// GET DRIVER BOOKINGS STATISTICS DATA
// ---------------------------------------------------------
const getDriverBookingStatisticsData = async ({
  driver_id,
  page = 1,
  limit = 100,
  filters = {},
}) => {
  const offset = (page - 1) * limit;

  // Base Condition: Non-trashed bookings for given Driver
  const conditions = ["b.trash = false", `b.driver_id = $1`];
  const params = [driver_id];
  let idx = 2;

  // Payment Type Filter ("all", null ya specific IDs e.g. "1,2")
  if (filters.payment_type_id && filters.payment_type_id !== "all") {
    const paymentTypes = String(filters.payment_type_id)
      .split(",")
      .map((id) => Number(id.trim()))
      .filter((id) => !isNaN(id));

    if (paymentTypes.length === 1) {
      conditions.push(`b.payment_type_id = $${idx++}`);
      params.push(paymentTypes[0]);
    } else if (paymentTypes.length > 1) {
      conditions.push(`b.payment_type_id = ANY($${idx++}::int[])`);
      params.push(paymentTypes);
    }
  }

  // Custom Date Filters
  if (filters.from_date) {
    conditions.push(
      `TO_DATE(b.pickup_date, 'YYYY-FMMM-FMDD') >= TO_DATE($${idx++}, 'YYYY-MM-DD')`,
    );
    params.push(filters.from_date);
  }
  if (filters.to_date) {
    conditions.push(
      `TO_DATE(b.pickup_date, 'YYYY-FMMM-FMDD') <= TO_DATE($${idx++}, 'YYYY-MM-DD')`,
    );
    params.push(filters.to_date);
  }

  // Time Filters
  if (filters.from_time) {
    conditions.push(`TRIM(b.pickup_time)::time >= $${idx++}::time`);
    params.push(filters.from_time);
  }
  if (filters.to_time) {
    conditions.push(`TRIM(b.pickup_time)::time <= $${idx++}::time`);
    params.push(filters.to_time);
  }

  // Dropdown / ID Filters
  if (filters.booking_status_id) {
    const statuses = String(filters.booking_status_id)
      .split(",")
      .map((id) => Number(id.trim()))
      .filter((id) => !isNaN(id));
    if (statuses.length === 1) {
      conditions.push(`b.booking_status_id = $${idx++}`);
      params.push(statuses[0]);
    } else if (statuses.length > 1) {
      conditions.push(`b.booking_status_id = ANY($${idx++}::int[])`);
      params.push(statuses);
    }
  }

  if (filters.account_id) {
    conditions.push(`b.account_id = $${idx++}`);
    params.push(filters.account_id);
  }
  if (filters.employee_id) {
    conditions.push(`b.employee_id = $${idx++}`);
    params.push(filters.employee_id);
  }
  if (filters.subsidiary_id) {
    conditions.push(`b.subsidiary_id = $${idx++}`);
    params.push(filters.subsidiary_id);
  }

  // Search Filters
  if (filters.customer) {
    conditions.push(`b.name ILIKE $${idx++}`);
    params.push(`%${filters.customer}%`);
  }
  if (filters.mobile) {
    conditions.push(`b.mobile ILIKE $${idx++}`);
    params.push(`%${filters.mobile}%`);
  }
  if (filters.telephone) {
    conditions.push(`b.telephone ILIKE $${idx++}`);
    params.push(`%${filters.telephone}%`);
  }
  if (filters.department) {
    conditions.push(`b.department ILIKE $${idx++}`);
    params.push(`%${filters.department}%`);
  }
  if (filters.order_number) {
    conditions.push(`b.order_number ILIKE $${idx++}`);
    params.push(`%${filters.order_number}%`);
  }
  if (filters.booked_by) {
    conditions.push(`b.booked_by ILIKE $${idx++}`);
    params.push(`%${filters.booked_by}%`);
  }
  if (filters.reference_number) {
    conditions.push(`b.reference_number ILIKE $${idx++}`);
    params.push(`%${filters.reference_number}%`);
  }
  if (filters.pickup) {
    conditions.push(`b.pickup ILIKE $${idx++}`);
    params.push(`%${filters.pickup}%`);
  }
  if (filters.dropoff) {
    conditions.push(`b.dropoff ILIKE $${idx++}`);
    params.push(`%${filters.dropoff}%`);
  }
  if (filters.invoice_number) {
    conditions.push(`b.invoice_number ILIKE $${idx++}`);
    params.push(`%${filters.invoice_number}%`);
  }
  if (filters.datetime) {
    conditions.push(`(b.pickup_date || ' ' || b.pickup_time) ILIKE $${idx++}`);
    params.push(`%${filters.datetime}%`);
  }

  // Joined Tables Text Filters
  if (filters.account_name) {
    conditions.push(`a.name ILIKE $${idx++}`);
    params.push(`%${filters.account_name}%`);
  }
  if (filters.payment_type_name) {
    conditions.push(`pt.name ILIKE $${idx++}`);
    params.push(`%${filters.payment_type_name}%`);
  }
  if (filters.driver_name) {
    conditions.push(`d.name ILIKE $${idx++}`);
    params.push(`%${filters.driver_name}%`);
  }
  if (filters.subsidiary_name) {
    conditions.push(`s.name ILIKE $${idx++}`);
    params.push(`%${filters.subsidiary_name}%`);
  }
  if (filters.status_name) {
    conditions.push(`bs.booking_status ILIKE $${idx++}`);
    params.push(`%${filters.status_name}%`);
  }
  if (filters.journey_type) {
    conditions.push(`jt.journey_type ILIKE $${idx++}`);
    params.push(`%${filters.journey_type}%`);
  }
  if (filters.vehicle_type) {
    conditions.push(`vt.name ILIKE $${idx++}`);
    params.push(`%${filters.vehicle_type}%`);
  }
  if (filters.fare) {
    conditions.push(`b.fares::text ILIKE $${idx++}`);
    params.push(`%${filters.fare}%`);
  }
  if (filters.acc_fare) {
    conditions.push(`b.company_price::text ILIKE $${idx++}`);
    params.push(`%${filters.acc_fare}%`);
  }

  // Charge Filters
  if (filters.pc) {
    conditions.push(`b.parking_charges::text ILIKE $${idx++}`);
    params.push(`%${filters.pc}%`);
  }
  if (filters.wc) {
    conditions.push(`b.waiting_charges::text ILIKE $${idx++}`);
    params.push(`%${filters.wc}%`);
  }
  if (filters.edc) {
    conditions.push(`b.extra_drop_charges::text ILIKE $${idx++}`);
    params.push(`%${filters.edc}%`);
  }
  if (filters.mg) {
    conditions.push(`b.meet_and_greet::text ILIKE $${idx++}`);
    params.push(`%${filters.mg}%`);
  }
  if (filters.cc) {
    conditions.push(`b.congestion_charges::text ILIKE $${idx++}`);
    params.push(`%${filters.cc}%`);
  }
  if (filters.total_val) {
    conditions.push(`b.total_charges::text ILIKE $${idx++}`);
    params.push(`%${filters.total_val}%`);
  }

  const whereClause = `WHERE ${conditions.join(" AND ")}`;

  // 1. Summary Cards Query
  let pTypeCardCondition = "";
  let cardParams = [driver_id];
  if (filters.payment_type_id && filters.payment_type_id !== "all") {
    const paymentTypes = String(filters.payment_type_id)
      .split(",")
      .map((id) => Number(id.trim()))
      .filter((id) => !isNaN(id));
    if (paymentTypes.length === 1) {
      pTypeCardCondition = "AND b.payment_type_id = $2";
      cardParams.push(paymentTypes[0]);
    } else if (paymentTypes.length > 1) {
      pTypeCardCondition = "AND b.payment_type_id = ANY($2::int[])";
      cardParams.push(paymentTypes);
    }
  }

  const summaryCardsSql = `
    SELECT
      COALESCE(SUM(CASE WHEN TO_DATE(b.pickup_date, 'YYYY-FMMM-FMDD') = CURRENT_DATE THEN COALESCE(b.fares, 0) ELSE 0 END), 0) AS today_earnings,
      COUNT(CASE WHEN TO_DATE(b.pickup_date, 'YYYY-FMMM-FMDD') = CURRENT_DATE THEN 1 END) AS today_bookings,

      COALESCE(SUM(CASE WHEN TO_DATE(b.pickup_date, 'YYYY-FMMM-FMDD') = CURRENT_DATE - INTERVAL '1 day' THEN COALESCE(b.fares, 0) ELSE 0 END), 0) AS yesterday_earnings,
      COUNT(CASE WHEN TO_DATE(b.pickup_date, 'YYYY-FMMM-FMDD') = CURRENT_DATE - INTERVAL '1 day' THEN 1 END) AS yesterday_bookings,

      COALESCE(SUM(CASE WHEN TO_DATE(b.pickup_date, 'YYYY-FMMM-FMDD') >= CURRENT_DATE - INTERVAL '7 days' THEN COALESCE(b.fares, 0) ELSE 0 END), 0) AS last_week_earnings,
      COUNT(CASE WHEN TO_DATE(b.pickup_date, 'YYYY-FMMM-FMDD') >= CURRENT_DATE - INTERVAL '7 days' THEN 1 END) AS last_week_bookings,

      COALESCE(SUM(CASE WHEN TO_DATE(b.pickup_date, 'YYYY-FMMM-FMDD') >= CURRENT_DATE - INTERVAL '30 days' THEN COALESCE(b.fares, 0) ELSE 0 END), 0) AS last_month_earnings,
      COUNT(CASE WHEN TO_DATE(b.pickup_date, 'YYYY-FMMM-FMDD') >= CURRENT_DATE - INTERVAL '30 days' THEN 1 END) AS last_month_bookings

    FROM bookings b
    WHERE b.trash = false AND b.driver_id = $1 ${pTypeCardCondition}
  `;

  // Base query without SELECT for aggregations
  const baseFromAndJoins = ENRICHED_SELECT.substring(
    ENRICHED_SELECT.indexOf("FROM bookings b"),
  );

  // 2. Count Query
  const countSql = `SELECT COUNT(*) AS total ${baseFromAndJoins} ${whereClause}`;

  // 3. Totals Query
  const totalsSql = `
    SELECT
      COUNT(*) AS total_bookings,
      COALESCE(SUM(b.fares), 0) AS total_earnings,
      COALESCE(SUM(CASE WHEN b.account_id IS NOT NULL THEN b.fares ELSE 0 END), 0) AS total_account_earnings
    ${baseFromAndJoins}
    ${whereClause}
  `;

  // Dynamic Sorting
  const sortDirection =
    filters.sort_order?.toUpperCase() === "ASC" ? "ASC" : "DESC";
  let orderColumn =
    "(TO_DATE(b.pickup_date,'YYYY-FMMM-FMDD') + TRIM(b.pickup_time)::time)";

  if (filters.sort_by === "reference_number")
    orderColumn = "b.reference_number";
  if (filters.sort_by === "fare") orderColumn = "b.fares";
  if (filters.sort_by === "customer") orderColumn = "b.name";

  // 4. Main Data Query (Uses full ENRICHED_SELECT as provided)
  const dataSql = `
    ${ENRICHED_SELECT}
    ${whereClause}
    ORDER BY ${orderColumn} ${sortDirection}
    OFFSET $${idx++} LIMIT $${idx++}
  `;

  const dataParams = [...params, offset, limit];

  // Parallel Execution
  const [cardsRes, countRes, totalsRes, dataRes] = await Promise.all([
    pool.query(summaryCardsSql, cardParams),
    pool.query(countSql, params),
    pool.query(totalsSql, params),
    pool.query(dataSql, dataParams),
  ]);

  const cards = cardsRes.rows[0];

  return {
    rows: dataRes.rows,
    total: parseInt(countRes.rows[0].total),
    summaryCards: {
      today: {
        earnings: Number(cards.today_earnings),
        bookings: Number(cards.today_bookings),
      },
      yesterday: {
        earnings: Number(cards.yesterday_earnings),
        bookings: Number(cards.yesterday_bookings),
      },
      last_week: {
        earnings: Number(cards.last_week_earnings),
        bookings: Number(cards.last_week_bookings),
      },
      last_month: {
        earnings: Number(cards.last_month_earnings),
        bookings: Number(cards.last_month_bookings),
      },
    },
    totals: {
      total_bookings: Number(totalsRes.rows[0].total_bookings || 0),
      total_earnings: Number(totalsRes.rows[0].total_earnings || 0),
      total_account_earnings: Number(
        totalsRes.rows[0].total_account_earnings || 0,
      ),
    },
  };
};

// ---------------------------------------------------------
// FIND BOOKING + ASSOCIATED RETURN BOOKING
// ---------------------------------------------------------
const findBookingPairById = async (id) => {
  const query = `
    SELECT *
    FROM bookings
    WHERE id = $1
       OR associated_booking = $1
       OR id = (
         SELECT associated_booking
         FROM bookings
         WHERE id = $1
       )
    ORDER BY id ASC
  `;

  const result = await pool.query(query, [id]);

  return result.rows;
};

// ---------------------------------------------------------
// UPDATE BOOKING STATUS TO CANCELLED (ID 12)
// ---------------------------------------------------------
const cancelBookingById = async (id, cancelled_reason) => {
  const query = `
    UPDATE bookings
    SET booking_status_id = 12,
        updated_at = NOW(),
        cancelled_reason = $2
    WHERE id = $1
    RETURNING *
  `;
  const result = await pool.query(query, [id, cancelled_reason]);
  return result.rows[0];
};

// ---------------------------------------------------------
// GET BOOKINGS BY ID (FOR DRIVER APP AND CUSTOMER APP)
// ---------------------------------------------------------
const getBookingDriverCustomerById = async (id) => {
  const sql = `
    ${ENRICHED_SELECT}
    WHERE b.id = $1
  `;
  const res = await pool.query(sql, [id]);
  return res.rows[0];
};

// ---------------------------------------------------------
// GET CUSTOMER BOOKINGS BY CATEGORY & COUNTS
// ---------------------------------------------------------
const getCustomerBookingsAndStats = async (customerId) => {
  // 1️⃣ Get categorized bookings query
  // Note: Adjust status IDs according to your database scheme:
  // e.g. status_id: Completed = 11, Cancelled = 12, Quoted = 13, etc.
  const bookingsQuery = `
    ${ENRICHED_SELECT}
    WHERE b.customer_id = $1 AND b.trash = false
    ORDER BY b.pickup_date DESC
  `;

  const bookingsResult = await pool.query(bookingsQuery, [customerId]);
  const allBookings = bookingsResult.rows;

  return allBookings;
};

// ---------------------------------------------------------
// GET CUSTOMER BOOKINGS STATS (TOTAL, CURRENT, COMPLETED, CANCELLED, QUOTED)
// ---------------------------------------------------------
const getCustomerBookingStats = async (customerId) => {
  const sql = `
    SELECT 
      COUNT(*)::int AS total_bookings,
      
      -- Current Bookings: Today's date (Pickup date == Current Date)
      COUNT(
        CASE 
          WHEN b.pickup_date::date = CURRENT_DATE THEN 1 
        END
      )::int AS current_bookings,
      
      -- Completed Bookings: Status 11 AND Date is before Today (Past)
      COUNT(
        CASE 
          WHEN b.booking_status_id = 11 AND b.pickup_date::date < CURRENT_DATE THEN 1 
        END
      )::int AS completed_bookings,
      
      -- Cancelled Bookings: Status 12
      COUNT(
        CASE 
          WHEN b.booking_status_id = 12 THEN 1 
        END
      )::int AS cancelled_bookings,
      
      -- Quoted Bookings: quoted flag is true
      COUNT(
        CASE 
          WHEN b.quoted = true THEN 1 
        END
      )::int AS quoted_bookings

    FROM bookings b
    WHERE b.customer_id = $1 AND b.trash = false;
  `;

  const { rows } = await pool.query(sql, [customerId]);
  return rows[0];
};

// ---------------------------------------------------------
// GET ALL MULTI BOOKINGS MODEL (Updated Order inside CTE)
// ---------------------------------------------------------
const getAllMultiBookings = async ({
  offset = 0,
  limit = 20,
  filters = {},
}) => {
  let whereClauses = [
    "b.multi_booking_id IS NOT NULL AND b.trash = false AND b.booking_type_id = 2",
  ];
  let queryParams = [];

  if (filters.reference_number) {
    queryParams.push(`%${filters.reference_number}%`);
    whereClauses.push(`b.reference_number ILIKE $${queryParams.length}`);
  }

  if (filters.name) {
    queryParams.push(`%${filters.name}%`);
    whereClauses.push(`b.name ILIKE $${queryParams.length}`);
  }

  if (filters.pickup) {
    queryParams.push(`%${filters.pickup}%`);
    whereClauses.push(`b.pickup ILIKE $${queryParams.length}`);
  }

  if (filters.dropoff) {
    queryParams.push(`%${filters.dropoff}%`);
    whereClauses.push(`b.dropoff ILIKE $${queryParams.length}`);
  }

  if (filters.company_id) {
    queryParams.push(filters.company_id);
    whereClauses.push(`b.company_id = $${queryParams.length}`);
  }

  if (filters.mobile) {
    queryParams.push(`%${filters.mobile}%`);
    whereClauses.push(`b.mobile ILIKE $${queryParams.length}`);
  }

  const whereString =
    whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";

  const limitParamIndex = queryParams.length + 1;
  const offsetParamIndex = queryParams.length + 2;

  // CHANGED: CTE ORDER BY b.id ASC kardi hai taakay har multi_booking_id ki PEHLI booking pick ho (e.g. 1370 & 1375)
  const sql = `
    WITH distinct_multi_bookings AS (
      SELECT DISTINCT ON (b.multi_booking_id) b.id
      FROM bookings b
      ${whereString}
      ORDER BY b.multi_booking_id ASC, b.id ASC
    )
    ${ENRICHED_SELECT}
    WHERE b.id IN (SELECT id FROM distinct_multi_bookings)
    ORDER BY b.id DESC
    LIMIT $${limitParamIndex} OFFSET $${offsetParamIndex}
  `;

  const { rows } = await pool.query(sql, [...queryParams, limit, offset]);

  // Total unique multi_booking_ids count
  const countSql = `
    SELECT COUNT(DISTINCT b.multi_booking_id) AS total
    FROM bookings b
    ${whereString}
  `;
  const countResult = await pool.query(countSql, queryParams);
  const total = parseInt(countResult.rows[0]?.total || 0, 10);

  return { rows, total };
};

// ---------------------------------------------------------
// GET COMPANY ID BY BOOKING ID
// ---------------------------------------------------------
const getCompanyIdByBookingId = async (bookingId) => {
  const sql = `
    SELECT company_id
    FROM bookings
    WHERE id = $1
  `;
  const { rows } = await pool.query(sql, [bookingId]);
  return rows[0]?.company_id;
};

// ---------------------------------------------------------
// FETCH ALL BOOKINGS BY SPECIFIC MULTI BOOKING ID MODEL
// ---------------------------------------------------------
// const fetchBookingsByMultiBookingId = async (multiBookingId) => {
//   const sql = `
//     ${ENRICHED_SELECT}
//     WHERE b.multi_booking_id = $1
//     ORDER BY b.pickup_date ASC, b.pickup_time ASC
//   `;

//   const { rows } = await pool.query(sql, [multiBookingId]);
//   return rows;
// };

// ---------------------------------------------------------
// FETCH ALL BOOKINGS BY SPECIFIC MULTI BOOKING ID WITH FILTERS MODEL
// ---------------------------------------------------------
const fetchBookingsByMultiBookingId = async (multiBookingId, filters = {}) => {
  let queryParams = [multiBookingId];
  let conditions = ["b.multi_booking_id = $1"];

  // 1. Reference Number Filter (Partial match ke liye ILIKE use kar sakte hain)
  if (filters.reference_number) {
    queryParams.push(`%${filters.reference_number}%`);
    conditions.push(`b.reference_number ILIKE $${queryParams.length}`);
  }

  // 2. Pickup Date Filter
  if (filters.pickup_date) {
    queryParams.push(filters.pickup_date);
    conditions.push(`b.pickup_date = $${queryParams.length}`);
  }

  // 3. Journey Type Filter
  if (filters.journey_type_id) {
    queryParams.push(`%${filters.journey_type_id}%`);
    conditions.push(`jt.journey_type ILIKE $${queryParams.length}`);
  }

  const whereClause = conditions.join(" AND ");

  const sql = `
    ${ENRICHED_SELECT}
    WHERE ${whereClause}
    ORDER BY b.pickup_date ASC, b.pickup_time ASC
  `;

  const { rows } = await pool.query(sql, queryParams);
  return rows;
};

// ---------------------------------------------------------
// GET BOOKINGS FOR CUSTOMER PRE INVOICE
// ---------------------------------------------------------
const getBookingsForCustomerPreInvoice = async (filters) => {
  const {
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
  } = filters;

  const conditions = [];
  const values = [];
  let idx = 1;

  // 1. Mandatory / Base Filters (Dynamic Indexing ke sath)
  conditions.push(`b.customer_id = $${idx++}`);
  values.push(customer_id);

  conditions.push(`b.pickup_date::date BETWEEN $${idx++} AND $${idx++}`);
  values.push(from_date, to_date);

  conditions.push(`b.payment_type_id = ANY($${idx++}::int[])`);
  values.push(payment_type_ids);

  conditions.push(`b.booking_status_id = 1`);

  // 2. Search Filters
  if (ref_number) {
    conditions.push(`b.reference_number ILIKE $${idx++}`);
    values.push(`%${ref_number}%`);
  }

  if (pickup) {
    conditions.push(`b.pickup ILIKE $${idx++}`);
    values.push(`%${pickup}%`);
  }

  if (dropoff) {
    conditions.push(`b.dropoff ILIKE $${idx++}`);
    values.push(`%${dropoff}%`);
  }

  if (customer) {
    conditions.push(`b.name ILIKE $${idx++}`);
    values.push(`%${customer}%`);
  }

  if (vehicle) {
    conditions.push(`vt.name ILIKE $${idx++}`);
    values.push(`%${vehicle}%`);
  }

  if (journey_type) {
    conditions.push(`jt.journey_type ILIKE $${idx++}`);
    values.push(`%${journey_type}%`);
  }

  // 👇 Payment Type Name (pt.name) search filter
  if (payment_type) {
    conditions.push(`pt.name ILIKE $${idx++}`);
    values.push(`%${payment_type}%`);
  }

  if (datetime) {
    conditions.push(
      `(b.pickup_date::text || ' ' || b.pickup_time) ILIKE $${idx++}`,
    );
    values.push(`%${datetime}%`);
  }

  if (fare) {
    conditions.push(`b.fares::text ILIKE $${idx++}`);
    values.push(`%${fare}%`);
  }

  if (parking_charges) {
    conditions.push(`b.parking_charges::text ILIKE $${idx++}`);
    values.push(`%${parking_charges}%`);
  }

  if (waiting_charges) {
    conditions.push(`b.waiting_charges::text ILIKE $${idx++}`);
    values.push(`%${waiting_charges}%`);
  }

  if (extra_drop_charges) {
    conditions.push(`b.extra_drop_charges::text ILIKE $${idx++}`);
    values.push(`%${extra_drop_charges}%`);
  }

  if (meet_and_greet) {
    conditions.push(`b.meet_and_greet::text ILIKE $${idx++}`);
    values.push(`%${meet_and_greet}%`);
  }

  if (congestion_charges) {
    conditions.push(`b.congestion_charges::text ILIKE $${idx++}`);
    values.push(`%${congestion_charges}%`);
  }

  if (total_charges) {
    conditions.push(`b.total_charges::text ILIKE $${idx++}`);
    values.push(`%${total_charges}%`);
  }

  const sql = `
    ${ENRICHED_SELECT}
    WHERE ${conditions.join(" AND ")}
    ORDER BY b.pickup_date ASC, b.pickup_time ASC
  `;

  const { rows } = await pool.query(sql, values);
  return rows;
};

// ---------------------------------------------------------
// GET DRIVER PCO REPORT
// ---------------------------------------------------------
const getDriverPcoReport = async ({
  from_date,
  to_date,
  subsidiary_id,
  booking_status_ids,
  company_id,
}) => {
  const conditions = [
    "b.trash = false",
    "b.driver_id IS NOT NULL",
    "b.booking_status_id = ANY($1::int[])",
  ];
  const params = [booking_status_ids];
  let idx = 2;

  if (from_date) {
    conditions.push(`b.pickup_date::date >= $${idx++}::date`);
    params.push(from_date);
  }

  if (to_date) {
    conditions.push(`b.pickup_date::date <= $${idx++}::date`);
    params.push(to_date);
  }

  if (subsidiary_id) {
    conditions.push(`b.subsidiary_id = $${idx++}`);
    params.push(Number(subsidiary_id));
  }
  if (company_id) {
    conditions.push(`b.company_id = $${idx++}`);
    params.push(Number(company_id));
  }

  const sql = `
    SELECT
      d.id AS driver_id,
      d.username,
      d.phc_driver_number,
      SPLIT_PART(TRIM(COALESCE(d.name, '')), ' ', 1) AS first_name,
      CASE
        WHEN POSITION(' ' IN TRIM(COALESCE(d.name, ''))) > 0
          THEN SUBSTRING(TRIM(COALESCE(d.name, '')) FROM POSITION(' ' IN TRIM(COALESCE(d.name, ''))) + 1)
        ELSE ''
      END AS last_name,
      COALESCE(d.name, '') AS driver_name,
      COALESCE(v.vehicle_number, d.phc_vehicle_number, '') AS vehicle_number,
      COALESCE(vt.name, '') AS vehicle_type,
      COUNT(b.id)::text AS count
    FROM bookings b
    INNER JOIN drivers d
      ON b.driver_id = d.id
    LEFT JOIN vehicles v
      ON COALESCE(b.vehicle_id, d.vehicle_id) = v.id
    LEFT JOIN vehicle_types vt
      ON COALESCE(b.vehicle_type_id, v.vehicle_type_id) = vt.id
    WHERE ${conditions.join(" AND ")}
    GROUP BY
      d.id,
      d.username,
      d.phc_driver_number,
      d.name,
      v.vehicle_number,
      d.phc_vehicle_number,
      vt.name
    ORDER BY d.id ASC
  `;

  const { rows } = await pool.query(sql, params);
  return rows;
};

// ---------------------------------------------------------
// GET VEHICLE PCO REPORT
// ---------------------------------------------------------
const getVehiclePcoReport = async ({
  from_date,
  to_date,
  subsidiary_id,
  booking_status_ids,
  company_id,
}) => {
  const conditions = [
    "b.trash = false",
    "b.booking_status_id = ANY($1::int[])",
    "v.id IS NOT NULL",
  ];
  const params = [booking_status_ids];
  let idx = 2;

  if (from_date) {
    conditions.push(`b.pickup_date::date >= $${idx++}::date`);
    params.push(from_date);
  }

  if (to_date) {
    conditions.push(`b.pickup_date::date <= $${idx++}::date`);
    params.push(to_date);
  }

  if (subsidiary_id) {
    conditions.push(`b.subsidiary_id = $${idx++}`);
    params.push(Number(subsidiary_id));
  }

  if (company_id) {
    conditions.push(`b.company_id = $${idx++}`);
    params.push(Number(company_id));
  }

  const sql = `
    SELECT
      v.id AS vehicle_id,
      COALESCE(v.vehicle_number, '') AS vehicle_number,
      COALESCE(v.make, '') AS vehicle_make,
      COALESCE(vt.name, '') AS vehicle_type,
      COALESCE(v.phc_vehicle_number, d.phc_vehicle_number, '') AS phc_vehicle_number,
      COUNT(b.id)::text AS count
    FROM bookings b
    LEFT JOIN drivers d
      ON b.driver_id = d.id
    INNER JOIN vehicles v
      ON COALESCE(b.vehicle_id, d.vehicle_id) = v.id
    LEFT JOIN vehicle_types vt
      ON COALESCE(v.vehicle_type_id, b.vehicle_type_id) = vt.id
    WHERE ${conditions.join(" AND ")}
    GROUP BY
      v.id,
      v.vehicle_number,
      v.make,
      vt.name,
      v.phc_vehicle_number,
      d.phc_vehicle_number
    ORDER BY v.id ASC
  `;

  const { rows } = await pool.query(sql, params);
  return rows;
};

// Checkout start hote hi customer ID attach karne ke liye (optional pre-link)
// ---------------------------------------------------------
// ATTACH STRIPE CUSTOMER
// ---------------------------------------------------------
const attachStripeCustomer = async (bookingId, companyId, stripeCustomerId) => {
  const query = `
    UPDATE bookings
    SET
      stripe_customer_id = COALESCE($1, stripe_customer_id),
      updated_at = NOW()
    WHERE id = $2
      AND company_id = $3
    RETURNING id, reference_number, driver_id, stripe_customer_id, payment_type_id
  `;
  const { rows } = await pool.query(query, [
    stripeCustomerId,
    bookingId,
    companyId,
  ]);
  return rows[0] || null;
};

// Webhook par payment confirm hone ke baad invoice_status + Stripe IDs update karne ke liye
// ---------------------------------------------------------
// MARK STRIPE BOOKING AS PAID
// ---------------------------------------------------------
const markBookingAsPaid = async ({
  bookingId,
  companyId,
  stripeCustomerId,
  stripePaymentId,
  paidPaymentTypeId = 4, // "credit card paid"
}) => {
  // Case 1: Agar bookingId maujood hai
  if (bookingId) {
    const queryById = `
      UPDATE bookings
      SET
        stripe_customer_id = COALESCE($1, stripe_customer_id),
        stripe_payment_id  = $2,
        payment_type_id    = $3,
        updated_at         = NOW()
      WHERE id = $4
        AND company_id = $5
        AND COALESCE(stripe_payment_id, '') <> $2
      RETURNING
        id,
        reference_number,
        company_id,
        subsidiary_id,
        driver_id,
        customer_id,
        name AS passenger_name,
        pickup,
        dropoff,
        pickup_date,
        pickup_time,
        fares,
        total_charges,
        booking_status_id,
        payment_type_id,
        invoice_status,
        stripe_customer_id,
        stripe_payment_id
    `;

    const { rows } = await pool.query(queryById, [
      stripeCustomerId || null,
      stripePaymentId,
      paidPaymentTypeId,
      bookingId,
      companyId,
    ]);

    return rows[0] || null;
  }

  // Case 2: Agar bookingId nahi thi -> stripe_customer_id se latest booking update karein
  if (stripeCustomerId) {
    const queryByCustomer = `
      WITH target_booking AS (
        SELECT id
        FROM bookings
        WHERE company_id = $3
          AND stripe_customer_id = $1
        ORDER BY id DESC
        LIMIT 1
      )
      UPDATE bookings b
      SET
        stripe_payment_id = $2,
        payment_type_id   = $4,
        updated_at        = NOW()
      FROM target_booking tb
      WHERE b.id = tb.id
        AND COALESCE(b.stripe_payment_id, '') <> $2
      RETURNING
        b.id,
        b.reference_number,
        b.company_id,
        b.subsidiary_id,
        b.driver_id,
        b.customer_id,
        b.name AS passenger_name,
        b.pickup,
        b.dropoff,
        b.pickup_date,
        b.pickup_time,
        b.fares,
        b.total_charges,
        b.booking_status_id,
        b.payment_type_id,
        b.invoice_status,
        b.stripe_customer_id,
        b.stripe_payment_id
    `;

    const { rows } = await pool.query(queryByCustomer, [
      stripeCustomerId,
      stripePaymentId,
      companyId,
      paidPaymentTypeId,
    ]);

    return rows[0] || null;
  }

  return null;
};

// ---------------------------------------------------------
// BOOKING CONFIRMATION (QUOTED, CUSTOMER APP, WEB)
// ---------------------------------------------------------
const confirmBookingById = async (id) => {
  const query = `
    UPDATE bookings
    SET booking_status_id = 1,
        updated_at = NOW(),
        quoted = false,
        quotation = false
    WHERE id = $1
    RETURNING *
  `;
  const result = await pool.query(query, [id]);
  return result.rows[0];
};

module.exports = {
  pool,
  insertBookingRow,
  updateBooking,
  getTodayBookings,
  getPreBookings,
  getAllBookings,
  getAppBookings,
  getCompletedBookings,
  getIvrBookings,
  getRecentBookings,
  getQuotedBookings,
  getWebBookings,
  getBookingsByTab,
  getBookingByIdEnriched,
  findBookingById,
  findBookingsById,
  trashBooking,
  findExistingBookings,
  trashMultipleBookings,
  updateBookingStatus,
  updateBookingFares,
  getBookingByDriverId,
  updateBookingonRoute,
  getBookingByDriverCommission,
  getTotalBookingsByCustomer,
  getCancelledBookingsByCustomer,
  getTotalAmountByCustomer,
  getBookingStatusById,
  getBookingByDriverIdAndStatus,
  hasActiveBookingToday,
  getDriverCurrentJob,
  updateBookingFareCharges,
  getDriverTotalEarning,
  getBookingByDriverRent,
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
  findBookingPairById,
  cancelBookingById,
  getBookingDriverCustomerById,
  getCustomerBookingsAndStats,
  getCustomerBookingStats,
  getAllMultiBookings,
  getCompanyIdByBookingId,
  fetchBookingsByMultiBookingId,
  getBookingsForCustomerPreInvoice,
  getDriverPcoReport,
  getVehiclePcoReport,
  attachStripeCustomer,
  markBookingAsPaid,
  confirmBookingById,
};
