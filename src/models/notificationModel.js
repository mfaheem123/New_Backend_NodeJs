const pool = require("../db");

//---------------------------------------------------------
// SAVE NOTIFICATION TO DB
//--------------------------------------------------------- 
async function createNotification({
  companyId,
  employeeId = null,
  title,
  body = "",
  icon = null,
  data = null,
  clickAction = null,
}) {
  const query = `
    INSERT INTO notifications (
      company_id,
      employee_id,
      title,
      body,
      is_read,
      icon,
      data,
      click_action
    )
    VALUES ($1, $2, $3, $4, FALSE, $5, $6, $7)
    RETURNING
      id,
      company_id,
      employee_id,
      TO_CHAR(created_at, 'YYYY-MM-DD HH24:MI') AS datetime,
      title,
      body,
      is_read AS read,
      icon,
      data,
      click_action
  `;

  const values = [
    companyId,
    employeeId,
    title,
    body,
    icon,
    typeof data === "object" && data !== null ? JSON.stringify(data) : data,
    clickAction,
  ];

  const { rows } = await pool.query(query, values);
  return rows[0];
}

//---------------------------------------------------------
// GET ALL NOTIFICATIONS BY COMPANY ID
//---------------------------------------------------------
async function getNotificationsByCompany(companyId, limit = 15) {
  const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 100);

  const listQuery = `
    SELECT
      id,
      TO_CHAR(created_at, 'YYYY-MM-DD HH24:MI') AS datetime,
      title,
      body,
      is_read AS read,
      icon,
      data,
      click_action
    FROM notifications
    WHERE company_id = $1
    ORDER BY created_at DESC, id DESC
    LIMIT $2
  `;

  const countQuery = `
    SELECT COUNT(*)::int AS unread_count
    FROM notifications
    WHERE company_id = $1
      AND is_read = FALSE
  `;

  const [listRes, countRes] = await Promise.all([
    pool.query(listQuery, [companyId, safeLimit]),
    pool.query(countQuery, [companyId]),
  ]);

  return {
    count: countRes.rows[0]?.unread_count ?? 0,
    notifications: listRes.rows,
  };
}

//---------------------------------------------------------
// MARK NOTIFICATIONS AS READ
//---------------------------------------------------------
async function markNotificationsAsRead(companyId, ids = null) {
  if (Array.isArray(ids) && ids.length > 0) {
    const numericIds = ids
      .map((id) => parseInt(id, 10))
      .filter((id) => Number.isInteger(id) && id > 0);

    if (numericIds.length === 0) {
      return 0;
    }

    const query = `
      UPDATE notifications
      SET is_read = TRUE
      WHERE company_id = $1
        AND id = ANY($2::int[])
        AND is_read = FALSE
    `;
    const res = await pool.query(query, [companyId, numericIds]);
    return res.rowCount;
  }

  const query = `
    UPDATE notifications
    SET is_read = TRUE
    WHERE company_id = $1
      AND is_read = FALSE
  `;
  const res = await pool.query(query, [companyId]);
  return res.rowCount;
}

module.exports = {
  createNotification,
  getNotificationsByCompany,
  markNotificationsAsRead,
};
