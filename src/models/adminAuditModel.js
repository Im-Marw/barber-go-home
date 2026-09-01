const { pool } = require("../db");

async function createAdminAuditLog({
  adminUserId,
  adminEmail,
  actionType,
  targetType,
  targetId = null,
  metadata = {}
}) {
  const result = await pool.query(
    `
      INSERT INTO admin_audit_logs (
        admin_user_id,
        admin_email,
        action_type,
        target_type,
        target_id,
        metadata_json
      )
      VALUES ($1, $2, $3, $4, $5, $6::jsonb)
      RETURNING *
    `,
    [
      adminUserId || null,
      adminEmail || null,
      actionType,
      targetType,
      targetId === undefined ? null : targetId,
      JSON.stringify(metadata || {})
    ]
  );

  return result.rows[0] || null;
}

module.exports = {
  createAdminAuditLog
};
