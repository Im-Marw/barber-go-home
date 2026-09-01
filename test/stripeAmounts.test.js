const test = require("node:test");
const assert = require("node:assert/strict");

// Fake Stripe SDK musí být v require cache dřív, než ho utils/stripe načte.
const calls = { sessions: [], refunds: [] };
const stripePath = require.resolve("stripe");

class FakeStripe {
  get checkout() {
    return {
      sessions: {
        create: async (params) => {
          calls.sessions.push(params);
          return { id: "cs_test", payment_intent: "pi_test", url: "https://stripe.test/checkout" };
        }
      }
    };
  }

  get refunds() {
    return {
      create: async (params, options) => {
        calls.refunds.push({ params, options });
        return { id: "re_test", status: "succeeded" };
      }
    };
  }
}

require.cache[stripePath] = {
  id: stripePath,
  filename: stripePath,
  loaded: true,
  exports: FakeStripe
};

process.env.NODE_ENV = "test";
process.env.STRIPE_SECRET_KEY = "sk_test_fake";
process.env.BOOKING_DEPOSIT_PERCENT = "30";

const {
  calculateBookingDepositAmount,
  createBookingCheckoutSession,
  createBookingRefund
} = require("../src/utils/stripe");

const offer = { id: 1, user_id: 2, title: "Střih", numeric_price: 1000 };
const booking = { id: 42, requested_at: "2026-10-01T10:00", wallet_applied_cents: 10000 };

test("createBookingCheckoutSession charges exactly the amount it is given", async () => {
  calls.sessions.length = 0;

  // Záloha z nabídky je 30 % z 1000 Kč = 300 Kč. Klient má 100 Kč ve walletu,
  // takže kartou má zaplatit 200 Kč — ne 30 % z těch 200 Kč.
  assert.equal(calculateBookingDepositAmount(offer), 30000);

  const session = await createBookingCheckoutSession({
    booking,
    offer,
    amountCents: 20000,
    customerEmail: "klient@example.com"
  });

  assert.equal(session.amount, 20000);
  assert.equal(calls.sessions[0].line_items[0].price_data.unit_amount, 20000);
  assert.equal(calls.sessions[0].metadata.walletAppliedCents, "10000");
  assert.equal(calls.sessions[0].metadata.chargedAmountCents, "20000");
});

test("createBookingCheckoutSession does not re-apply the 50 CZK deposit floor", async () => {
  calls.sessions.length = 0;

  const session = await createBookingCheckoutSession({
    booking,
    offer,
    amountCents: 2000,
    customerEmail: "klient@example.com"
  });

  assert.equal(session.amount, 2000);
  assert.equal(calls.sessions[0].line_items[0].price_data.unit_amount, 2000);
});

test("createBookingCheckoutSession refuses a non-positive amount", async () => {
  calls.sessions.length = 0;

  assert.equal(await createBookingCheckoutSession({ booking, offer, amountCents: 0 }), null);
  assert.equal(await createBookingCheckoutSession({ booking, offer, amountCents: -100 }), null);
  assert.equal(await createBookingCheckoutSession({ booking, offer }), null);
  assert.equal(calls.sessions.length, 0);
});

test("createBookingRefund sends an explicit amount and an idempotency key", async () => {
  calls.refunds.length = 0;

  await createBookingRefund({
    paymentIntentId: "pi_test",
    amountCents: 20000,
    idempotencyKey: "booking-refund-42"
  });

  assert.equal(calls.refunds[0].params.amount, 20000);
  assert.equal(calls.refunds[0].params.payment_intent, "pi_test");
  assert.equal(calls.refunds[0].options.idempotencyKey, "booking-refund-42");
});

test("createBookingRefund rejects an invalid amount instead of refunding everything", async () => {
  calls.refunds.length = 0;

  await assert.rejects(
    () => createBookingRefund({ paymentIntentId: "pi_test", amountCents: 0 }),
    /Refundovaná částka není platná\./
  );
  assert.equal(calls.refunds.length, 0);
});
