const db = require("../db");

class DriverCommission {
  // ---------------------------------------------------------
  // CREATE DRIVER COMMISSION
  // -----------------------matrixModel----------------------------------
  static async create(data) {
    try {
      await db.query("BEGIN");

      // Normalize numbers
      data.driver_id = Number(data.driver_id);
      data.jobs_total = Number(data.jobs_total);
      data.commission_total = Number(data.commission_total);
      data.cash_jobs_total = Number(data.cash_jobs_total);
      data.account_jobs_total = Number(data.account_jobs_total);
      data.owed = Number(data.owed);
      data.old_balance = Number(data.old_balance);
      data.current_balance = Number(data.current_balance);

      // Parse lineitems if string
      if (typeof data.driver_commission_lineitems === "string") {
        data.driver_commission_lineitems = JSON.parse(
          data.driver_commission_lineitems,
        );
      }

      const transaction_number = "at" + Math.floor(Date.now() / 1000);

      const insertQuery = `
        INSERT INTO driver_commissions (
          transaction_number,
          transaction_date,
          driver_id,
          jobs_total,
          commission_total,
          cash_jobs_total,
          account_jobs_total,
          owed,
          old_balance,
          current_balance,
          from_date,
          to_date,
          payment_type,
          last_modified,
          company_id
        )
        VALUES (
          $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15
        )
        RETURNING 
  id,
  transaction_number,
  transaction_date,
  driver_id,
  jobs_total,
  commission_total,
  cash_jobs_total,
  account_jobs_total,
  owed,
  old_balance,
  current_balance,
  from_date,
  to_date,
  payment_type,
  last_modified;
      `;

      const values = [
        transaction_number,
        data.transaction_date,
        data.driver_id,
        data.jobs_total,
        data.commission_total,
        data.cash_jobs_total,
        data.account_jobs_total,
        data.owed,
        data.old_balance,
        data.current_balance,
        data.from_date,
        data.to_date,
        null,
        data.last_modified,
        data.company_id,
      ];

      const result = await db.query(insertQuery, values);
      const commission = result.rows[0];

      /* Insert Line Items */
      const lineItems = [];
      const bookingIds = [];

      for (const item of data.driver_commission_lineitems) {
        const li = await db.query(
          `INSERT INTO driver_commission_lineitems
           (driver_commission_id, booking_id)
           VALUES ($1,$2)
           RETURNING *`,
          [commission.id, item.booking_id],
        );

        lineItems.push(li.rows[0]);
        bookingIds.push(item.booking_id);

        // ✅ UPDATE BOOKING COMMISSION STATUS
      }
      // if (bookingIds.length) {
      //     await db.query(
      //       `UPDATE bookings
      //        SET commission = false,
      //            commission_status = 'close'
      //        WHERE id = ANY($1::int[])`,
      //       [bookingIds]
      //     );
      //   }

      /* Update Driver Balance */
      await db.query(
        `UPDATE drivers
          SET balance = $1
          WHERE id = $2`,
        [data.current_balance, data.driver_id],
      );

      await db.query("COMMIT");

      return { commission, lineItems };
    } catch (err) {
      await db.query("ROLLBACK");
      throw err;
    }
  }

  // ---------------------------------------------------------
  // GET DISTINCT DRIVER COMMISSIONS
  // ---------------------------------------------------------
  // static async getDistinct(offset, limit, company_id) {
  //   const query = `
  //   SELECT
  //     dc.driver_id,
  //     COUNT(dc.id) AS count,
  //     MAX(dc.last_modified) AS last_modified,
  //     json_build_object(
  //       'name', d.name,
  //       'username', d.username,
  //       'driver_type', d.driver_type,
  //       'driver_commission', d.driver_commission,
  //       'pda_rent', d.pda_rent,
  //       'balance', d.balance,
  //       'active', d.active,
  //       'subsidiary_id', d.subsidiary_id
  //     ) AS driver
  //   FROM driver_commissions dc
  //   JOIN drivers d ON dc.driver_id = d.id
  //   WHERE dc.company_id = $3
  //   GROUP BY dc.driver_id, d.id
  //   ORDER BY MAX(dc.last_modified) DESC
  //   LIMIT $1 OFFSET $2
  // `;

  //   const result = await db.query(query, [limit, offset, company_id]);

  //   return {
  //     count: result.rows.map((r) => ({
  //       driver_id: r.driver_id,
  //       id: r.driver_id,
  //       count: r.count,
  //       last_modified: r.last_modified,
  //     })),
  //     driver_commissions: result.rows.map((r) => ({
  //       driver_id: r.driver_id,
  //       driver: r.driver,
  //     })),
  //   };
  // }

  // ---------------------------------------------------------
  // GET DISTINCT DRIVER COMMISSIONS (WITH SEARCH FILTERS)
  // ---------------------------------------------------------
  static async getDistinct(offset, limit, company_id, filters = {}) {
    const { username, name, driver_type, commission, last_modified } = filters;

    const values = [limit, offset];
    let idx = 3; // $1 = limit, $2 = offset

    const whereConditions = [];
    const havingConditions = [];

    if (company_id) {
      whereConditions.push(`dc.company_id = $${idx++}`);
      values.push(company_id);
    }

    // 1. USERNAME
    if (username) {
      whereConditions.push(`d.username ILIKE $${idx++}`);
      values.push(`%${username}%`);
    }

    // 2. NAME
    if (name) {
      whereConditions.push(`d.name ILIKE $${idx++}`);
      values.push(`%${name}%`);
    }

    // 3. TYPE (driver_type)
    if (driver_type) {
      whereConditions.push(`d.driver_type ILIKE $${idx++}`);
      values.push(`%${driver_type}%`);
    }

    // 4. COMMISSION (driver_commission)
    if (commission !== undefined && commission !== "") {
      whereConditions.push(`d.driver_commission::text ILIKE $${idx++}`);
      values.push(`%${commission}%`);
    }

    // 5. LAST MODIFIED (MAX aggregate par HAVING clause)
    if (last_modified) {
      havingConditions.push(`MAX(dc.last_modified)::text ILIKE $${idx++}`);
      values.push(`%${last_modified}%`);
    }

    const whereClause =
      whereConditions.length > 0
        ? `WHERE ${whereConditions.join(" AND ")}`
        : "";

    const havingClause =
      havingConditions.length > 0
        ? `HAVING ${havingConditions.join(" AND ")}`
        : "";

    const query = `
    SELECT 
      dc.driver_id,
      COUNT(dc.id) AS count,
      MAX(dc.last_modified) AS last_modified,
      json_build_object(
        'name', d.name,
        'username', d.username,
        'driver_type', d.driver_type,
        'driver_commission', d.driver_commission,
        'pda_rent', d.pda_rent,
        'balance', d.balance,
        'active', d.active,
        'subsidiary_id', d.subsidiary_id
      ) AS driver
    FROM driver_commissions dc
    JOIN drivers d ON dc.driver_id = d.id
    ${whereClause}
    GROUP BY dc.driver_id, d.id
    ${havingClause}
    ORDER BY MAX(dc.last_modified) DESC
    LIMIT $1 OFFSET $2
  `;

    const result = await db.query(query, values);

    return {
      count: result.rows.map((r) => ({
        driver_id: r.driver_id,
        id: r.driver_id,
        count: r.count,
        last_modified: r.last_modified,
      })),
      driver_commissions: result.rows.map((r) => ({
        driver_id: r.driver_id,
        driver: r.driver,
      })),
    };
  }

  // ---------------------------------------------------------
  // GET DRIVER COMMISSION BY DRIVER ID
  // ---------------------------------------------------------
  static async getByDriverId(driver_id, company_id) {
    const query = `
      SELECT dc.id,
  dc.transaction_number,
  dc.transaction_date,
  dc.driver_id,
  dc.jobs_total,
  dc.commission_total,
  dc.cash_jobs_total,
  dc.account_jobs_total,
  dc.owed,
  dc.old_balance,
  dc.current_balance,
  dc.from_date,
  dc.to_date,
  dc.payment_type,
  dc.last_modified,
      json_build_object(
        'username', d.username,
        'email', d.email,
        'subsidiary_id', d.subsidiary_id
      ) AS driver
      FROM driver_commissions dc
      JOIN drivers d ON dc.driver_id = d.id
      WHERE dc.driver_id = $1 AND dc.company_id = $2
      ORDER BY dc.id DESC
    `;

    const result = await db.query(query, [driver_id, company_id]);

    return result.rows;
  }

  // ---------------------------------------------------------
  // GET DRIVER COMMISSION BY ID
  // ---------------------------------------------------------
  // static async getById(id) {
  //   const query = `
  //   SELECT
  //     dc.id,
  //     dc.transaction_number,
  //     dc.transaction_date,
  //     dc.driver_id,
  //     dc.jobs_total ,
  //     dc.commission_total ,
  //     dc.cash_jobs_total ,
  //     dc.account_jobs_total ,
  //     dc.owed ,
  //     dc.old_balance ,
  //     dc.current_balance ,
  //     dc.from_date,
  //     dc.to_date,
  //     dc.payment_type,
  //     dc.last_modified,

  //     -- Limited Driver Object
  //     json_build_object(
  //       'id', d.id,
  //       'name', d.name,
  //       'username', d.username,
  //       'email', d.email,
  //       'driver_commission', d.driver_commission,
  //       'pda_rent', d.pda_rent,
  //       'balance', d.balance,
  //       'subsidiary_id', d.subsidiary_id
  //     ) AS driver

  //   FROM driver_commissions dc
  //   JOIN drivers d ON dc.driver_id = d.id
  //   WHERE dc.id = $1
  // `;

  //   const commissionRes = await db.query(query, [id]);

  //   if (!commissionRes.rows.length) return null;

  //   const lineItemsQuery = `
  //   SELECT
  //     dcl.id,
  //     dcl.driver_commission_id,
  //     dcl.booking_id,

  //     json_build_object(
  //       'id', b.id,
  //       'reference_number', b.reference_number,
  //       'pickup_date', b.pickup_date,
  //       'pickup_time', b.pickup_time,
  //       'pickup', b.pickup,
  //       'dropoff', b.dropoff,
  //       'viapoints', b.viapoints,
  //       'name', b.name,
  //       'fares', b.fares::text,
  //       'parking_charges', b.parking_charges::text,
  //       'waiting_charges', b.waiting_charges::text,
  //       'extra_drop_charges', b.extra_drop_charges::text,
  //       'congestion_charges', b.congestion_charges::text,
  //       'total_charges', b.total_charges::text,
  //       'commission', b.commission,

  //       'journey_type',
  //         json_build_object('journey_type', jt.journey_type),

  //       'payment_type',
  //         json_build_object('name', pt.name),

  //       'vehicle_type',
  //         json_build_object('name', vt.name),

  //       'account',
  //         CASE
  //           WHEN a.id IS NOT NULL
  //           THEN json_build_object('name', a.name)
  //           ELSE NULL
  //         END
  //     ) AS booking

  //   FROM driver_commission_lineitems dcl
  //   JOIN bookings b ON dcl.booking_id = b.id
  //   LEFT JOIN journey_types jt ON b.journey_type_id = jt.id
  //   LEFT JOIN payment_types pt ON b.payment_type_id = pt.id
  //   LEFT JOIN vehicle_types vt ON b.vehicle_type_id = vt.id
  //   LEFT JOIN accounts a ON b.account_id = a.id
  //   WHERE dcl.driver_commission_id = $1
  // `;

  //   const lineItemsRes = await db.query(lineItemsQuery, [id]);

  //   commissionRes.rows[0].driver_commission_lineitems = lineItemsRes.rows;

  //   return commissionRes.rows[0];
  // }

  // ---------------------------------------------------------
  // GET DRIVER COMMISSION BY ID (WITH LINE ITEM SEARCH FILTERS)
  // ---------------------------------------------------------
  static async getById(id, filters = {}) {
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
      commission,
      total_charges,
    } = filters;

    const query = `
    SELECT 
      dc.id,
      dc.transaction_number,
      dc.transaction_date,
      dc.driver_id,
      dc.jobs_total,
      dc.commission_total,
      dc.cash_jobs_total,
      dc.account_jobs_total,
      dc.owed,
      dc.old_balance,
      dc.current_balance,
      dc.from_date,
      dc.to_date,
      dc.payment_type,
      dc.last_modified,

      -- Limited Driver Object
      json_build_object(
        'id', d.id,
        'name', d.name,
        'username', d.username,
        'email', d.email,
        'driver_commission', d.driver_commission,
        'pda_rent', d.pda_rent,
        'balance', d.balance,
        'subsidiary_id', d.subsidiary_id
      ) AS driver

    FROM driver_commissions dc
    JOIN drivers d ON dc.driver_id = d.id
    WHERE dc.id = $1
  `;

    const commissionRes = await db.query(query, [id]);

    if (!commissionRes.rows.length) return null;

    const values = [id];
    let idx = 2;
    const bookingConditions = [];

    // 1. REF#
    if (ref_number) {
      bookingConditions.push(`b.reference_number ILIKE $${idx++}`);
      values.push(`%${ref_number}%`);
    }

    // 2. DATETIME
    if (datetime) {
      bookingConditions.push(
        `(b.pickup_date::text || ' ' || b.pickup_time) ILIKE $${idx++}`,
      );
      values.push(`%${datetime}%`);
    }

    // 3. PICKUP
    if (pickup) {
      bookingConditions.push(`b.pickup ILIKE $${idx++}`);
      values.push(`%${pickup}%`);
    }

    // 4. DROPOFF
    if (dropoff) {
      bookingConditions.push(`b.dropoff ILIKE $${idx++}`);
      values.push(`%${dropoff}%`);
    }

    // 5. VEH
    if (vehicle) {
      bookingConditions.push(`vt.name ILIKE $${idx++}`);
      values.push(`%${vehicle}%`);
    }

    // 6. ACC
    if (account) {
      bookingConditions.push(`a.name ILIKE $${idx++}`);
      values.push(`%${account}%`);
    }

    // 7. J/T
    if (journey_type) {
      bookingConditions.push(`jt.journey_type ILIKE $${idx++}`);
      values.push(`%${journey_type}%`);
    }

    // 8. P/T
    if (payment_type) {
      bookingConditions.push(`pt.name ILIKE $${idx++}`);
      values.push(`%${payment_type}%`);
    }

    // 9. FARE
    if (fare) {
      bookingConditions.push(`b.fares::text ILIKE $${idx++}`);
      values.push(`%${fare}%`);
    }

    // 10. PC
    if (parking_charges) {
      bookingConditions.push(`b.parking_charges::text ILIKE $${idx++}`);
      values.push(`%${parking_charges}%`);
    }

    // 11. WC
    if (waiting_charges) {
      bookingConditions.push(`b.waiting_charges::text ILIKE $${idx++}`);
      values.push(`%${waiting_charges}%`);
    }

    // 12. EDC
    if (extra_drop_charges) {
      bookingConditions.push(`b.extra_drop_charges::text ILIKE $${idx++}`);
      values.push(`%${extra_drop_charges}%`);
    }

    // 13. CC
    if (congestion_charges) {
      bookingConditions.push(`b.congestion_charges::text ILIKE $${idx++}`);
      values.push(`%${congestion_charges}%`);
    }

    // 14. COMM
    if (commission !== undefined && commission !== "") {
      bookingConditions.push(`b.commission::text ILIKE $${idx++}`);
      values.push(`%${commission}%`);
    }

    // 15. TOTAL
    if (total_charges) {
      bookingConditions.push(`b.total_charges::text ILIKE $${idx++}`);
      values.push(`%${total_charges}%`);
    }

    const extraFilterClause =
      bookingConditions.length > 0
        ? `AND ${bookingConditions.join(" AND ")}`
        : "";

    const lineItemsQuery = `
    SELECT 
      dcl.id,
      dcl.driver_commission_id,
      dcl.booking_id,

      json_build_object(
        'id', b.id,
        'reference_number', b.reference_number,
        'pickup_date', b.pickup_date,
        'pickup_time', b.pickup_time,
        'pickup', b.pickup,
        'dropoff', b.dropoff,
        'viapoints', b.viapoints,
        'name', b.name,
        'fares', b.fares::text,
        'parking_charges', b.parking_charges::text,
        'waiting_charges', b.waiting_charges::text,
        'extra_drop_charges', b.extra_drop_charges::text,
        'congestion_charges', b.congestion_charges::text,
        'total_charges', b.total_charges::text,
        'commission', b.commission,

        'journey_type', 
          json_build_object('journey_type', jt.journey_type),

        'payment_type',
          json_build_object('name', pt.name),

        'vehicle_type',
          json_build_object('name', vt.name),

        'account',
          CASE 
            WHEN a.id IS NOT NULL 
            THEN json_build_object('name', a.name)
            ELSE NULL
          END
      ) AS booking

    FROM driver_commission_lineitems dcl
    JOIN bookings b ON dcl.booking_id = b.id
    LEFT JOIN journey_types jt ON b.journey_type_id = jt.id
    LEFT JOIN payment_types pt ON b.payment_type_id = pt.id
    LEFT JOIN vehicle_types vt ON b.vehicle_type_id = vt.id
    LEFT JOIN accounts a ON b.account_id = a.id
    WHERE dcl.driver_commission_id = $1
      ${extraFilterClause}
    ORDER BY dcl.id
  `;

    const lineItemsRes = await db.query(lineItemsQuery, values);

    commissionRes.rows[0].driver_commission_lineitems = lineItemsRes.rows;

    return commissionRes.rows[0];
  }

  // ---------------------------------------------------------
  // UPDATE DRIVER COMMISSION BY ID
  // ---------------------------------------------------------
  static async update(id, data) {
    try {
      await db.query("BEGIN");

      const fields = [];
      const values = [];
      let index = 1;

      // Allowed fields only (security)
      const allowedFields = [
        "transaction_date",
        "driver_id",
        "jobs_total",
        "commission_total",
        "cash_jobs_total",
        "account_jobs_total",
        "owed",
        "old_balance",
        "current_balance",
        "from_date",
        "to_date",
        "payment_type",
        "last_modified",
      ];

      for (const key of allowedFields) {
        if (data[key] !== undefined) {
          fields.push(`${key} = $${index}`);
          values.push(data[key]);
          index++;
        }
      }

      if (fields.length > 0) {
        const updateQuery = `
        UPDATE driver_commissions
        SET ${fields.join(", ")}
        WHERE id = $${index}
        RETURNING *;
      `;

        values.push(id);

        await db.query(updateQuery, values);
      }

      /* Optional LineItems Update */
      if (data.driver_commission_lineitems) {
        if (typeof data.driver_commission_lineitems === "string") {
          data.driver_commission_lineitems = JSON.parse(
            data.driver_commission_lineitems,
          );
        }

        // delete old lineitems
        await db.query(
          `DELETE FROM driver_commission_lineitems WHERE driver_commission_id = $1`,
          [id],
        );

        // insert new
        for (const item of data.driver_commission_lineitems) {
          await db.query(
            `INSERT INTO driver_commission_lineitems
           (driver_commission_id, booking_id)
           VALUES ($1,$2)`,
            [id, item.booking_id],
          );
        }
      }

      /* Update Driver Balance Only If Sent */
      if (data.current_balance !== undefined && data.driver_id !== undefined) {
        await db.query(`UPDATE drivers SET balance = $1 WHERE id = $2`, [
          data.current_balance,
          data.driver_id,
        ]);
      }

      await db.query("COMMIT");

      return await this.getById(id);
    } catch (err) {
      await db.query("ROLLBACK");
      throw err;
    }
  }

  // ---------------------------------------------------------
  // DELETE DRIVER COMMISSION BY ID
  // ---------------------------------------------------------
  static async delete(id) {
    try {
      await db.query("BEGIN");

      // 1️⃣ Get commission first
      const commissionRes = await db.query(
        `SELECT driver_id, current_balance, old_balance
       FROM driver_commissions
       WHERE id = $1`,
        [id],
      );

      if (!commissionRes.rows.length) {
        throw new Error("Driver commission not found");
      }

      const commission = commissionRes.rows[0];

      // 2️⃣ Restore driver balance to old_balance
      await db.query(
        `UPDATE drivers
       SET balance = $1
       WHERE id = $2`,
        [commission.old_balance, commission.driver_id],
      );

      // 3️⃣ Delete lineitems
      await db.query(
        `DELETE FROM driver_commission_lineitems
       WHERE driver_commission_id = $1`,
        [id],
      );

      // 4️⃣ Delete commission
      await db.query(
        `DELETE FROM driver_commissions
       WHERE id = $1`,
        [id],
      );

      await db.query("COMMIT");
    } catch (err) {
      await db.query("ROLLBACK");
      throw err;
    }
  }

  // ---------------------------------------------------------
  // GET BULK DRIVER COMMISSION PREVIEW
  // ---------------------------------------------------------
  static async getBulkPreview(company_id, from_date, to_date, subsidiary_id) {
    const query = `
    SELECT 
      d.id AS driver_id,
      d.username,
      d.name AS driver_name,
      d.balance AS old_balance,
      COALESCE(d.driver_commission, 20) AS driver_commission,
      
      -- Cash Jobs Total: Sum of (Fares + Waiting + Extra Drop) for Cash jobs
      COALESCE(SUM(CASE WHEN pt.name ILIKE '%cash%' THEN 
        COALESCE(b.fares, 0) + COALESCE(b.waiting_charges, 0) + COALESCE(b.extra_drop_charges, 0)
      ELSE 0 END), 0) AS cash_jobs_total,
      
      -- Account Jobs Total: Sum of Fares for Account jobs
      COALESCE(SUM(CASE WHEN pt.name ILIKE '%account%' THEN 
        COALESCE(b.fares, 0)
      ELSE 0 END), 0) AS account_jobs_total,

      -- Parking & Congestion Total: Sum of parking + congestion charges for Account jobs
      COALESCE(SUM(CASE WHEN pt.name ILIKE '%account%' THEN 
        COALESCE(b.parking_charges, 0) + COALESCE(b.congestion_charges, 0)
      ELSE 0 END), 0) AS parking_congestion_total,
      
      COUNT(b.id) AS bookings_count,
      
      json_agg(json_build_object(
        'booking_id', b.id,
        'fares', b.fares,
        'parking_charges', b.parking_charges,
        'waiting_charges', b.waiting_charges,
        'extra_drop_charges', b.extra_drop_charges,
        'congestion_charges', b.congestion_charges,
        'payment_type', pt.name,
        -- Without Commission amount for individual booking: Fares + Waiting + Extra Drop
        'without_commission', (COALESCE(b.fares, 0) + COALESCE(b.waiting_charges, 0) + COALESCE(b.extra_drop_charges, 0))
      )) AS bookings
    FROM drivers d
    JOIN bookings b ON b.driver_id = d.id
    LEFT JOIN payment_types pt ON b.payment_type_id = pt.id
    WHERE (d.company_id = $1 OR b.company_id = $1)
      AND (d.subsidiary_id = $4 OR b.subsidiary_id = $4)
      AND d.driver_type ILIKE 'commission'
      AND b.booking_status_id = 11
      AND b.commission_status = 'open'
      AND b.commission = true
      AND b.pickup_date::date BETWEEN $2::date AND $3::date
    GROUP BY d.id
    HAVING COUNT(b.id) > 0
    ORDER BY d.id DESC;
  `;

    const result = await db.query(query, [
      company_id,
      from_date,
      to_date,
      subsidiary_id,
    ]);
    return result.rows;
  }

  // ---------------------------------------------------------
  // CREATE BULK DRIVER COMMISSION
  // ---------------------------------------------------------
  static async bulkCreate(items) {
    try {
      await db.query("BEGIN");
      const createdCommissions = [];

      for (const data of items) {
        // Reuse existing single create logic or loop through items
        const transaction_number =
          "mw" +
          Math.floor(Date.now() / 1000) +
          Math.floor(Math.random() * 100);

        const insertQuery = `
        INSERT INTO driver_commissions (
          transaction_number, transaction_date, driver_id, jobs_total,
          commission_total, cash_jobs_total, account_jobs_total, owed,
          old_balance, current_balance, from_date, to_date, company_id, last_modified
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
        RETURNING *;
      `;

        const values = [
          transaction_number,
          data.transaction_date,
          data.driver_id,
          data.jobs_total,
          data.commission_total,
          data.cash_jobs_total,
          data.account_jobs_total,
          data.owed,
          data.old_balance,
          data.current_balance,
          data.from_date,
          data.to_date,
          data.company_id,
          data.last_modified || data.transaction_date,
        ];

        const res = await db.query(insertQuery, values);
        const commission = res.rows[0];

        // Insert Line Items & Update Bookings status
        const bookingIds = [];
        for (const item of data.driver_commission_lineitems) {
          await db.query(
            `INSERT INTO driver_commission_lineitems (driver_commission_id, booking_id) VALUES ($1, $2)`,
            [commission.id, item.booking_id],
          );
          bookingIds.push(item.booking_id);
        }

        if (bookingIds.length) {
          await db.query(
            `UPDATE bookings SET commission = false, commission_status = 'close' WHERE id = ANY($1::int[])`,
            [bookingIds],
          );
        }

        // Update Driver Balance
        await db.query(`UPDATE drivers SET balance = $1 WHERE id = $2`, [
          data.current_balance,
          data.driver_id,
        ]);

        createdCommissions.push(commission);
      }

      await db.query("COMMIT");
      return createdCommissions;
    } catch (err) {
      await db.query("ROLLBACK");
      throw err;
    }
  }
}

module.exports = DriverCommission;
