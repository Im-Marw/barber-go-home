const test = require("node:test");
const assert = require("node:assert/strict");

process.env.NODE_ENV = "test";

const { pool } = require("../src/db");
const { initDb } = require("../src/db/initDb");
const { createAdminAuditLog } = require("../src/models/adminAuditModel");

test("createAdminAuditLog stores admin action with metadata", async () => {
  await initDb({ closePool: false });

  const created = await createAdminAuditLog({
    adminUserId: null,
    adminEmail: "admin@example.com",
    actionType: "test_action",
    targetType: "booking",
    targetId: 123,
    metadata: {
      mode: "wallet",
      refundReason: "Test reason"
    }
  });

  assert.equal(created.admin_email, "admin@example.com");
  assert.equal(created.action_type, "test_action");
  assert.equal(created.target_type, "booking");
  assert.equal(created.target_id, 123);

  const stored = await pool.query(
    `
      SELECT action_type, target_type, target_id, metadata_json
      FROM admin_audit_logs
      WHERE id = $1
    `,
    [created.id]
  );

  assert.equal(stored.rows[0].action_type, "test_action");
  assert.equal(stored.rows[0].target_type, "booking");
  assert.equal(stored.rows[0].target_id, 123);
  assert.equal(stored.rows[0].metadata_json.mode, "wallet");
  assert.equal(stored.rows[0].metadata_json.refundReason, "Test reason");

  await pool.query("DELETE FROM admin_audit_logs WHERE id = $1", [created.id]);
});
