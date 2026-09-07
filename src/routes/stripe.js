const {
  clearExpiredCheckoutSession,
  findBookingByCheckoutSessionId,
  getBookingNotificationContext,
  markBookingPaidByCheckoutSession
} = require("../models/marketModel");
const {
  sendBookingPaidNotifications,
  sendLatePaymentRefundedNotification
} = require("../utils/marketNotifications");
const { constructWebhookEvent, createBookingRefund, isStripeEnabled } = require("../utils/stripe");

// Kolik měl klient v téhle session doopravdy zaplatit: službu po odečtení walletu
// plus dýško, které wallet nekryje.
function getExpectedChargeCents(booking) {
  const total = Math.max(0, Number(booking.deposit_amount_cents || 0));
  const wallet = Math.min(total, Math.max(0, Number(booking.wallet_applied_cents || 0)));
  const tip = Math.max(0, Number(booking.tip_amount_cents || 0));

  return (total - wallet) + tip;
}

// Platba dorazila k rezervaci, která už mezitím vypršela nebo se změnila. Peníze jsou
// stržené, takže je musíme poslat zpátky — jinak zmizí bez stopy.
async function refundUnmatchedPayment({ booking, session, reason }) {
  const paymentIntentId = session.payment_intent ? String(session.payment_intent) : null;
  const amountCents = Number(session.amount_total || 0);

  console.error(
    `Stripe platba k rezervaci #${booking.id} neodpovídá (${reason}). Vracím ${amountCents} haléřů.`
  );

  if (!paymentIntentId || amountCents <= 0) {
    console.error(`Refund rezervace #${booking.id} nejde provést automaticky — vyřeš ho ručně.`);
    return;
  }

  try {
    await createBookingRefund({
      paymentIntentId,
      amountCents,
      idempotencyKey: `late-payment-refund-${booking.id}-${session.id}`
    });

    await sendLatePaymentRefundedNotification(booking, { amountCents, reason });
  } catch (error) {
    console.error(`Automatický refund rezervace #${booking.id} selhal:`, error);
  }
}

async function handleCheckoutSessionCompleted(session) {
  const booking = await findBookingByCheckoutSessionId(session.id);

  if (!booking) {
    console.error(`Stripe platba pro session ${session.id} nemá odpovídající rezervaci.`);
    return;
  }

  if (booking.payment_status === "paid") {
    return;
  }

  // Rezervace už není ve stavu, kdy se čeká na platbu (expirovala, byla zrušená).
  if (booking.payment_status !== "requires_payment") {
    await refundUnmatchedPayment({
      booking,
      session,
      reason: `rezervace je ve stavu ${booking.payment_status}`
    });
    return;
  }

  const expectedChargeCents = getExpectedChargeCents(booking);
  const paidCents = Number(session.amount_total || 0);

  if (paidCents !== expectedChargeCents) {
    await refundUnmatchedPayment({
      booking,
      session,
      reason: `zaplaceno ${paidCents}, čekáno ${expectedChargeCents}`
    });
    return;
  }

  const paidBooking = await markBookingPaidByCheckoutSession({
    stripeCheckoutSessionId: session.id,
    stripePaymentIntentId: session.payment_intent ? String(session.payment_intent) : null
  });

  if (!paidBooking) {
    // Stav se změnil mezi kontrolou a zápisem — peníze zpátky.
    await refundUnmatchedPayment({ booking, session, reason: "stav rezervace se mezitím změnil" });
    return;
  }

  const bookingContext = await getBookingNotificationContext(paidBooking.id);
  if (bookingContext) {
    await sendBookingPaidNotifications(bookingContext);
  }
}

async function handleStripeWebhook(req, res) {
  if (!isStripeEnabled()) {
    return res.status(400).send("Stripe disabled");
  }

  const signature = req.headers["stripe-signature"];

  let event;
  try {
    event = constructWebhookEvent(req.body, signature);
  } catch (error) {
    return res.status(400).send(`Webhook Error: ${error.message}`);
  }

  try {
    const session = event.data.object;
    const isBookingPayment = session?.mode === "payment"
      && session?.metadata?.paymentKind === "booking_total_payment";

    if (event.type === "checkout.session.completed" && isBookingPayment) {
      await handleCheckoutSessionCompleted(session);
    }

    if (event.type === "checkout.session.expired" && isBookingPayment) {
      await clearExpiredCheckoutSession(session.id);
    }

    return res.json({ received: true });
  } catch (error) {
    console.error("Stripe webhook failed:", error);
    return res.status(500).json({ message: "Stripe webhook failed." });
  }
}

module.exports = {
  handleStripeWebhook
};
