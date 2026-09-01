const test = require("node:test");
const assert = require("node:assert/strict");

const { MIN_STRIPE_CHARGE_CENTS, buildBookingPaymentBreakdown } = require("../src/utils/walletPayments");

test("buildBookingPaymentBreakdown supports no wallet coverage", () => {
  assert.deepEqual(
    buildBookingPaymentBreakdown({
      bookingAmountCents: 49900,
      walletBalanceCents: 0
    }),
    {
      totalAmountCents: 49900,
      walletAppliedCents: 0,
      remainingAmountCents: 49900,
      isFullyCoveredByWallet: false,
      isChargeable: true
    }
  );
});

test("buildBookingPaymentBreakdown supports partial wallet coverage", () => {
  assert.deepEqual(
    buildBookingPaymentBreakdown({
      bookingAmountCents: 49900,
      walletBalanceCents: 20000
    }),
    {
      totalAmountCents: 49900,
      walletAppliedCents: 20000,
      remainingAmountCents: 29900,
      isFullyCoveredByWallet: false,
      isChargeable: true
    }
  );
});

test("buildBookingPaymentBreakdown supports full wallet coverage", () => {
  assert.deepEqual(
    buildBookingPaymentBreakdown({
      bookingAmountCents: 49900,
      walletBalanceCents: 80000
    }),
    {
      totalAmountCents: 49900,
      walletAppliedCents: 49900,
      remainingAmountCents: 0,
      isFullyCoveredByWallet: true,
      isChargeable: true
    }
  );
});

test("buildBookingPaymentBreakdown preserves already reserved wallet amount", () => {
  assert.deepEqual(
    buildBookingPaymentBreakdown({
      bookingAmountCents: 49900,
      walletBalanceCents: 0,
      alreadyAppliedWalletCents: 20000
    }),
    {
      totalAmountCents: 49900,
      walletAppliedCents: 20000,
      remainingAmountCents: 29900,
      isFullyCoveredByWallet: false,
      isChargeable: true
    }
  );
});

test("buildBookingPaymentBreakdown keeps the Stripe remainder above the gateway minimum", () => {
  const breakdown = buildBookingPaymentBreakdown({
    bookingAmountCents: 49900,
    walletBalanceCents: 49500
  });

  assert.equal(breakdown.remainingAmountCents, MIN_STRIPE_CHARGE_CENTS);
  assert.equal(breakdown.walletAppliedCents, 49900 - MIN_STRIPE_CHARGE_CENTS);
  assert.equal(breakdown.isChargeable, true);
});

test("buildBookingPaymentBreakdown pays everything from wallet instead of a tiny card charge", () => {
  const breakdown = buildBookingPaymentBreakdown({
    bookingAmountCents: 49900,
    walletBalanceCents: 49900
  });

  assert.equal(breakdown.remainingAmountCents, 0);
  assert.equal(breakdown.isFullyCoveredByWallet, true);
});

test("buildBookingPaymentBreakdown flags an unchargeable reserved remainder", () => {
  const breakdown = buildBookingPaymentBreakdown({
    bookingAmountCents: 49900,
    alreadyAppliedWalletCents: 49500
  });

  // Rezervovaný wallet se nepřepočítává, ale route se to musí dozvědět.
  assert.equal(breakdown.walletAppliedCents, 49500);
  assert.equal(breakdown.remainingAmountCents, 400);
  assert.equal(breakdown.isChargeable, false);
});
