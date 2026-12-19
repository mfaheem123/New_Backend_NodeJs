const db = require("../db");

// ---------------------------------------------------------
// CREATE BATCH FOR CALL EVENTS
// ---------------------------------------------------------
const createBatch = async (token) => {
  const result = await db.query(
    `INSERT INTO call_event_batches (token)
     VALUES ($1)
     RETURNING id`,
    [token],
  );
  return result.rows[0].id;
};

// ✅ INSERT SINGLE EVENT (IMPORTANT) WITHOUT COMPANY ID
// const insertSingleEvent = async (batchId, e) => {
//   const result = await db.query(
//     `
//     INSERT INTO call_events
//     (batch_id, call_id, dialled_number, extension, caller_id, status, event_time)
//     VALUES ($1,$2,$3,$4,$5,$6,$7)
//     RETURNING *
//     `,
//     [
//       batchId,
//       e.callId || "",
//       e.dialledNumber || "",
//       e.extension,
//       e.callerId || "",
//       e.status,
//       e.time,
//     ],
//   );

//   return result.rows[0];
// };

// ---------------------------------------------------------
// ✅ INSERT SINGLE EVENT (IMPORTANT) WITH COMPANY ID
// ---------------------------------------------------------
const insertSingleEvent = async (batchId, companyId, e) => {
  const eventTime = Number(e.time) || Math.floor(Date.now() / 1000);

  const result = await db.query(
    `
    INSERT INTO call_events
      (batch_id, company_id, call_id, dialled_number, extension, caller_id, status, event_time)
    VALUES
      ($1, $2, $3, $4, $5, $6, $7, $8)
    RETURNING *
    `,
    [
      batchId,
      companyId,
      e.callId || "",
      e.dialledNumber || "",
      e.extension,
      e.callerId || "",
      e.status,
      eventTime,
    ],
  );

  return result.rows[0];
};

// ---------------------------------------------------------
// UPSERT & TRANSITION CALL LOGS FROM NORMALIZED CALL EVENTS
// ---------------------------------------------------------
const upsertCallLogFromEvent = async (companyId, e) => {
  const rawCallId = e.callId ? String(e.callId).trim() : "";
  const eventEpochSec = Number(e.time) || Math.floor(Date.now() / 1000);
  // Handle seconds vs milliseconds automatically
  const epochMs = eventEpochSec > 1e12 ? eventEpochSec : eventEpochSec * 1000;
  const eventTs = new Date(epochMs).toISOString();
  const effectiveCallId =
    rawCallId || `ext-${e.extension}-${e.callerId || "anon"}-${eventEpochSec}`;

  // Optional customer lookup if a customers table exists in your DB
  let customerName = e.customer || e.customerName || "";
  if (!customerName && e.callerId) {
    try {
      const custRes = await db.query(
        `SELECT name FROM customers WHERE mobile = $1 LIMIT 1`,
        [e.callerId],
      );
      customerName = custRes.rows[0]?.name || "";
    } catch (_) {
      // Ignore if customers table is not present yet
    }
  }

  if (e.status === "Ringing") {
    await db.query(
      `
      INSERT INTO call_logs (
        company_id, call_id, dialed_number, extension_number, caller_id,
        status, event_time, call_datetime, ringing_datetime, customer_name
      )
      VALUES ($1, $2, $3, $4, $5, 'ringing', $6, $7, $7, $8)
      ON CONFLICT (call_id) DO UPDATE SET
        company_id = COALESCE(EXCLUDED.company_id, call_logs.company_id),
        dialed_number = COALESCE(NULLIF(EXCLUDED.dialed_number, ''), call_logs.dialed_number),
        extension_number = COALESCE(NULLIF(EXCLUDED.extension_number, ''), call_logs.extension_number),
        caller_id = COALESCE(NULLIF(EXCLUDED.caller_id, ''), call_logs.caller_id),
        ringing_datetime = COALESCE(call_logs.ringing_datetime, EXCLUDED.ringing_datetime),
        customer_name = COALESCE(NULLIF(EXCLUDED.customer_name, ''), call_logs.customer_name),
        status = CASE
          WHEN call_logs.answer_datetime IS NOT NULL THEN call_logs.status
          ELSE 'ringing'
        END,
        updated_at = now()
      `,
      [
        companyId,
        effectiveCallId,
        e.dialledNumber || null,
        e.extension,
        e.callerId || "",
        eventEpochSec,
        eventTs,
        customerName,
      ],
    );
  } else if (e.status === "In use") {
    await db.query(
      `
      INSERT INTO call_logs (
        company_id, call_id, dialed_number, extension_number, caller_id,
        status, event_time, call_datetime, ringing_datetime, answer_datetime, customer_name
      )
      VALUES ($1, $2, $3, $4, $5, 'ringing', $6, $7, $7, $7, $8)
      ON CONFLICT (call_id) DO UPDATE SET
        company_id = COALESCE(EXCLUDED.company_id, call_logs.company_id),
        dialed_number = COALESCE(NULLIF(EXCLUDED.dialed_number, ''), call_logs.dialed_number),
        extension_number = COALESCE(NULLIF(EXCLUDED.extension_number, ''), call_logs.extension_number),
        caller_id = COALESCE(NULLIF(EXCLUDED.caller_id, ''), call_logs.caller_id),
        ringing_datetime = COALESCE(call_logs.ringing_datetime, EXCLUDED.ringing_datetime),
        answer_datetime = COALESCE(call_logs.answer_datetime, EXCLUDED.answer_datetime),
        customer_name = COALESCE(NULLIF(EXCLUDED.customer_name, ''), call_logs.customer_name),
        updated_at = now()
      `,
      [
        companyId,
        effectiveCallId,
        e.dialledNumber || null,
        e.extension,
        e.callerId || "",
        eventEpochSec,
        eventTs,
        customerName,
      ],
    );
  } else if (e.status === "Idle") {
    await db.query(
      `
      INSERT INTO call_logs (
        company_id, call_id, dialed_number, extension_number, caller_id,
        status, event_time, call_datetime, hangup_datetime, customer_name
      )
      VALUES ($1, $2, $3, $4, $5, 'missed', $6, $7, $7, $8)
      ON CONFLICT (call_id) DO UPDATE SET
        company_id = COALESCE(EXCLUDED.company_id, call_logs.company_id),
        dialed_number = COALESCE(NULLIF(EXCLUDED.dialed_number, ''), call_logs.dialed_number),
        extension_number = COALESCE(NULLIF(EXCLUDED.extension_number, ''), call_logs.extension_number),
        caller_id = COALESCE(NULLIF(EXCLUDED.caller_id, ''), call_logs.caller_id),
        hangup_datetime = EXCLUDED.hangup_datetime,
        customer_name = COALESCE(NULLIF(EXCLUDED.customer_name, ''), call_logs.customer_name),
        status = CASE
          WHEN call_logs.answer_datetime IS NOT NULL THEN 'hangup'
          ELSE 'missed'
        END,
        updated_at = now()
      `,
      [
        companyId,
        effectiveCallId,
        e.dialledNumber || null,
        e.extension,
        e.callerId || "",
        eventEpochSec,
        eventTs,
        customerName,
      ],
    );
  }
};

// ---------------------------------------------------------
// MARK CLI TRIGGERED
// ---------------------------------------------------------
const markCliTriggered = async (id) => {
  await db.query(`UPDATE call_events SET cli_triggered = true WHERE id = $1`, [
    id,
  ]);
};

// ---------------------------------------------------------
// RECEIVE CALL EVENTS BY TOKEN FROM VIP VOIP
// ---------------------------------------------------------
const getEventsByToken = async (token) => {
  const result = await db.query(
    `
    SELECT b.token, e.*
    FROM call_event_batches b
    JOIN call_events e ON e.batch_id = b.id
    WHERE b.token = $1
    ORDER BY e.id DESC
    `,
    [token],
  );
  return result.rows;
};

// ---------------------------------------------------------
// DELETE CALL EVENTS BY TOKEN
// ---------------------------------------------------------
const deleteEventsByToken = async (token) => {
  const result = await db.query(
    `DELETE FROM call_event_batches WHERE token = $1`,
    [token],
  );
  return result.rowCount;
};

//OLD CODE GET COMPANY ID BY CALL EVENT
// const getCompanyIdByCallEvent = async (number) => {
//   const result = await db.query(
//     `
//     SELECT id
//     FROM company_clients
//     WHERE mobile = $1
//     AND status='active'
//     LIMIT 1
//     `,
//     [number],
//   );

//   return result.rows[0]?.id || null;
// };

// ---------------------------------------------------------
// GET COMANY ID BY CALL EVENT (NORMALIZED)
// ---------------------------------------------------------
const getCompanyIdByCallEvent = async (number) => {
  if (!number) return null;

  const cleaned = String(number).trim().replace(/^\+/, "");
  const variants = new Set([cleaned]);

  if (cleaned.startsWith("44") && cleaned.length > 4) {
    variants.add("0" + cleaned.slice(2));
  } else if (cleaned.startsWith("0") && cleaned.length > 2) {
    variants.add("44" + cleaned.slice(1));
  }

  const result = await db.query(
    `
    SELECT id
    FROM company_clients
    WHERE status = 'active'
      AND regexp_replace(COALESCE(mobile, ''), '[^0-9]', '', 'g') = ANY($1::text[])
    LIMIT 1
    `,
    [Array.from(variants)],
  );

  return result.rows[0]?.id || null;
};

// ---------------------------------------------------------
// GET CALL LOGS BY STATUS (WITH OPTIONAL FILTERS)
// ---------------------------------------------------------
const getCallLogsByStatus = async ({
  companyId,
  status,
  mobile,
  from,
  to,
  offset = 0,
  limit = 100,
}) => {
  const conditions = [];
  const params = [];
  let idx = 1;

  if (companyId) {
    conditions.push(`company_id = $${idx++}`);
    params.push(Number(companyId));
  }

  // UI / API status filter:
  // 'missed' -> status = 'missed'
  // 'hangup' | 'received' | 'recieved' -> status = 'hangup'
  // 'ringing' | 'incoming' -> status = 'ringing'
  // empty / 'all' -> no status filter
  if (status && String(status).toLowerCase() !== "all") {
    const normalizedFilter = String(status).toLowerCase();
    if (normalizedFilter === "missed") {
      conditions.push(`status = 'missed'`);
    } else if (
      normalizedFilter === "hangup" ||
      normalizedFilter === "received" ||
      normalizedFilter === "recieved"
    ) {
      conditions.push(`status = 'hangup'`);
    } else if (
      normalizedFilter === "ringing" ||
      normalizedFilter === "incoming"
    ) {
      conditions.push(`status = 'ringing'`);
    }
  }

  if (mobile && String(mobile).trim() !== "") {
    conditions.push(`caller_id ILIKE $${idx++}`);
    params.push(`%${String(mobile).trim()}%`);
  }

  if (from) {
    conditions.push(`call_datetime >= $${idx++}::timestamptz`);
    params.push(from);
  }

  if (to) {
    conditions.push(`call_datetime <= $${idx++}::timestamptz`);
    params.push(to);
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const countQuery = `
    SELECT COUNT(*)::int AS total
    FROM call_logs
    ${whereClause}
  `;
  const countResult = await db.query(countQuery, params);
  const totalCount = countResult.rows[0]?.total || 0;

  const safeLimit = Math.min(Math.max(Number(limit) || 100, 1), 500);
  const safeOffset = Math.max(Number(offset) || 0, 0);

  const dataQuery = `
    SELECT
      id,
      company_id,
      dialed_number,
      extension_number,
      caller_id,
      status,
      event_time AS time,
      call_datetime AS datetime,
      ringing_datetime,
      answer_datetime,
      hangup_datetime,
      COALESCE(customer_name, '') AS customer
    FROM call_logs
    ${whereClause}
    ORDER BY call_datetime DESC, id DESC
    LIMIT $${idx++} OFFSET $${idx++}
  `;

  const rowsResult = await db.query(dataQuery, [
    ...params,
    safeLimit,
    safeOffset,
  ]);

  return {
    count: totalCount,
    call_logs: rowsResult.rows,
  };
};

// ---------------------------------------------------------
// GET LIVE CALLS BY EXTENSION (TODAY'S CALLS ONLY, EUROPE/LONDON TIMEZONE)
// ---------------------------------------------------------
const getLiveCallsByExtension = async ({ extension, companyId }) => {
  if (!extension) {
    return [];
  }

  const params = [String(extension).trim()];
  let companyFilterSql = "";

  if (companyId) {
    params.push(Number(companyId));
    companyFilterSql = ` AND e.company_id = $${params.length}`;
  }

  // Note: Handles both Unix seconds (< 1e12) and milliseconds (>= 1e12)
  // Converts event timestamp to Europe/London ('today') so UK call times match UI
  const query = `
    WITH normalized_events AS (
      SELECT
        e.id,
        e.company_id,
        e.call_id,
        e.dialled_number,
        e.extension,
        e.caller_id,
        e.status,
        e.event_time,
        CASE
          WHEN e.event_time > 1000000000000 THEN to_timestamp(e.event_time / 1000.0)
          ELSE to_timestamp(e.event_time)
        END AS event_ts_utc
      FROM public.call_events e
      WHERE e.extension = $1
        AND e.status = 'In use'
        ${companyFilterSql}
    )
    SELECT
      ne.id,
      ne.company_id,
      ne.call_id,
      ne.dialled_number,
      ne.extension,
      ne.caller_id,
      ne.status,
      ne.event_time AS time,
      ne.event_ts_utc AS datetime,
      to_char(ne.event_ts_utc AT TIME ZONE 'Europe/London', 'HH24:MI') AS formatted_time,
      COALESCE(c.name, '') AS customer
    FROM normalized_events ne
    LEFT JOIN LATERAL (
      SELECT name
      FROM public.customers cust
      WHERE cust.mobile = ne.caller_id
      LIMIT 1
    ) c ON true
    WHERE (ne.event_ts_utc AT TIME ZONE 'Europe/London')::date =
          (now() AT TIME ZONE 'Europe/London')::date
    ORDER BY ne.event_time DESC, ne.id DESC
  `;

  try {
    const result = await db.query(query, params);
    return result.rows;
  } catch (err) {
    // Fallback if public.customers table does not exist yet
    if (err.code === "42P01") {
      const fallbackQuery = `
        WITH normalized_events AS (
          SELECT
            e.id,
            e.company_id,
            e.call_id,
            e.dialled_number,
            e.extension,
            e.caller_id,
            e.status,
            e.event_time,
            CASE
              WHEN e.event_time > 1000000000000 THEN to_timestamp(e.event_time / 1000.0)
              ELSE to_timestamp(e.event_time)
            END AS event_ts_utc
          FROM public.call_events e
          WHERE e.extension = $1
            AND e.status = 'In use'
            ${companyFilterSql}
        )
        SELECT
          ne.id,
          ne.company_id,
          ne.call_id,
          ne.dialled_number,
          ne.extension,
          ne.caller_id,
          ne.status,
          ne.event_time AS time,
          ne.event_ts_utc AS datetime,
          to_char(ne.event_ts_utc AT TIME ZONE 'Europe/London', 'HH24:MI') AS formatted_time,
          ''::text AS customer
        FROM normalized_events ne
        WHERE (ne.event_ts_utc AT TIME ZONE 'Europe/London')::date =
              (now() AT TIME ZONE 'Europe/London')::date
        ORDER BY ne.event_time DESC, ne.id DESC
      `;
      const fallbackRes = await db.query(fallbackQuery, params);
      return fallbackRes.rows;
    }
    throw err;
  }
};

module.exports = {
  createBatch,
  insertSingleEvent,
  upsertCallLogFromEvent,
  markCliTriggered,
  getEventsByToken,
  deleteEventsByToken,
  getCompanyIdByCallEvent,
  getCallLogsByStatus,
  getLiveCallsByExtension,
};
