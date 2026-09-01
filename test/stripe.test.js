const test = require("node:test");
const assert = require("node:assert/strict");

const { calculateBookingDepositAmount } = require("../src/utils/stripe");

test("calculateBookingDepositAmount computes percent of numeric price in CZK", () => {
  process.env.BOOKING_DEPOSIT_PERCENT = "100";

  assert.equal(calculateBookingDepositAmount({ numeric_price: 700 }), 70000);
  assert.equal(calculateBookingDepositAmount({ numeric_price: 499 }), 49900);
  assert.equal(calculateBookingDepositAmount({ numeric_price: 0 }), 0);
  assert.equal(calculateBookingDepositAmount({ numeric_price: null }), 0);
});
