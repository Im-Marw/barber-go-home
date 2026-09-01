const test = require("node:test");
const assert = require("node:assert/strict");

const {
  buildPaidPaymentSourceText,
  buildPaymentBreakdownText,
  formatBookingAmountCents,
  sendBookingRefundNotifications
} = require("../src/utils/marketNotifications");

test("formatBookingAmountCents formats CZK values from cents", () => {
  assert.equal(formatBookingAmountCents(49900), "499 Kč");
  assert.equal(formatBookingAmountCents(0), "0 Kč");
});

test("buildPaymentBreakdownText describes partial wallet plus Stripe split", () => {
  const text = buildPaymentBreakdownText({
    deposit_amount_cents: 49900,
    wallet_applied_cents: 20000
  });

  assert.match(text, /Celkem 499 Kč/);
  assert.match(text, /wallet 200 Kč/);
  assert.match(text, /Stripe doplatek 299 Kč/);
});

test("buildPaymentBreakdownText describes full wallet payment", () => {
  const text = buildPaymentBreakdownText({
    deposit_amount_cents: 49900,
    wallet_applied_cents: 49900
  });

  assert.match(text, /Celá částka 499 Kč byla pokrytá z walletu/);
});

test("buildPaidPaymentSourceText describes wallet-only payment", () => {
  const text = buildPaidPaymentSourceText({
    deposit_amount_cents: 49900,
    wallet_applied_cents: 49900
  });

  assert.match(text, /uhrazena čistě z walletu/);
});

test("buildPaidPaymentSourceText describes hybrid payment", () => {
  const text = buildPaidPaymentSourceText({
    deposit_amount_cents: 49900,
    wallet_applied_cents: 20000
  });

  assert.match(text, /kombinace walletu 200 Kč/);
  assert.match(text, /Stripe doplatku 299 Kč/);
});

test("refund notifications include refund reason when provided", async () => {
  process.env.MAIL_ENABLED = "false";

  await sendBookingRefundNotifications(
    {
      client_email: "client@example.com",
      provider_email: "provider@example.com",
      offer_title: "Skin fade",
      requested_at: "2026-06-21T12:00:00",
      client_name: "Klient",
      refund_amount_cents: 49900
    },
    {
      mode: "wallet",
      refundReason: "Klient zrušil termín po domluvě"
    }
  );
});
