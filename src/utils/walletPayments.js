// Stripe neumí v CZK strhnout libovolně malou částku. Když by po odečtení walletu
// zbylo míň, doplatek by u brány spadl — proto se wallet přiskřípne tak, aby
// zbytek byl buď nula (platí se celé z walletu), nebo aspoň tohle minimum.
const MIN_STRIPE_CHARGE_CENTS = 1500;

// Dýško nesmí být neomezené — překlep v poli by jinak znamenal obří platbu.
const MAX_TIP_CENTS = 500000;

function normalizeCents(value) {
  return Math.max(0, Math.round(Number(value) || 0));
}

function isValidTipAmount(value) {
  // Striktně: null ani prázdný řetězec nejsou částka. Volající si "žádné dýško"
  // převede na 0 sám, ať se nedá omylem poslat nesmysl.
  if (typeof value !== "number" && typeof value !== "string") {
    return false;
  }

  if (typeof value === "string" && !/^\d+$/.test(value.trim())) {
    return false;
  }

  const tip = Number(value);

  return Number.isInteger(tip) && tip >= 0 && tip <= MAX_TIP_CENTS;
}

function buildBookingPaymentBreakdown({
  bookingAmountCents,
  walletBalanceCents = 0,
  alreadyAppliedWalletCents = 0,
  tipAmountCents = 0
}) {
  const totalAmountCents = normalizeCents(bookingAmountCents);
  const normalizedWalletBalanceCents = normalizeCents(walletBalanceCents);
  const normalizedAlreadyAppliedWalletCents = normalizeCents(alreadyAppliedWalletCents);
  // Wallet je kredit za zrušenou službu, ne peníze pro barbera navíc — dýško z něj
  // proto platit nejde a vždycky jde přes bránu.
  const normalizedTipCents = normalizeCents(tipAmountCents);
  const isReserved = normalizedAlreadyAppliedWalletCents > 0;

  let walletAppliedCents = isReserved
    ? Math.min(normalizedAlreadyAppliedWalletCents, totalAmountCents)
    : Math.min(normalizedWalletBalanceCents, totalAmountCents);
  let serviceRemainderCents = Math.max(0, totalAmountCents - walletAppliedCents);

  // Už zarezervovaný wallet neposouváme — peníze jsou stržené a booking na ně odkazuje.
  if (!isReserved && serviceRemainderCents > 0 && serviceRemainderCents + normalizedTipCents < MIN_STRIPE_CHARGE_CENTS) {
    if (normalizedWalletBalanceCents >= totalAmountCents) {
      walletAppliedCents = totalAmountCents;
      serviceRemainderCents = 0;
    } else {
      walletAppliedCents = Math.max(0, totalAmountCents - MIN_STRIPE_CHARGE_CENTS);
      serviceRemainderCents = totalAmountCents - walletAppliedCents;
    }
  }

  const remainingAmountCents = serviceRemainderCents + normalizedTipCents;

  return {
    totalAmountCents,
    walletAppliedCents,
    tipAmountCents: normalizedTipCents,
    serviceRemainderCents,
    remainingAmountCents,
    // Celková částka, kterou klient za rezervaci zaplatí (službu i dýško dohromady).
    grandTotalCents: totalAmountCents + normalizedTipCents,
    isFullyCoveredByWallet: totalAmountCents > 0 && remainingAmountCents === 0,
    // Zbytek pod minimem znamená, že ho Stripe odmítne — route to musí zachytit dřív,
    // než sáhne na peníze klienta.
    isChargeable: remainingAmountCents === 0 || remainingAmountCents >= MIN_STRIPE_CHARGE_CENTS
  };
}

module.exports = {
  MAX_TIP_CENTS,
  MIN_STRIPE_CHARGE_CENTS,
  buildBookingPaymentBreakdown,
  isValidTipAmount
};
