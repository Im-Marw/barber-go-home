const express = require("express");
const { requireAdmin } = require("../middleware/auth");
const { isValidDatabaseId } = require("../utils/validation");
const {
  creditClientWallet,
  listWalletTransactionsByBookingId,
  listProviderVerificationRequests,
  reviewProviderVerificationRequest
} = require("../models/userModel");
const {
  getAdminMarketplaceMetrics,
  getBookingNotificationContext,
  listAdminPayments,
  refundBookingPaymentByAdmin,
  revertBookingRefund
} = require("../models/marketModel");
const { sendBookingRefundNotifications } = require("../utils/marketNotifications");
const { createBookingRefund, isStripeEnabled } = require("../utils/stripe");
const { createAdminAuditLog } = require("../models/adminAuditModel");

const router = express.Router();

function buildAdminBookingTimeline(booking, walletTransactions = []) {
  const amountCents = Number(booking?.deposit_amount_cents || 0) + Number(booking?.tip_amount_cents || 0);
  const walletAppliedCents = Number(booking?.wallet_applied_cents || 0);
  const refundAmountCents = Number(booking?.refund_amount_cents || 0);
  const timeline = [];

  if (booking?.created_at) {
    timeline.push({
      type: "booking_created",
      occurredAt: booking.created_at,
      title: "Rezervace vytvořena",
      description: `Klient ${booking.client_name || ""} vytvořil rezervaci.`
    });
  }

  if (booking?.payment_required_at) {
    timeline.push({
      type: "payment_requested",
      occurredAt: booking.payment_required_at,
      amountCents,
      title: "Vyžádána platba",
      description: walletAppliedCents > 0
        ? `Platba byla otevřena s použitím walletu ${walletAppliedCents / 100} Kč.`
        : "Po potvrzení rezervace čekáme na úhradu klienta."
    });
  }

  walletTransactions.forEach((transaction) => {
    const isCredit = transaction.direction === "credit";
    const title = isCredit ? "Wallet credit" : "Wallet debit";
    const description = transaction.note
      || transaction.reason
      || (isCredit ? "Připsání do walletu." : "Použití walletu na rezervaci.");

    timeline.push({
      type: isCredit ? "wallet_credit" : "wallet_debit",
      occurredAt: transaction.created_at,
      amountCents: Number(transaction.amount_cents || 0),
      direction: transaction.direction,
      title,
      description
    });
  });

  if (booking?.paid_at) {
    timeline.push({
      type: "booking_paid",
      occurredAt: booking.paid_at,
      amountCents,
      title: "Rezervace zaplacena",
      description: booking.stripe_payment_intent_id
        ? "Stripe platba byla úspěšně dokončena."
        : "Rezervace byla uhrazena čistě z walletu."
    });
  }

  if (booking?.payment_status === "failed" && booking?.payment_expires_at) {
    timeline.push({
      type: "payment_failed",
      occurredAt: booking.payment_expires_at,
      amountCents,
      title: "Platba vypršela",
      description: "Platební okno se uzavřelo bez dokončené úhrady."
    });
  }

  if (booking?.refunded_at) {
    timeline.push({
      type: "booking_refunded",
      occurredAt: booking.refunded_at,
      amountCents: refundAmountCents,
      title: "Refund zpracován",
      description: `${booking.refund_mode === "wallet"
        ? "Částka byla vrácena do walletu klienta."
        : walletAppliedCents > 0
          ? `Na kartu se vrátilo ${(refundAmountCents - walletAppliedCents) / 100} Kč, ${walletAppliedCents / 100} Kč zpátky do walletu.`
          : "Částka byla vrácena na kartu klienta."}${booking.refund_reason ? ` Důvod: ${booking.refund_reason}` : ""}`
    });
  }

  return timeline
    .filter((item) => item.occurredAt)
    .sort((a, b) => new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime());
}

router.get("/api/admin/metrics", requireAdmin, async (req, res) => {
  try {
    const metrics = await getAdminMarketplaceMetrics();
    return res.json({ metrics });
  } catch (error) {
    return res.status(500).json({
      message: "Nepodařilo se načíst admin metriky."
    });
  }
});

router.get("/api/admin/provider-verifications", requireAdmin, async (req, res) => {
  try {
    const requests = await listProviderVerificationRequests();
    return res.json({ requests });
  } catch (error) {
    return res.status(500).json({
      message: "Nepodařilo se načíst žádosti o ověření."
    });
  }
});

router.get("/api/admin/payments", requireAdmin, async (req, res) => {
  try {
    const payments = await listAdminPayments();
    return res.json({ payments });
  } catch (error) {
    return res.status(500).json({
      message: "Nepodařilo se načíst platby."
    });
  }
});

router.get("/api/admin/bookings/:bookingId/timeline", requireAdmin, async (req, res) => {
  const bookingId = Number(req.params.bookingId);

  if (!isValidDatabaseId(bookingId)) {
    return res.status(400).json({
      message: "Rezervace není platná."
    });
  }

  try {
    const booking = await getBookingNotificationContext(bookingId);

    if (!booking) {
      return res.status(404).json({
        message: "Rezervace nebyla nalezena."
      });
    }

    const walletTransactions = await listWalletTransactionsByBookingId(bookingId);
    const timeline = buildAdminBookingTimeline(booking, walletTransactions);

    return res.json({
      booking: {
        id: booking.id,
        offerTitle: booking.offer_title,
        clientName: booking.client_name,
        providerName: booking.provider_name,
        paymentStatus: booking.payment_status,
        depositAmountCents: Number(booking.deposit_amount_cents || 0),
        walletAppliedCents: Number(booking.wallet_applied_cents || 0),
        refundAmountCents: Number(booking.refund_amount_cents || 0),
        refundMode: booking.refund_mode || "",
        refundReason: booking.refund_reason || ""
      },
      timeline
    });
  } catch (error) {
    return res.status(500).json({
      message: "Timeline rezervace se nepodařilo načíst."
    });
  }
});

router.post("/api/admin/bookings/:bookingId/refund", requireAdmin, async (req, res) => {
  const bookingId = Number(req.params.bookingId);
  const mode = String(req.body.mode || "").trim();
  const refundReason = String(req.body.refundReason || "").trim();

  if (!isValidDatabaseId(bookingId) || !["card", "wallet"].includes(mode) || !refundReason) {
    return res.status(400).json({
      message: "Refund potřebuje platný režim i důvod."
    });
  }

  let claimed = null;
  let walletCredited = false;

  try {
    const booking = await getBookingNotificationContext(bookingId);

    if (!booking || booking.payment_status !== "paid") {
      return res.status(404).json({
        message: "Zaplacená rezervace nebyla nalezena."
      });
    }

    // Klient mohl část zaplatit walletem — na kartu se dá vrátit jen to, co na ní
    // opravdu bylo strženo, zbytek musí zpátky do walletu. Dýško šlo vždycky kartou,
    // takže se vrací spolu se službou.
    const serviceAmountCents = Math.max(0, Number(booking.deposit_amount_cents || 0));
    const tipAmountCents = Math.max(0, Number(booking.tip_amount_cents || 0));
    const totalAmountCents = serviceAmountCents + tipAmountCents;
    const walletPaidCents = Math.min(serviceAmountCents, Math.max(0, Number(booking.wallet_applied_cents || 0)));
    const cardPaidCents = Math.max(0, totalAmountCents - walletPaidCents);

    if (totalAmountCents <= 0) {
      return res.status(400).json({
        message: "U téhle rezervace není co refundovat."
      });
    }

    if (mode === "card") {
      if (cardPaidCents <= 0) {
        return res.status(400).json({
          message: "Kartou se nic neplatilo, použij refund do walletu."
        });
      }

      if (!booking.stripe_payment_intent_id || !isStripeEnabled()) {
        return res.status(400).json({
          message: "Refund teď nejde provést přes Stripe."
        });
      }
    }

    // Stav překlopíme dřív, než sáhneme na peníze — dva souběžné požadavky
    // tak nemůžou refundovat dvakrát.
    claimed = await refundBookingPaymentByAdmin({
      bookingId,
      refundAmountCents: totalAmountCents,
      stripePaymentIntentId: booking.stripe_payment_intent_id,
      refundMode: mode,
      refundReason
    });

    if (!claimed) {
      return res.status(409).json({
        message: "Rezervace už mezitím refundovaná byla."
      });
    }

    if (mode === "card") {
      try {
        await createBookingRefund({
          paymentIntentId: booking.stripe_payment_intent_id,
          amountCents: cardPaidCents,
          idempotencyKey: `booking-refund-${bookingId}`
        });
      } catch (stripeError) {
        await revertBookingRefund(bookingId);
        console.error("Stripe refund failed:", stripeError);
        return res.status(502).json({
          message: "Platební brána refund odmítla. Nic jsme nestrhli, zkus to znovu."
        });
      }

      if (walletPaidCents > 0) {
        await creditClientWallet({
          clientUserId: booking.client_user_id,
          bookingId,
          amountCents: walletPaidCents,
          reason: "refund_wallet",
          note: `Vrácení walletové části rezervace #${bookingId}: ${refundReason}`
        });
        walletCredited = true;
      }
    } else {
      await creditClientWallet({
        clientUserId: booking.client_user_id,
        bookingId,
        amountCents: totalAmountCents,
        reason: "refund_wallet",
        note: `Refund rezervace #${bookingId} do walletu: ${refundReason}`
      });
      walletCredited = true;
    }

    await createAdminAuditLog({
      adminUserId: req.user.id,
      adminEmail: req.user.email,
      actionType: "booking_refund",
      targetType: "booking",
      targetId: bookingId,
      metadata: {
        mode,
        refundReason,
        amountCents: totalAmountCents,
        cardRefundedCents: mode === "card" ? cardPaidCents : 0,
        walletCreditedCents: mode === "card" ? walletPaidCents : totalAmountCents,
        serviceAmountCents,
        tipAmountCents,
        clientUserId: booking.client_user_id,
        providerUserId: booking.provider_user_id
      }
    });

    const context = await getBookingNotificationContext(bookingId);
    if (context) {
      sendBookingRefundNotifications(context, { mode, refundReason }).catch(() => {});
    }

    return res.json({
      message: mode === "wallet"
        ? "Částka byla připsána do walletu klienta."
        : walletPaidCents > 0
          ? "Kartou zaplacená část byla vrácena na kartu, zbytek zpátky do walletu."
          : "Refund byl odeslán na kartu.",
      booking: claimed
    });
  } catch (error) {
    // Když peníze ještě neodešly, vracíme rezervaci zpátky do 'paid', ať jde refund zopakovat.
    if (claimed && !walletCredited) {
      try {
        await revertBookingRefund(bookingId);
      } catch (revertError) {
        console.error("Revert of claimed refund failed:", revertError);
      }
    }

    console.error("Admin refund failed:", error);
    return res.status(500).json({
      message: claimed && walletCredited
        ? "Refund proběhl, ale dokončení selhalo. Zkontroluj wallet klienta ručně."
        : "Refund se nepodařilo zpracovat."
    });
  }
});

router.patch("/api/admin/provider-verifications/:userId", requireAdmin, async (req, res) => {
  const userId = Number(req.params.userId);
  const status = String(req.body.status || "").trim();
  const rejectionReason = String(req.body.rejectionReason || "").trim();

  if (!isValidDatabaseId(userId) || !["approved", "rejected"].includes(status)) {
    return res.status(400).json({
      message: "Neplatná změna stavu ověření."
    });
  }

  if (status === "rejected" && !rejectionReason) {
    return res.status(400).json({
      message: "Při zamítnutí vyplň důvod."
    });
  }

  try {
    const profile = await reviewProviderVerificationRequest({
      userId,
      status,
      rejectionReason: status === "rejected" ? rejectionReason : "",
      reviewedByEmail: req.user.email
    });

    if (!profile) {
      return res.status(404).json({
        message: "Žádost o ověření nebyla nalezena."
      });
    }

    await createAdminAuditLog({
      adminUserId: req.user.id,
      adminEmail: req.user.email,
      actionType: "provider_verification_review",
      targetType: "provider_profile",
      targetId: userId,
      metadata: {
        status,
        rejectionReason: status === "rejected" ? rejectionReason : ""
      }
    });

    return res.json({
      message: status === "approved" ? "Barber byl schválen." : "Žádost byla zamítnuta.",
      profile
    });
  } catch (error) {
    return res.status(500).json({
      message: "Nepodařilo se upravit stav žádosti."
    });
  }
});

module.exports = router;
