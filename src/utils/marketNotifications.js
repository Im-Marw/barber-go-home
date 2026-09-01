const { isMailEnabled, sendMail } = require("./mail");

function getAppUrl() {
  return process.env.APP_URL || `http://localhost:${process.env.PORT || 3000}`;
}

function formatBookingAmountCents(amountCents) {
  return `${(Math.max(0, Number(amountCents) || 0) / 100).toLocaleString("cs-CZ")} Kč`;
}

function formatBookingDate(dateValue) {
  if (!dateValue) {
    return "";
  }

  const date = new Date(dateValue);
  const safeDate = Number.isNaN(date.getTime()) ? new Date(`${dateValue}Z`) : date;

  if (Number.isNaN(safeDate.getTime())) {
    return String(dateValue);
  }

  return safeDate.toLocaleString("cs-CZ", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function buildPaymentBreakdownText(booking) {
  const totalAmountCents = Number(booking?.deposit_amount_cents || 0);
  const walletAppliedCents = Number(booking?.wallet_applied_cents || 0);
  const stripeAmountCents = Math.max(0, totalAmountCents - walletAppliedCents);

  if (walletAppliedCents > 0 && stripeAmountCents > 0) {
    return `Celkem ${formatBookingAmountCents(totalAmountCents)}, z toho wallet ${formatBookingAmountCents(walletAppliedCents)} a Stripe doplatek ${formatBookingAmountCents(stripeAmountCents)}.`;
  }

  if (walletAppliedCents > 0 && stripeAmountCents === 0) {
    return `Celá částka ${formatBookingAmountCents(totalAmountCents)} byla pokrytá z walletu.`;
  }

  if (totalAmountCents > 0) {
    return `Celková částka k úhradě je ${formatBookingAmountCents(totalAmountCents)}.`;
  }

  return "";
}

function buildPaidPaymentSourceText(booking) {
  const totalAmountCents = Number(booking?.deposit_amount_cents || 0);
  const walletAppliedCents = Number(booking?.wallet_applied_cents || 0);
  const stripeAmountCents = Math.max(0, totalAmountCents - walletAppliedCents);

  if (walletAppliedCents > 0 && stripeAmountCents > 0) {
    return `Platba dorazila jako kombinace walletu ${formatBookingAmountCents(walletAppliedCents)} a Stripe doplatku ${formatBookingAmountCents(stripeAmountCents)}.`;
  }

  if (walletAppliedCents > 0) {
    return `Platba byla uhrazena čistě z walletu ve výši ${formatBookingAmountCents(walletAppliedCents)}.`;
  }

  if (totalAmountCents > 0) {
    return `Platba byla uhrazena přes Stripe ve výši ${formatBookingAmountCents(totalAmountCents)}.`;
  }

  return "";
}

async function safeSendMail(payload) {
  if (!isMailEnabled()) {
    return null;
  }

  try {
    return await sendMail(payload);
  } catch (error) {
    console.error("Notification mail failed:", error.message);
    return null;
  }
}

async function sendBookingCreatedNotifications(booking) {
  const bookingUrl = `${getAppUrl()}/profil`;
  await Promise.all([
    safeSendMail({
      to: booking.provider_email,
      subject: `Nová rezervace: ${booking.offer_title}`,
      text: `${booking.client_name} poslal novou rezervaci na ${booking.requested_at}. Otevři ${bookingUrl}.`
    }),
    safeSendMail({
      to: booking.client_email,
      subject: `Rezervace odeslána: ${booking.offer_title}`,
      text: `Rezervace k barberovi ${booking.provider_name} byla odeslána na ${booking.requested_at}. Přehled najdeš na ${bookingUrl}.`
    })
  ]);
}

async function sendBookingStatusNotifications(booking, statusLabel) {
  const bookingUrl = `${getAppUrl()}/profil`;
  await Promise.all([
    safeSendMail({
      to: booking.provider_email,
      subject: `Aktualizace rezervace: ${booking.offer_title}`,
      text: `Stav rezervace je nyní "${statusLabel}". Přehled najdeš na ${bookingUrl}.`
    }),
    safeSendMail({
      to: booking.client_email,
      subject: `Aktualizace rezervace: ${booking.offer_title}`,
      text: `Stav rezervace je nyní "${statusLabel}". Přehled najdeš na ${bookingUrl}.`
    })
  ]);
}

async function sendBookingPaymentRequestNotification(booking) {
  const bookingUrl = `${getAppUrl()}/profil`;
  const expiresText = booking.payment_expires_at
    ? ` Platbu dokonči do ${formatBookingDate(booking.payment_expires_at)}.`
    : "";
  const paymentBreakdownText = buildPaymentBreakdownText(booking);

  await Promise.all([
    safeSendMail({
      to: booking.client_email,
      subject: `Rezervace potvrzena, čeká na platbu: ${booking.offer_title}`,
      text: `Barber ${booking.provider_name} potvrdil termín ${formatBookingDate(booking.requested_at)}.${paymentBreakdownText ? ` ${paymentBreakdownText}` : ""}${expiresText} Dokončení platby najdeš na ${bookingUrl}. Pokud máš ve walletu kredit, v přehledu rezervace se použije automaticky.`
    }),
    safeSendMail({
      to: booking.provider_email,
      subject: `Klient čeká na platbu: ${booking.offer_title}`,
      text: `Rezervace klienta ${booking.client_name} na ${formatBookingDate(booking.requested_at)} byla potvrzena a čeká na úhradu.${paymentBreakdownText ? ` ${paymentBreakdownText}` : ""} Přehled najdeš na ${bookingUrl}.`
    })
  ]);
}

async function sendBookingPaidNotifications(booking) {
  const bookingUrl = `${getAppUrl()}/profil`;
  const paymentSourceText = buildPaidPaymentSourceText(booking);
  await Promise.all([
    safeSendMail({
      to: booking.client_email,
      subject: `Platba přijata: ${booking.offer_title}`,
      text: `Platbu za rezervaci na ${formatBookingDate(booking.requested_at)} jsme přijali.${paymentSourceText ? ` ${paymentSourceText}` : ""} Detail najdeš na ${bookingUrl}.`
    }),
    safeSendMail({
      to: booking.provider_email,
      subject: `Klient zaplatil rezervaci: ${booking.offer_title}`,
      text: `Klient ${booking.client_name} zaplatil rezervaci na ${formatBookingDate(booking.requested_at)}.${paymentSourceText ? ` ${paymentSourceText}` : ""} Detail najdeš na ${bookingUrl}.`
    })
  ]);
}

async function sendBookingPaymentExpiredNotifications(booking) {
  const bookingUrl = `${getAppUrl()}/profil`;
  const walletAppliedCents = Number(booking?.wallet_applied_cents || 0);
  const walletReturnText = walletAppliedCents > 0
    ? ` Částka ${formatBookingAmountCents(walletAppliedCents)} použitá z walletu byla klientovi automaticky vrácena.`
    : "";
  const totalText = buildPaymentBreakdownText(booking);
  await Promise.all([
    safeSendMail({
      to: booking.client_email,
      subject: `Platba rezervace vypršela: ${booking.offer_title}`,
      text: `Platba rezervace na ${formatBookingDate(booking.requested_at)} nebyla dokončena včas, takže byla rezervace zrušena.${totalText ? ` ${totalText}` : ""}${walletReturnText} Přehled najdeš na ${bookingUrl}.`
    }),
    safeSendMail({
      to: booking.provider_email,
      subject: `Rezervace vypršela bez platby: ${booking.offer_title}`,
      text: `Klient ${booking.client_name} nedokončil platbu včas, rezervace na ${formatBookingDate(booking.requested_at)} proto vypršela.${totalText ? ` ${totalText}` : ""}${walletReturnText} Přehled najdeš na ${bookingUrl}.`
    })
  ]);
}

async function sendBookingRefundNotifications(booking, options = {}) {
  const bookingUrl = `${getAppUrl()}/profil`;
  const refundMode = options.mode === "wallet" ? "wallet" : "card";
  const refundReason = String(options.refundReason || booking?.refund_reason || "").trim();
  const refundAmountCents = Number(booking?.refund_amount_cents || booking?.deposit_amount_cents || 0);
  // Kartou se vrací jen to, co na ní bylo strženo — walletová část jde zpátky do walletu.
  const walletPaidCents = Math.min(
    refundAmountCents,
    Math.max(0, Number(booking?.wallet_applied_cents || 0))
  );
  const cardRefundedCents = Math.max(0, refundAmountCents - walletPaidCents);
  const refundText = refundMode === "wallet"
    ? `Částka ${formatBookingAmountCents(refundAmountCents)} byla připsaná do walletu klienta a je připravená na další rezervaci.`
    : walletPaidCents > 0
      ? `Částka ${formatBookingAmountCents(cardRefundedCents)} byla vrácena na kartu klienta a ${formatBookingAmountCents(walletPaidCents)} zpátky do jeho walletu.`
      : `Částka ${formatBookingAmountCents(refundAmountCents)} byla vrácena na kartu klienta.`;
  const refundReasonText = refundReason ? ` Důvod refundu: ${refundReason}.` : "";
  await Promise.all([
    safeSendMail({
      to: booking.client_email,
      subject: `Platba vrácena: ${booking.offer_title}`,
      text: `Vrácení platby k rezervaci na ${formatBookingDate(booking.requested_at)} bylo zpracováno. ${refundText}${refundReasonText} Přehled najdeš na ${bookingUrl}.`
    }),
    safeSendMail({
      to: booking.provider_email,
      subject: `Rezervace refundována: ${booking.offer_title}`,
      text: `Platba klienta ${booking.client_name} za rezervaci na ${formatBookingDate(booking.requested_at)} byla refundována. ${refundText}${refundReasonText} Přehled najdeš na ${bookingUrl}.`
    })
  ]);
}

// Klient zaplatil odkaz, který už neplatil. Peníze jsme mu poslali zpátky, ale musí
// se to dozvědět dřív, než se přijde ptát, proč termín nemá.
async function sendLatePaymentRefundedNotification(booking, { amountCents, reason } = {}) {
  const bookingUrl = `${getAppUrl()}/profil`;
  const amountText = formatBookingAmountCents(amountCents);

  await safeSendMail({
    to: booking.client_email,
    subject: `Platba vrácena: ${booking.offer_title}`,
    text: `Platba ${amountText} za rezervaci na ${formatBookingDate(booking.requested_at)} dorazila, `
      + "když už termín nebyl rezervovaný, takže jsme ti částku automaticky vrátili zpátky na kartu. "
      + `Vrácení peněz trvá podle banky několik dnů. Nový termín si můžeš vybrat na ${bookingUrl}.`
  });

  console.error(
    `Pozdní platba rezervace #${booking.id} refundována (${amountText}): ${reason || "bez důvodu"}.`
  );
}

async function sendConversationMessageNotification({ conversation, recipientEmail, recipientName, senderName, messagePreview }) {
  const url = `${getAppUrl()}/profil`;
  await safeSendMail({
    to: recipientEmail,
    subject: `Nová zpráva k rezervaci: ${conversation.offer_title}`,
    text: `${senderName} poslal novou zprávu${recipientName ? ` pro ${recipientName}` : ""}: "${messagePreview}". Otevři ${url}.`
  });
}

async function sendReviewReminderNotification(booking) {
  const url = `${getAppUrl()}/profil`;
  await safeSendMail({
    to: booking.client_email,
    subject: `Jak dopadla rezervace: ${booking.offer_title}?`,
    text: `Rezervace s barberem ${booking.provider_name} byla označená jako dokončená. Přidej hodnocení v přehledu na ${url}.`
  });
}

async function sendUpcomingBookingReminder(booking, target = "client") {
  const email = target === "provider" ? booking.provider_email : booking.client_email;
  const counterpart = target === "provider" ? booking.client_name : booking.provider_name;
  const roleLabel = target === "provider" ? "klientem" : "barberem";
  const url = `${getAppUrl()}/profil`;

  return safeSendMail({
    to: email,
    subject: `Připomínka rezervace: ${booking.offer_title}`,
    text: `Připomínka: rezervace s ${roleLabel} ${counterpart} proběhne ${booking.requested_at}. Detail najdeš na ${url}.`
  });
}

module.exports = {
  buildPaidPaymentSourceText,
  buildPaymentBreakdownText,
  formatBookingAmountCents,
  formatBookingDate,
  sendBookingCreatedNotifications,
  sendBookingPaidNotifications,
  sendBookingPaymentExpiredNotifications,
  sendBookingPaymentRequestNotification,
  sendBookingRefundNotifications,
  sendBookingStatusNotifications,
  sendLatePaymentRefundedNotification,
  sendConversationMessageNotification,
  sendReviewReminderNotification,
  sendUpcomingBookingReminder
};
