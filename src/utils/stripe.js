const Stripe = require("stripe");

let stripeClient = null;

function isStripeEnabled() {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

function getStripeClient() {
  if (!isStripeEnabled()) {
    throw new Error("Stripe není nakonfigurovaný.");
  }

  if (!stripeClient) {
    stripeClient = new Stripe(process.env.STRIPE_SECRET_KEY);
  }

  return stripeClient;
}

function getStripePublishableKey() {
  return process.env.STRIPE_PUBLISHABLE_KEY || "";
}

function getStripeWebhookSecret() {
  return process.env.STRIPE_WEBHOOK_SECRET || "";
}

function getAppUrl() {
  return (process.env.APP_URL || `http://localhost:${process.env.PORT || 3000}`).replace(/\/+$/, "");
}

function getBookingDepositPercent() {
  const value = Number(process.env.BOOKING_DEPOSIT_PERCENT || 100);
  if (!Number.isFinite(value) || value < 0) {
    return 0;
  }

  return Math.min(value, 100);
}

function getBookingPaymentExpirationMinutes() {
  const value = Number(process.env.BOOKING_PAYMENT_EXPIRATION_MINUTES || 30);

  if (!Number.isFinite(value) || value <= 0) {
    return 30;
  }

  return Math.min(Math.round(value), 24 * 60);
}

function calculateBookingDepositAmount(offer) {
  const numericPrice = Number(offer.numeric_price || 0);
  const percent = getBookingDepositPercent();

  if (!Number.isFinite(numericPrice) || numericPrice <= 0 || percent <= 0) {
    return 0;
  }

  const roundedDepositCzk = Math.round(numericPrice * (percent / 100));
  return Math.max(50, roundedDepositCzk) * 100;
}

async function createBookingCheckoutSession({ booking, offer, customerEmail, amountCents, tipAmountCents = 0 }) {
  const stripe = getStripeClient();
  // Částku počítá volající (odečítá wallet). Kdyby se tady znovu pouštěla
  // calculateBookingDepositAmount, aplikovalo by se BOOKING_DEPOSIT_PERCENT
  // i minimum 50 Kč podruhé a klient by zaplatil jinou částku, než mu ukazujeme.
  const amount = Math.round(Number(amountCents));

  if (!Number.isInteger(amount) || amount <= 0) {
    return null;
  }

  // Stripe checkout link bez expires_at žije 24 hodin, zatímco aplikace rezervaci
  // expiruje po BOOKING_PAYMENT_EXPIRATION_MINUTES. Bez tohohle omezení klient zaplatí
  // odkaz z e-mailu dávno po expiraci a platba nemá k čemu patřit.
  // Stripe nedovolí expiraci dřív než za 30 minut.
  const expiresAt = Math.floor(Date.now() / 1000)
    + Math.max(30, getBookingPaymentExpirationMinutes()) * 60;

  // Dýško dáváme jako samostatnou položku, ať ho klient vidí na účtence zvlášť
  // a nemyslel si, že mu barber zdražil službu.
  const tip = Math.max(0, Math.round(Number(tipAmountCents) || 0));

  if (tip > amount) {
    throw new Error("Dýško nemůže být větší než celá platba.");
  }

  const serviceAmount = amount - tip;
  const lineItems = [];

  // Když wallet pokryl celou službu, jde přes bránu jen dýško — nulovou položku
  // by Stripe odmítl.
  if (serviceAmount > 0) {
    lineItems.push({
      quantity: 1,
      price_data: {
        currency: "czk",
        product_data: {
          name: `Platba rezervace: ${offer.title}`,
          description: `Rezervace na ${booking.requested_at}`
        },
        unit_amount: serviceAmount
      }
    });
  }

  if (tip > 0) {
    lineItems.push({
      quantity: 1,
      price_data: {
        currency: "czk",
        product_data: {
          name: "Spropitné",
          description: `Dýško pro ${offer.provider_name || "barbera"}`
        },
        unit_amount: tip
      }
    });
  }

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    expires_at: expiresAt,
    success_url: `${getAppUrl()}/profil?booking=paid&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${getAppUrl()}/profil?booking=payment-cancelled&bookingId=${encodeURIComponent(String(booking.id))}`,
    customer_email: customerEmail || undefined,
    client_reference_id: String(booking.id),
    line_items: lineItems,
    metadata: {
      bookingId: String(booking.id),
      offerId: String(offer.id),
      providerUserId: String(offer.user_id),
      walletAppliedCents: String(Number(booking.wallet_applied_cents || 0)),
      chargedAmountCents: String(amount),
      tipAmountCents: String(Math.max(0, tip)),
      paymentKind: "booking_total_payment"
    }
  });

  return {
    sessionId: session.id,
    paymentIntentId: session.payment_intent ? String(session.payment_intent) : null,
    checkoutUrl: session.url || "",
    amount
  };
}

async function retrieveCheckoutSession(sessionId) {
  const stripe = getStripeClient();

  return stripe.checkout.sessions.retrieve(String(sessionId));
}

async function expireCheckoutSession(sessionId) {
  const stripe = getStripeClient();

  return stripe.checkout.sessions.expire(String(sessionId));
}

async function createBookingRefund({
  paymentIntentId,
  amountCents,
  reason = "requested_by_customer",
  idempotencyKey
}) {
  const stripe = getStripeClient();
  const payload = {
    payment_intent: paymentIntentId,
    reason
  };

  // Bez amount vrací Stripe celý payment intent. Ten obsahuje jen kartou zaplacenou
  // část, takže částku vždycky posíláme explicitně.
  if (amountCents !== undefined && amountCents !== null) {
    const amount = Math.round(Number(amountCents));

    if (!Number.isInteger(amount) || amount <= 0) {
      throw new Error("Refundovaná částka není platná.");
    }

    payload.amount = amount;
  }

  return stripe.refunds.create(
    payload,
    idempotencyKey ? { idempotencyKey: String(idempotencyKey) } : undefined
  );
}

function constructWebhookEvent(payloadBuffer, signature) {
  const stripe = getStripeClient();
  const secret = getStripeWebhookSecret();

  if (!secret) {
    throw new Error("Chybí STRIPE_WEBHOOK_SECRET.");
  }

  return stripe.webhooks.constructEvent(payloadBuffer, signature, secret);
}

module.exports = {
  calculateBookingDepositAmount,
  createBookingRefund,
  constructWebhookEvent,
  createBookingCheckoutSession,
  expireCheckoutSession,
  getBookingPaymentExpirationMinutes,
  getStripeClient,
  getStripePublishableKey,
  getStripeWebhookSecret,
  isStripeEnabled,
  retrieveCheckoutSession
};
