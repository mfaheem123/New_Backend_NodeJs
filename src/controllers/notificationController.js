const notificationModel = require("../models/notificationModel");

//---------------------------------------------------------
// RESOLVE COMPANY ID FROM REQUEST
//---------------------------------------------------------
function resolveCompanyId(req) {
  const rawCompanyId =
    req.user?.company_id ??
    req.headers["x-company-id"] ??
    req.query.company_id ??
    req.body?.company_id;

  const companyId = parseInt(rawCompanyId, 10);
  return Number.isInteger(companyId) && companyId > 0 ? companyId : null;
}

//---------------------------------------------------------
// GET ALL NOTIFICATIONS BY COMPANY ID
//---------------------------------------------------------
async function getNotifications(req, res) {
  try {
    const companyId = resolveCompanyId(req);
    if (!companyId) {
      return res.status(400).json({
        status: false,
        message: "company_id is required",
      });
    }

    const { limit = 10 } = req.query;
    const result = await notificationModel.getNotificationsByCompany(
      companyId,
      limit,
    );

    return res.status(200).json({
      status: true,
      count: result.count,
      notifications: result.notifications,
    });
  } catch (error) {
    console.error("❌ Error fetching notifications:", error);
    return res.status(500).json({
      status: false,
      message: "Failed to fetch notifications",
    });
  }
}

//---------------------------------------------------------
// MARK NOTIFICATIONS AS READ
//---------------------------------------------------------
async function markAsRead(req, res) {
  try {
    const companyId = resolveCompanyId(req);
    if (!companyId) {
      return res.status(400).json({
        status: false,
        message: "company_id is required",
      });
    }

    const ids = Array.isArray(req.body?.ids) ? req.body.ids : null;
    await notificationModel.markNotificationsAsRead(companyId, ids);

    return res.status(200).json({
      status: true,
      message: "marked as read",
    });
  } catch (error) {
    console.error("❌ Error marking notifications as read:", error);
    return res.status(500).json({
      status: false,
      message: "Failed to mark notifications as read",
    });
  }
}

module.exports = {
  getNotifications,
  markAsRead,
};
