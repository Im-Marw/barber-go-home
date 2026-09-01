// Stripe neumí v CZK strhnout libovolně malou částku. Když by po odečtení walletu
// zbylo míň, doplatek by u brány spadl — proto se wallet přiskřípne tak, aby
// zbytek byl buď nula (platí se celé z walletu), nebo aspoň tohle minimum.
const MIN_STRIPE_CHARGE_CENTS = 1500;

function buildBookingPaymentBreakdown({
  bookingAmountCents,
  walletBalanceCents = 0,
  alreadyAppliedWalletCents = 0
}) {
  const totalAmountCents = Math.max(0, Math.round(Number(bookingAmountCents) || 0));
  const normalizedWalletBalanceCents = Math.max(0, Math.round(Number(walletBalanceCents) || 0));
  const normalizedAlreadyAppliedWalletCents = Math.max(0, Math.round(Number(alreadyAppliedWalletCents) || 0));
  const isReserved = normalizedAlreadyAppliedWalletCents > 0;

  let walletAppliedCents = isReserved
    ? Math.min(normalizedAlreadyAppliedWalletCents, totalAmountCents)
    : Math.min(normalizedWalletBalanceCents, totalAmountCents);
  let remainingAmountCents = Math.max(0, totalAmountCents - walletAppliedCents);

  // Už zarezervovaný wallet neposouváme — peníze jsou stržené a booking na ně odkazuje.
  if (!isReserved && remainingAmountCents > 0 && remainingAmountCents < MIN_STRIPE_CHARGE_CENTS) {
    if (normalizedWalletBalanceCents >= totalAmountCents) {
      walletAppliedCents = totalAmountCents;
      remainingAmountCents = 0;
    } else {
      walletAppliedCents = Math.max(0, totalAmountCents - MIN_STRIPE_CHARGE_CENTS);
      remainingAmountCents = totalAmountCents - walletAppliedCents;
    }
  }

  return {
    totalAmountCents,
    walletAppliedCents,
    remainingAmountCents,
    isFullyCoveredByWallet: totalAmountCents > 0 && remainingAmountCents === 0,
    // Zbytek pod minimem znamená, že ho Stripe odmítne — route to musí zachytit dřív,
    // než sáhne na peníze klienta.
    isChargeable: remainingAmountCents === 0 || remainingAmountCents >= MIN_STRIPE_CHARGE_CENTS
  };
}

module.exports = {
  MIN_STRIPE_CHARGE_CENTS,
  buildBookingPaymentBreakdown
};
