const express = require("express");
const crypto = require("crypto");
const {
  cancelBookingByClient,
  createBookingIssueReport,
  createConversationMessage,
  deleteBookingByIdForClient,
  createOffer,
  createRequest,
  createRequestResponse,
  createReview,
  deleteOffer,
  deleteRequest,
  ensureConversationForBooking,
  ensureConversationForRequestResponse,
  favoriteProviderForUser,
  findBookingByIdForClient,
  findOfferById,
  findProviderOfferForRequestResponse,
  findRequestById,
  findProviderDetailByUserId,
  getBookingNotificationContext,
  getProviderOfferStats,
  createBookingIfFree,
  findCompletedBookingForReview,
  hasCompletedBooking,
  hasClientProviderBookingAccess,
  isOfferSavedByUser,
  isProviderFavoritedByUser,
  listBookingsByClient,
  listBookingsByProvider,
  listConversationsByUser,
  listFavoriteProvidersByUser,
  listLeaderboardBarbers,
  listOffers,
  listPublicOffersByProvider,
  listOffersByUser,
  listMessagesForConversation,
  listOfferBookingSlots,
  listSavedOffersByUser,
  markBookingPaidByCheckoutSession,
  markBookingPaidByWallet,
  clearBookingWalletApplication,
  replaceProviderAvailability,
  replaceProviderBlockedRanges,
  updateBookingPaymentSession,
  updateBookingPaymentStatusByProvider,
  listRequests,
  listRequestsByUser,
  listReviewsForOffer,
  listReviewsForProvider,
  listPopularSearchQueries,
  listRequestResponses,
  markConversationRead,
  markBookingCompletedByClient,
  markBookingCompletedByProvider,
  markBookingReminderSent,
  recordOfferView,
  recordRequestView,
  recordSearchQuery,
  replaceOfferMedia,
  searchPublicOffers,
  searchPublicRequests,
  saveOfferForUser,
  unfavoriteProviderForUser,
  unsaveOfferForUser,
  updateOffer,
  updateRequest,
  updateBookingStatus
} = require("../models/marketModel");
const {
  clearUserPhoneVerification,
  restoreClientWalletBalance,
  consumeClientWalletBalance,
  upsertProviderProfile,
  upsertClientProfile,
  findClientProfileByUserId,
  listClientWalletTransactions,
  submitProviderVerificationRequest
} = require("../models/userModel");
const { requireUser, requireVerifiedUser } = require("../middleware/auth");
const { createRateLimitMiddleware } = require("../middleware/rateLimit");
const {
  saveConversationImageFromDataUrl,
  saveOfferMediaFromDataUrl,
  saveProfilePhotoFromDataUrl,
  saveVerificationDocumentFromDataUrl,
  saveVerificationIntroVideoFromDataUrl
} = require("../utils/uploads");
const {
  OFFER_PRICE_LIMITS,
  SERVICE_DURATION_LIMITS,
  SLOT_DURATION_LIMITS,
  isValidDatabaseId,
  isValidIco,
  isValidPhone,
  isValidUploadedPhotoPath,
  isWithinRange,
  normalizePhone
} = require("../utils/validation");
const { geocodeCityCoordinates } = require("../utils/geocoding");
const {
  calculateBookingDepositAmount,
  createBookingCheckoutSession,
  expireCheckoutSession,
  retrieveCheckoutSession,
  getBookingPaymentExpirationMinutes,
  isStripeEnabled
} = require("../utils/stripe");
const { buildBookingPaymentBreakdown, isValidTipAmount } = require("../utils/walletPayments");
const {
  sendBookingCreatedNotifications,
  sendBookingPaidNotifications,
  sendBookingPaymentRequestNotification,
  sendBookingStatusNotifications,
  sendConversationMessageNotification,
  sendReviewReminderNotification
} = require("../utils/marketNotifications");

const router = express.Router();
const bookingWriteRateLimit = createRateLimitMiddleware({
  keyPrefix: "booking-write",
  windowMs: 10 * 60 * 1000,
  maxRequests: 20,
  message: "Akcí kolem rezervací je teď příliš mnoho. Zkus to prosím znovu za chvíli."
});
const conversationWriteRateLimit = createRateLimitMiddleware({
  keyPrefix: "conversation-write",
  windowMs: 5 * 60 * 1000,
  maxRequests: 40,
  message: "Posíláš příliš mnoho zpráv nebo konverzačních akcí. Zkus to prosím za chvíli."
});
const leaderboardDemoTemplates = [
  { name: "Adam Fade", city: "Praha", service_area: "Praha", total_cuts: 128, total_offers: 5 },
  { name: "Marek Razor", city: "Brno", service_area: "Jižní Morava", total_cuts: 96, total_offers: 4 },
  { name: "Tomi Blend", city: "Ostrava", service_area: "Morava", total_cuts: 84, total_offers: 3 },
  { name: "Filip Sharp", city: "Plzeň", service_area: "Západní Čechy", total_cuts: 72, total_offers: 3 },
  { name: "David Lineup", city: "Liberec", service_area: "Severní Čechy", total_cuts: 61, total_offers: 2 },
  { name: "Lukáš Trim", city: "Olomouc", service_area: "Haná", total_cuts: 54, total_offers: 2 },
  { name: "Niko Cut", city: "Hradec Králové", service_area: "Východní Čechy", total_cuts: 47, total_offers: 1 },
  { name: "Samuel Beard", city: "České Budějovice", service_area: "Jižní Čechy", total_cuts: 39, total_offers: 1 },
  { name: "Patrik Blade", city: "Pardubice", service_area: "Východní Čechy", total_cuts: 34, total_offers: 1 },
  { name: "Dominik Fade", city: "Zlín", service_area: "Zlínsko", total_cuts: 29, total_offers: 1 }
];

function isDatabaseUnavailable(error) {
  const message = String(error?.message || "");
  return [
    "ECONNREFUSED",
    "connect ECONNREFUSED",
    "the database system is starting up",
    "terminating connection",
    "Connection terminated unexpectedly"
  ].some((fragment) => message.includes(fragment));
}

function getLeaderboardDemoTier(totalCuts, isKing = false) {
  if (isKing) {
    return "KING";
  }

  if (Number(totalCuts || 0) >= 500) {
    return "Master Barber";
  }

  if (Number(totalCuts || 0) >= 100) {
    return "Senior Barber";
  }

  return "Barber";
}

function buildLeaderboardDemoProvider(providerUserId) {
  const match = /^demo-(\d+)$/i.exec(String(providerUserId || "").trim());

  if (!match) {
    return null;
  }

  const rank = Number(match[1]);

  if (!Number.isFinite(rank) || rank < 1) {
    return null;
  }

  const template = leaderboardDemoTemplates[(rank - 1) % leaderboardDemoTemplates.length];
  const isKing = rank === 1;

  return {
    user_id: `demo-${rank}`,
    name: template.name,
    email: null,
    email_verified_at: null,
    phone: null,
    profile_photo_url: null,
    bio: `${template.name} je ukázkový barber profil pro leaderboard. Veřejný profil je připravený stejně jako u reálných barberů.`,
    city: template.city,
    latitude: null,
    longitude: null,
    travel_km: 20 + (rank - 1) * 5,
    service_area: template.service_area,
    average_rating: "4.70",
    review_count: Math.max(3, 18 - rank),
    credits_balance: "0.00",
    credits_total_earned: "0.00",
    verification_status: "approved",
    verification_method: null,
    phone_verified_at: null,
    company_id_number: null,
    verification_document_url: null,
    verification_intro_video_url: null,
    verification_intro_video_mime_type: null,
    verification_note: null,
    verification_rejection_reason: null,
    verification_requested_at: null,
    verification_reviewed_at: null,
    verification_reviewed_by_email: null,
    cancellation_policy: "Rezervace a kontakt budou dostupné po nasazení živé nabídky tohoto barbera.",
    accepts_phone_contact: false,
    accepts_email_contact: false,
    slot_duration_minutes: 60,
    buffer_minutes: 0,
    minimum_notice_hours: 2,
    email_verified: true,
    total_cuts: template.total_cuts,
    total_offers: template.total_offers,
    barber_tier_label: getLeaderboardDemoTier(template.total_cuts, isKing),
    is_demo: true,
    offers: [],
    reviews: [],
    weekly_availability: [],
    blocked_ranges: [],
    author_email: null
  };
}

function sanitizeProviderContact(provider, canViewContact = false) {
  if (!provider) {
    return provider;
  }

  if (canViewContact) {
    return provider;
  }

  return {
    ...provider,
    phone: null,
    email: null,
    author_email: null,
    offers: Array.isArray(provider.offers)
      ? provider.offers.map((offer) => sanitizeOfferContact(offer, false))
      : provider.offers
  };
}

function sanitizeOfferContact(offer, canViewContact = false) {
  if (!offer) {
    return offer;
  }

  if (canViewContact) {
    return offer;
  }

  return {
    ...offer,
    phone: null,
    author_email: null
  };
}

async function clearPhoneVerificationIfChanged(req, nextPhoneNormalized) {
  const currentVerified = req.user?.phone_verified_number || "";
  const safeNext = String(nextPhoneNormalized || "");

  if (!currentVerified) {
    return;
  }

  if (!safeNext || currentVerified !== safeNext) {
    await clearUserPhoneVerification(req.user.id);
  }
}

function getBookingStatusLabel(status) {
  if (status === "confirmed") {
    return "potvrzena";
  }

  if (status === "cancelled") {
    return "zrušena";
  }

  if (status === "completed") {
    return "dokončena";
  }

  return "čeká na potvrzení";
}

function addMinutes(dateValue, minutes) {
  return new Date(new Date(dateValue).getTime() + (minutes * 60 * 1000));
}

async function releaseBookingWalletIfNeeded(booking, reason, note) {
  const walletAppliedCents = Number(booking?.wallet_applied_cents || 0);

  if (!booking || walletAppliedCents <= 0) {
    return booking;
  }

  await restoreClientWalletBalance({
    clientUserId: booking.client_user_id,
    bookingId: booking.id,
    amountCents: walletAppliedCents,
    reason,
    note
  });

  return clearBookingWalletApplication({
    bookingId: booking.id,
    clientUserId: booking.client_user_id
  });
}

function formatIcsDate(dateValue) {
  const date = new Date(dateValue);
  const pad = (value) => String(value).padStart(2, "0");

  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
}

function escapeIcsText(value) {
  return String(value || "")
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function parsePriceInput(value) {
  const raw = String(value || "").trim();

  if (!raw) {
    return {
      price: "",
      numericPrice: null
    };
  }

  const normalized = raw
    .replace(/\s+/g, "")
    .replace(/,/g, ".")
    .replace(/k[cč]/gi, "");

  // Dřív se tady odmazalo všechno kromě číslic, takže "-500" tiše prošlo jako 500
  // a "1e5" jako 15. Radši takový vstup odmítneme, než abychom uživateli změnili číslo.
  if (!/^\d+(\.\d+)?$/.test(normalized)) {
    return {
      price: raw,
      numericPrice: NaN
    };
  }

  const numericPrice = Number(normalized);

  return {
    price: Number.isFinite(numericPrice) ? normalized : raw,
    numericPrice
  };
}

function validateAvailableAt(value) {
  const raw = String(value || "").trim();

  if (!raw) {
    return {
      ok: true,
      normalized: null
    };
  }

  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    return {
      ok: false,
      message: "Termín nabídky není ve správném formátu."
    };
  }

  // Surový řetězec z formuláře ("2026-09-14T09:00") je bez zóny. Normalizujeme ho
  // na konkrétní okamžik stejně, jako to dělá rezervace — jinak by v databázi ležely
  // dvě různé konvence vedle sebe.
  return {
    ok: true,
    normalized: parsed.toISOString()
  };
}

async function normalizeOfferMediaPayload(items = []) {
  if (!Array.isArray(items)) {
    throw new Error("Média nabídky mají neplatný formát.");
  }

  if (items.length > 6) {
    throw new Error("K nabídce můžeš přidat maximálně 6 souborů.");
  }

  const normalized = [];

  for (const rawItem of items) {
    if (!rawItem || typeof rawItem !== "object") {
      throw new Error("Média nabídky mají neplatný formát.");
    }

    if (rawItem.dataUrl) {
      const saved = await saveOfferMediaFromDataUrl(String(rawItem.dataUrl));
      normalized.push({
        media_type: saved.mediaType,
        file_url: saved.url,
        mime_type: saved.mimeType
      });
      continue;
    }

    const fileUrl = String(rawItem.fileUrl || "").trim();
    const mediaType = String(rawItem.mediaType || "").trim();
    const mimeType = String(rawItem.mimeType || "").trim();

    if (!fileUrl.startsWith("/uploads/offer-media/")) {
      throw new Error("Neplatné uložené médium nabídky.");
    }

    if (!["image", "video"].includes(mediaType)) {
      throw new Error("Neplatný typ média nabídky.");
    }

    normalized.push({
      media_type: mediaType,
      file_url: fileUrl,
      mime_type: mimeType || null
    });
  }

  const videoCount = normalized.filter((item) => item.media_type === "video").length;

  if (videoCount > 1) {
    throw new Error("K nabídce můžeš přidat maximálně jedno video.");
  }

  return normalized;
}

router.get("/api/popular-searches", async (req, res) => {
  try {
    const searches = await listPopularSearchQueries(5);
    return res.json({ searches });
  } catch (_) {
    return res.json({ searches: [] });
  }
});

router.get("/api/public-market", async (req, res) => {
  try {
    const filters = Object.fromEntries(Object.entries(req.query || {}));
    const rawQuery = String(filters.query || "").trim();
    if (rawQuery.length >= 2) {
      recordSearchQuery(rawQuery).catch(() => {});
    }

    const requests = await searchPublicRequests(filters);
    const offers = await searchPublicOffers(filters);

    return res.json({
      requests,
      offers: offers.map((offer) => sanitizeOfferContact(offer, false))
    });
  } catch (error) {
    console.error("Public market load failed:", error);

    // Prázdný výsledek vracíme jen když je nedostupná databáze — to je stav, ze kterého
    // se aplikace sama zotaví. Dřív se tak polykala každá chyba mimo produkci, takže
    // rozbitý dotaz vypadal jako "nic nenalezeno" a nikdo si ho nevšiml.
    if (isDatabaseUnavailable(error)) {
      return res.json({
        requests: [],
        offers: [],
        degraded: true
      });
    }

    return res.status(500).json({
      message: "Nepodařilo se načíst veřejná data marketplace."
    });
  }
});

router.get("/api/leaderboard", async (req, res) => {
  try {
    const leaders = await listLeaderboardBarbers(req.query.limit || 20);
    return res.json({ leaders });
  } catch (error) {
    return res.status(500).json({
      message: "Nepodařilo se načíst leaderboard barberů."
    });
  }
});

function getViewerFingerprint(req) {
  if (req.sessionID) return req.sessionID;
  // Fallback: hash of IP + User-Agent (never stored raw)
  const raw = `${req.ip || ""}|${req.headers["user-agent"] || ""}`;
  return "fp:" + crypto.createHash("sha256").update(raw).digest("hex").slice(0, 32);
}

router.get("/api/offers/:offerId", async (req, res) => {
  try {
    const offerId = Number(req.params.offerId);

    if (!isValidDatabaseId(offerId)) {
      return res.status(404).json({
        message: "Nabídka nebyla nalezena."
      });
    }

    const offer = await findOfferById(offerId);

    if (!offer) {
      return res.status(404).json({
        message: "Nabídka nebyla nalezena."
      });
    }

    if (req.query.track === "1" && req.user?.id !== offer.user_id) {
      await recordOfferView({
        offerId: offer.id,
        viewerUserId: req.user?.id || null,
        sessionId: getViewerFingerprint(req)
      });
    }

    const reviews = await listReviewsForOffer(offer.id);
    const providerOffers = await listPublicOffersByProvider(offer.user_id, {
      excludeOfferId: offer.id,
      limit: 6
    });
    const canViewContact = req.user?.id === offer.user_id
      || req.user?.is_admin
      || await hasClientProviderBookingAccess({
        providerUserId: offer.user_id,
        clientUserId: req.user?.id
      });

    // Check if current user has a completed booking with this provider
    let canReviewProvider = false;
    if (req.user?.id && req.user?.id !== offer.user_id) {
      canReviewProvider = await hasCompletedBooking({
        providerUserId: offer.user_id,
        clientUserId: req.user.id,
        offerId: offer.id
      });
    }

    const savedByCurrentUser = req.user?.id
      ? await isOfferSavedByUser({
        userId: req.user.id,
        offerId
      })
      : false;

    return res.json({
      offer: sanitizeOfferContact(offer, canViewContact),
      reviews,
      providerOffers: providerOffers.map((item) => sanitizeOfferContact(item, canViewContact)),
      canReviewProvider,
      savedByCurrentUser
    });
  } catch (error) {
    return res.status(500).json({
      message: "Nepodařilo se načíst detail nabídky."
    });
  }
});

router.get("/api/offers/:offerId/slots", async (req, res) => {
  const offerId = Number(req.params.offerId);
  const days = Number(req.query.days || 14);
  const fromDate = String(req.query.fromDate || "").trim();

  if (!isValidDatabaseId(offerId)) {
    return res.status(400).json({
      message: "Nabídka není platná."
    });
  }

  try {
    const payload = await listOfferBookingSlots({
      offerId,
      fromDate: fromDate || null,
      days
    });

    if (!payload) {
      return res.status(404).json({
        message: "Nabídka nebyla nalezena."
      });
    }

    return res.json(payload);
  } catch (error) {
    return res.status(500).json({
      message: "Sloty rezervace se nepodařilo načíst."
    });
  }
});

router.get("/api/requests/:requestId", async (req, res) => {
  try {
    const requestItem = await findRequestById(Number(req.params.requestId));

    if (!requestItem) {
      return res.status(404).json({
        message: "Poptávka nebyla nalezena."
      });
    }

    if (req.query.track === "1" && req.user?.id !== requestItem.user_id) {
      await recordRequestView({
        requestId: requestItem.id,
        viewerUserId: req.user?.id || null,
        sessionId: getViewerFingerprint(req)
      });
    }

    const responses = await listRequestResponses(
      requestItem.id,
      req.user?.id || null,
      req.user?.id === requestItem.user_id
    );

    return res.json({
      request: requestItem,
      responses
    });
  } catch (error) {
    return res.status(500).json({
      message: "Nepodařilo se načíst detail poptávky."
    });
  }
});

router.post("/api/requests/:requestId/respond", requireVerifiedUser, async (req, res) => {
  if (req.user.role !== "nabizejici") {
    return res.status(403).json({
      message: "Na poptávku může odpovídat jen Barber."
    });
  }

  const requestId = Number(req.params.requestId);
  const offerId = Number(req.body.offerId);
  const message = (req.body.message || "").trim();

  if (!isValidDatabaseId(requestId) || !isValidDatabaseId(offerId)) {
    return res.status(400).json({
      message: "Vyber poptávku a nabídku, kterou chceš poslat."
    });
  }

  try {
    const requestItem = await findRequestById(requestId);

    if (!requestItem) {
      return res.status(404).json({
        message: "Poptávka nebyla nalezena."
      });
    }

    if (requestItem.user_id === req.user.id) {
      return res.status(400).json({
        message: "Na vlastní poptávku nemůžeš poslat nabídku."
      });
    }

    const offer = await findProviderOfferForRequestResponse({
      offerId,
      providerUserId: req.user.id
    });

    if (!offer) {
      return res.status(400).json({
        message: "Vybraná nabídka ti nepatří nebo neexistuje."
      });
    }

    const response = await createRequestResponse({
      requestId,
      offerId,
      providerUserId: req.user.id,
      message
    });

    return res.status(201).json({
      message: "Nabídka byla odeslána na poptávku.",
      response
    });
  } catch (error) {
    const duplicateResponse =
      error?.code === "23505" ||
      String(error?.message || "").toLowerCase().includes("unique");

    if (duplicateResponse) {
      return res.status(409).json({
        message: "Tuhle nabídku už jsi na tuto poptávku poslal."
      });
    }

    return res.status(500).json({
      message: "Odpověď na poptávku se nepodařilo uložit."
    });
  }
});

router.get("/api/provider-details/:providerUserId", async (req, res) => {
  try {
    const demoProvider = buildLeaderboardDemoProvider(req.params.providerUserId);

    if (demoProvider) {
      return res.json({
        provider: demoProvider,
        favoritedByCurrentUser: false
      });
    }

    const providerUserId = Number(req.params.providerUserId);

    if (!isValidDatabaseId(providerUserId)) {
      return res.status(404).json({
        message: "Barber nebyl nalezen."
      });
    }


    if (!Number.isFinite(providerUserId)) {
      return res.status(404).json({
        message: "Profil Barbera nebyl nalezen."
      });
    }

    const provider = await findProviderDetailByUserId(providerUserId);

    if (!provider) {
      return res.status(404).json({
        message: "Profil Barbera nebyl nalezen."
      });
    }

    const canViewContact = req.user?.id === provider.user_id
      || req.user?.is_admin
      || await hasClientProviderBookingAccess({
        providerUserId: provider.user_id,
        clientUserId: req.user?.id
      });

    return res.json({
      provider: sanitizeProviderContact(provider, canViewContact),
      favoritedByCurrentUser: req.user?.id
        ? await isProviderFavoritedByUser({
          userId: req.user.id,
          providerUserId
        })
        : false
    });
  } catch (error) {
    return res.status(500).json({
      message: "Nepodařilo se načíst detail Barbera."
    });
  }
});

router.get("/api/provider-stats", requireVerifiedUser, async (req, res) => {
  if (req.user.role !== "nabizejici") {
    return res.status(403).json({ message: "Jen pro Barber účet." });
  }

  try {
    const days = req.query.days;
    const stats = await getProviderOfferStats(req.user.id, days);
    return res.json({ providerStats: stats });
  } catch (error) {
    return res.status(500).json({ message: "Nepodařilo se načíst statistiky." });
  }
});

router.get("/api/market", requireVerifiedUser, async (req, res) => {
  try {
    const [requests, offers, myRequests, myOffers, myProviderDetail, myReviews, providerBookings, clientBookings, providerStats, clientProfile, clientWalletTransactions, favoriteProviders, savedOffers] =
      await Promise.all([
        listRequests(),
        listOffers(),
        listRequestsByUser(req.user.id),
        listOffersByUser(req.user.id),
        req.user.role === "nabizejici"
          ? findProviderDetailByUserId(req.user.id, { includeUnapproved: true })
          : Promise.resolve(null),
        req.user.role === "nabizejici" ? listReviewsForProvider(req.user.id) : Promise.resolve([]),
        req.user.role === "nabizejici" ? listBookingsByProvider(req.user.id) : Promise.resolve([]),
        req.user.role === "poptavajici" ? listBookingsByClient(req.user.id) : Promise.resolve([]),
        req.user.role === "nabizejici" ? getProviderOfferStats(req.user.id, 30) : Promise.resolve(null),
        req.user.role === "poptavajici" ? findClientProfileByUserId(req.user.id) : Promise.resolve(null),
        req.user.role === "poptavajici" ? listClientWalletTransactions(req.user.id, 25) : Promise.resolve([]),
        req.user.role === "poptavajici" ? listFavoriteProvidersByUser(req.user.id) : Promise.resolve([]),
        req.user.role === "poptavajici" ? listSavedOffersByUser(req.user.id) : Promise.resolve([])
      ]);

    const unreadConversations = await listConversationsByUser(req.user.id);
    const unreadConversationList = unreadConversations.filter((item) => Number(item.unread_count || 0) > 0);
    const pendingBookings = req.user.role === "nabizejici"
      ? (providerBookings || []).filter((booking) => booking.status === "pending")
      : (clientBookings || []).filter((booking) => booking.status === "pending");
    const newReviews = req.user.role === "nabizejici"
      ? (myReviews || []).slice().sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      : [];

    return res.json({
      requests,
      offers,
      myRequests,
      myOffers,
      profile: myProviderDetail,
      clientProfile,
      clientWalletTransactions,
      myReviews,
      providerBookings,
      clientBookings,
      providerStats,
      favoriteProviders,
      savedOffers,
      unreadConversations: unreadConversationList,
      unreadConversationCount: unreadConversationList.length,
      pendingBookings,
      pendingBookingsCount: pendingBookings.length,
      newReviews,
      newReviewsCount: newReviews.length
    });
  } catch (error) {
    return res.status(500).json({
      message: "Nepodařilo se načíst data marketplace."
    });
  }
});

router.post("/api/offers/:offerId/save", requireVerifiedUser, async (req, res) => {
  if (req.user.role !== "poptavajici") {
    return res.status(403).json({
      message: "Ukládat nabídky může jen klient."
    });
  }

  const offerId = Number(req.params.offerId);

  if (!isValidDatabaseId(offerId)) {
    return res.status(400).json({
      message: "Nabídka není platná."
    });
  }

  try {
    const offer = await findOfferById(offerId);

    if (!offer) {
      return res.status(404).json({
        message: "Nabídka nebyla nalezena."
      });
    }

    await saveOfferForUser({
      userId: req.user.id,
      offerId
    });

    return res.json({
      message: "Nabídka byla uložená."
    });
  } catch (error) {
    return res.status(500).json({
      message: "Nabídku se nepodařilo uložit."
    });
  }
});

router.delete("/api/offers/:offerId/save", requireVerifiedUser, async (req, res) => {
  if (req.user.role !== "poptavajici") {
    return res.status(403).json({
      message: "Spravovat uložené nabídky může jen klient."
    });
  }

  const offerId = Number(req.params.offerId);

  if (!isValidDatabaseId(offerId)) {
    return res.status(400).json({
      message: "Nabídka není platná."
    });
  }

  try {
    await unsaveOfferForUser({
      userId: req.user.id,
      offerId
    });

    return res.json({
      message: "Nabídka byla odebrána z uložených."
    });
  } catch (error) {
    return res.status(500).json({
      message: "Nabídku se nepodařilo odebrat z uložených."
    });
  }
});

router.post("/api/providers/:providerUserId/favorite", requireVerifiedUser, async (req, res) => {
  if (req.user.role !== "poptavajici") {
    return res.status(403).json({
      message: "Oblíbené barbary může spravovat jen klient."
    });
  }

  const providerUserId = Number(req.params.providerUserId);

  if (!isValidDatabaseId(providerUserId)) {
    return res.status(400).json({
      message: "Barber není platný."
    });
  }

  try {
    const provider = await findProviderDetailByUserId(providerUserId);

    if (!provider) {
      return res.status(404).json({
        message: "Profil Barbera nebyl nalezen."
      });
    }

    await favoriteProviderForUser({
      userId: req.user.id,
      providerUserId
    });

    return res.json({
      message: "Barber byl přidaný do oblíbených."
    });
  } catch (error) {
    return res.status(500).json({
      message: "Barbera se nepodařilo přidat do oblíbených."
    });
  }
});

router.delete("/api/providers/:providerUserId/favorite", requireVerifiedUser, async (req, res) => {
  if (req.user.role !== "poptavajici") {
    return res.status(403).json({
      message: "Oblíbené barbary může spravovat jen klient."
    });
  }

  const providerUserId = Number(req.params.providerUserId);

  if (!isValidDatabaseId(providerUserId)) {
    return res.status(400).json({
      message: "Barber není platný."
    });
  }

  try {
    await unfavoriteProviderForUser({
      userId: req.user.id,
      providerUserId
    });

    return res.json({
      message: "Barber byl odebraný z oblíbených."
    });
  } catch (error) {
    return res.status(500).json({
      message: "Barbera se nepodařilo odebrat z oblíbených."
    });
  }
});

router.put("/api/profile", requireVerifiedUser, async (req, res) => {
  if (req.user.role !== "nabizejici") {
    return res.status(403).json({
      message: "Profil Barbera může upravovat jen Barber."
    });
  }

  const city = (req.body.city || "").trim();
  const phone = (req.body.phone || "").trim();
  const bio = (req.body.bio || "").trim();
  const serviceArea = (req.body.serviceArea || "").trim();
  const cancellationPolicy = (req.body.cancellationPolicy || "").trim();
  const profilePhotoUrl = (req.body.profilePhotoUrl || "").trim();
  const travelKm = req.body.travelKm === "" ? null : Number(req.body.travelKm);
  const slotDurationMinutes = req.body.slotDurationMinutes === "" ? null : Number(req.body.slotDurationMinutes);
  const bufferMinutes = req.body.bufferMinutes === "" ? null : Number(req.body.bufferMinutes);
  const minimumNoticeHours = req.body.minimumNoticeHours === "" ? null : Number(req.body.minimumNoticeHours);
  const acceptsPhoneContact = Boolean(req.body.acceptsPhoneContact);

  // Z délky slotu se počítá detekce kolizí rezervací, nesmyslná hodnota by rozbila
  // obsazenost kalendáře.
  if (slotDurationMinutes !== null && !isWithinRange(slotDurationMinutes, SLOT_DURATION_LIMITS)) {
    return res.status(400).json({
      message: `Délka slotu musí být mezi ${SLOT_DURATION_LIMITS.min} a ${SLOT_DURATION_LIMITS.max} minutami.`
    });
  }
  const acceptsEmailContact = Boolean(req.body.acceptsEmailContact);
  const weeklyAvailability = Array.isArray(req.body.weeklyAvailability) ? req.body.weeklyAvailability : [];
  const blockedRanges = Array.isArray(req.body.blockedRanges) ? req.body.blockedRanges : [];

  if (!city || !phone || !bio) {
    return res.status(400).json({
      message: "Vyplň město, telefon a bio Barbera."
    });
  }

  if (!isValidPhone(phone)) {
    return res.status(400).json({
      message: "Zadej platné telefonní číslo."
    });
  }

  if (!isValidUploadedPhotoPath(profilePhotoUrl)) {
    return res.status(400).json({
      message: "Profilová fotka musí být nahraná přes formulář."
    });
  }

  try {
    const phoneNormalized = normalizePhone(phone);
    await clearPhoneVerificationIfChanged(req, phoneNormalized);
    const coordinates = await geocodeCityCoordinates(city);

    const profile = await upsertProviderProfile({
      userId: req.user.id,
      phone,
      phoneNormalized,
      profilePhotoUrl,
      bio,
      city,
      latitude: coordinates?.latitude ?? null,
      longitude: coordinates?.longitude ?? null,
      travelKm: Number.isFinite(travelKm) ? travelKm : null,
      serviceArea,
      cancellationPolicy,
      acceptsPhoneContact,
      acceptsEmailContact,
      slotDurationMinutes: isWithinRange(slotDurationMinutes, SLOT_DURATION_LIMITS) ? slotDurationMinutes : 60,
      bufferMinutes: Number.isFinite(bufferMinutes) ? bufferMinutes : 0,
      minimumNoticeHours: Number.isFinite(minimumNoticeHours) ? minimumNoticeHours : 2
    });

    const [nextAvailability, nextBlockedRanges] = await Promise.all([
      replaceProviderAvailability({ userId: req.user.id, items: weeklyAvailability }),
      replaceProviderBlockedRanges({ userId: req.user.id, items: blockedRanges })
    ]);

    return res.json({
      message: "Profil Barbera byl uložen.",
      profile: {
        ...profile,
        weekly_availability: nextAvailability,
        blocked_ranges: nextBlockedRanges
      }
    });
  } catch (error) {
    return res.status(500).json({
      message: "Profil se nepodařilo uložit."
    });
  }
});

router.post("/api/provider-verification-request", requireVerifiedUser, async (req, res) => {
  if (req.user.role !== "nabizejici") {
    return res.status(403).json({
      message: "Ověření může žádat jen barber účet."
    });
  }

  const verificationMethod = String(req.body.verificationMethod || "").trim();
  const companyIdNumber = String(req.body.companyIdNumber || "").trim();
  const verificationNote = String(req.body.verificationNote || "").trim();
  let verificationDocumentUrl = String(req.body.verificationDocumentUrl || "").trim();
  let verificationIntroVideoUrl = String(req.body.verificationIntroVideoUrl || "").trim();
  let verificationIntroVideoMimeType = String(req.body.verificationIntroVideoMimeType || "").trim();

  if (!verificationIntroVideoMimeType && verificationIntroVideoUrl === req.user.verification_intro_video_url) {
    verificationIntroVideoMimeType = String(req.user.verification_intro_video_mime_type || "").trim();
  }

  if (!["ico", "certificate", "school"].includes(verificationMethod)) {
    return res.status(400).json({
      message: "Vyber platný způsob ověření."
    });
  }

  if (!req.user.phone || !req.user.city || !req.user.bio) {
    return res.status(400).json({
      message: "Nejdřív doplň profil barbera: telefon, město a bio."
    });
  }

  if (!verificationIntroVideoUrl) {
    if (!req.body.introVideoDataUrl) {
      return res.status(400).json({
        message: "Nahraj krátké představovací video pro schválení profilu."
      });
    }

    try {
      const savedIntroVideo = await saveVerificationIntroVideoFromDataUrl(req.body.introVideoDataUrl);
      verificationIntroVideoUrl = savedIntroVideo.url;
      verificationIntroVideoMimeType = savedIntroVideo.mimeType;
    } catch (error) {
      return res.status(400).json({
        message: error.message || "Představovací video se nepodařilo nahrát."
      });
    }
  }

  if (verificationMethod === "ico" && !isValidIco(companyIdNumber)) {
    return res.status(400).json({
      message: "Zadej platné IČO o 8 číslicích."
    });
  }

  if (verificationMethod !== "ico" && !verificationDocumentUrl) {
    if (!req.body.documentDataUrl) {
      return res.status(400).json({
        message: "Nahraj certifikát nebo doklad o vyučení."
      });
    }

    try {
      verificationDocumentUrl = await saveVerificationDocumentFromDataUrl(req.body.documentDataUrl);
    } catch (error) {
      return res.status(400).json({
        message: error.message || "Doklad se nepodařilo nahrát."
      });
    }
  }

  try {
    const profile = await submitProviderVerificationRequest({
      userId: req.user.id,
      verificationMethod,
      companyIdNumber: verificationMethod === "ico" ? companyIdNumber : "",
      verificationDocumentUrl,
      verificationIntroVideoUrl,
      verificationIntroVideoMimeType,
      verificationNote
    });

    return res.json({
      message: "Žádost o ověření byla odeslána administrátorovi.",
      profile
    });
  } catch (error) {
    return res.status(500).json({
      message: "Žádost o ověření se nepodařilo odeslat."
    });
  }
});

router.post("/api/requests", requireVerifiedUser, async (req, res) => {
  if (req.user.role !== "poptavajici") {
    return res.status(403).json({
      message: "Poptávku může vytvořit jen Klient."
    });
  }

  const title = (req.body.title || "").trim();
  const description = (req.body.description || "").trim();
  const budget = (req.body.budget || "").trim();

  if (!title || !description) {
    return res.status(400).json({
      message: "Vyplň nadpis i popis poptávky."
    });
  }

  // Rozpočet je nepovinný, ale když ho klient vyplní, musí to být číslo.
  // Horní strop nedáváme — je to jeho představa, ne cena služby.
  if (budget && !Number.isFinite(parsePriceInput(budget).numericPrice)) {
    return res.status(400).json({
      message: "Rozpočet musí být kladné číslo v korunách."
    });
  }

  try {
    const requestItem = await createRequest({
      userId: req.user.id,
      title,
      description,
      budget
    });

    return res.status(201).json({
      message: "Poptávka byla vytvořena.",
      item: requestItem
    });
  } catch (error) {
    return res.status(500).json({
      message: "Poptávku se nepodařilo uložit."
    });
  }
});

router.put("/api/requests/:requestId", requireVerifiedUser, async (req, res) => {
  if (req.user.role !== "poptavajici") {
    return res.status(403).json({
      message: "Poptávku může upravovat jen Klient."
    });
  }

  const requestId = Number(req.params.requestId);
  const title = (req.body.title || "").trim();
  const description = (req.body.description || "").trim();
  const budget = (req.body.budget || "").trim();

  if (!isValidDatabaseId(requestId) || !title || !description) {
    return res.status(400).json({
      message: "Vyplň nadpis i popis poptávky."
    });
  }

  // Rozpočet je nepovinný, ale když ho klient vyplní, musí to být číslo.
  // Horní strop nedáváme — je to jeho představa, ne cena služby.
  if (budget && !Number.isFinite(parsePriceInput(budget).numericPrice)) {
    return res.status(400).json({
      message: "Rozpočet musí být kladné číslo v korunách."
    });
  }

  try {
    const requestItem = await updateRequest({
      requestId,
      userId: req.user.id,
      title,
      description,
      budget
    });

    if (!requestItem) {
      return res.status(404).json({
        message: "Poptávka nebyla nalezena."
      });
    }

    return res.json({
      message: "Poptávka byla upravena.",
      item: requestItem
    });
  } catch (error) {
    return res.status(500).json({
      message: "Poptávku se nepodařilo upravit."
    });
  }
});

router.delete("/api/requests/:requestId", requireVerifiedUser, async (req, res) => {
  if (req.user.role !== "poptavajici") {
    return res.status(403).json({
      message: "Poptávku může smazat jen Klient."
    });
  }

  const requestId = Number(req.params.requestId);

  if (!isValidDatabaseId(requestId)) {
    return res.status(400).json({
      message: "Poptávka není platná."
    });
  }

  try {
    const deleted = await deleteRequest({
      requestId,
      userId: req.user.id
    });

    if (!deleted) {
      return res.status(404).json({
        message: "Poptávka nebyla nalezena."
      });
    }

    return res.json({
      message: "Poptávka byla smazána."
    });
  } catch (error) {
    return res.status(500).json({
      message: "Poptávku se nepodařilo smazat."
    });
  }
});

router.post("/api/offers", requireVerifiedUser, async (req, res) => {
  if (req.user.role !== "nabizejici") {
    return res.status(403).json({
      message: "Nabídku může vytvořit jen Barber."
    });
  }

  const title = (req.body.title || "").trim();
  const description = (req.body.description || "").trim();
  const { price, numericPrice } = parsePriceInput(req.body.price);
  const serviceCategory = (req.body.serviceCategory || "").trim();
  const durationMinutes = req.body.durationMinutes === undefined || req.body.durationMinutes === null || req.body.durationMinutes === ""
    ? null
    : Number(req.body.durationMinutes);
  const priceDetails = (req.body.priceDetails || "").trim();
  const clientType = (req.body.clientType || "both").trim();
  const city = (req.body.city || "").trim();
  const availableAt = (req.body.availableAt || "").trim();
  const availableAtValidation = validateAvailableAt(availableAt);
  const offerMediaPayload = req.body.media || [];

  if (!title || !description) {
    return res.status(400).json({
      message: "Vyplň nadpis i popis nabídky."
    });
  }

  if (price && !Number.isFinite(numericPrice)) {
    return res.status(400).json({
      message: "Cena musí být číslo."
    });
  }

  if (price && !isWithinRange(numericPrice, OFFER_PRICE_LIMITS)) {
    return res.status(400).json({
      message: `Cena musí být mezi ${OFFER_PRICE_LIMITS.min} a ${OFFER_PRICE_LIMITS.max} Kč.`
    });
  }

  if (durationMinutes !== null && !isWithinRange(durationMinutes, SERVICE_DURATION_LIMITS)) {
    return res.status(400).json({
      message: `Délka služby musí být mezi ${SERVICE_DURATION_LIMITS.min} a ${SERVICE_DURATION_LIMITS.max} minutami.`
    });
  }

  if (!["male", "female", "both"].includes(clientType)) {
    return res.status(400).json({
      message: "Typ klienta musí být muž, žena nebo oba."
    });
  }

  if (!availableAtValidation.ok) {
    return res.status(400).json({
      message: availableAtValidation.message
    });
  }

  try {
    const offerMedia = await normalizeOfferMediaPayload(offerMediaPayload);
    const coordinates = await geocodeCityCoordinates(city);
    const offerItem = await createOffer({
      userId: req.user.id,
      title,
      description,
      price,
      numericPrice,
      serviceCategory,
      durationMinutes: Number.isFinite(durationMinutes) ? durationMinutes : null,
      priceDetails,
      clientType,
      availableAt: availableAtValidation.normalized,
      city,
      latitude: coordinates?.latitude ?? null,
      longitude: coordinates?.longitude ?? null
    });

    await replaceOfferMedia({
      offerId: offerItem.id,
      userId: req.user.id,
      mediaItems: offerMedia
    });

    return res.status(201).json({
      message: "Nabídka byla vytvořena.",
      item: offerItem
    });
  } catch (error) {
    const message = String(error?.message || "");

    if (message) {
      return res.status(400).json({
        message
      });
    }

    console.error("Offer create failed:", error);
    return res.status(500).json({
      message: "Nabídku se nepodařilo uložit."
    });
  }
});

router.put("/api/offers/:offerId", requireVerifiedUser, async (req, res) => {
  if (req.user.role !== "nabizejici") {
    return res.status(403).json({
      message: "Nabídku může upravovat jen Barber."
    });
  }

  const offerId = Number(req.params.offerId);
  const title = (req.body.title || "").trim();
  const description = (req.body.description || "").trim();
  const { price, numericPrice } = parsePriceInput(req.body.price);
  const serviceCategory = (req.body.serviceCategory || "").trim();
  const durationMinutes = req.body.durationMinutes === undefined || req.body.durationMinutes === null || req.body.durationMinutes === ""
    ? null
    : Number(req.body.durationMinutes);
  const priceDetails = (req.body.priceDetails || "").trim();
  const clientType = (req.body.clientType || "both").trim();
  const city = (req.body.city || "").trim();
  const availableAt = (req.body.availableAt || "").trim();
  const availableAtValidation = validateAvailableAt(availableAt);
  const offerMediaPayload = req.body.media || [];

  if (!isValidDatabaseId(offerId) || !title || !description) {
    return res.status(400).json({
      message: "Vyplň nadpis i popis nabídky."
    });
  }

  if (price && !Number.isFinite(numericPrice)) {
    return res.status(400).json({
      message: "Cena musí být číslo."
    });
  }

  if (price && !isWithinRange(numericPrice, OFFER_PRICE_LIMITS)) {
    return res.status(400).json({
      message: `Cena musí být mezi ${OFFER_PRICE_LIMITS.min} a ${OFFER_PRICE_LIMITS.max} Kč.`
    });
  }

  if (durationMinutes !== null && !isWithinRange(durationMinutes, SERVICE_DURATION_LIMITS)) {
    return res.status(400).json({
      message: `Délka služby musí být mezi ${SERVICE_DURATION_LIMITS.min} a ${SERVICE_DURATION_LIMITS.max} minutami.`
    });
  }

  if (!["male", "female", "both"].includes(clientType)) {
    return res.status(400).json({
      message: "Typ klienta musí být muž, žena nebo oba."
    });
  }

  if (!availableAtValidation.ok) {
    return res.status(400).json({
      message: availableAtValidation.message
    });
  }

  try {
    const offerMedia = await normalizeOfferMediaPayload(offerMediaPayload);
    const coordinates = await geocodeCityCoordinates(city);
    const offerItem = await updateOffer({
      offerId,
      userId: req.user.id,
      title,
      description,
      price,
      numericPrice,
      serviceCategory,
      durationMinutes: Number.isFinite(durationMinutes) ? durationMinutes : null,
      priceDetails,
      clientType,
      availableAt: availableAtValidation.normalized,
      city,
      latitude: coordinates?.latitude ?? null,
      longitude: coordinates?.longitude ?? null
    });

    if (!offerItem) {
      return res.status(404).json({
        message: "Nabídka nebyla nalezena."
      });
    }

    await replaceOfferMedia({
      offerId: offerItem.id,
      userId: req.user.id,
      mediaItems: offerMedia
    });

    return res.json({
      message: "Nabídka byla upravena.",
      item: offerItem
    });
  } catch (error) {
    const message = String(error?.message || "");

    if (message) {
      return res.status(400).json({
        message
      });
    }

    console.error("Offer update failed:", error);
    return res.status(500).json({
      message: "Nabídku se nepodařilo upravit."
    });
  }
});

router.delete("/api/offers/:offerId", requireVerifiedUser, async (req, res) => {
  if (req.user.role !== "nabizejici") {
    return res.status(403).json({
      message: "Nabídku může smazat jen Barber."
    });
  }

  const offerId = Number(req.params.offerId);

  if (!isValidDatabaseId(offerId)) {
    return res.status(400).json({
      message: "Nabídka není platná."
    });
  }

  try {
    const deleted = await deleteOffer({
      offerId,
      userId: req.user.id
    });

    if (!deleted) {
      return res.status(404).json({
        message: "Nabídka nebyla nalezena."
      });
    }

    return res.json({
      message: "Nabídka byla smazána."
    });
  } catch (error) {
    return res.status(500).json({
      message: "Nabídku se nepodařilo smazat."
    });
  }
});

router.get("/api/offers/:offerId/reviews", async (req, res) => {
  try {
    const reviews = await listReviewsForOffer(Number(req.params.offerId));
    return res.json({
      reviews
    });
  } catch (error) {
    return res.status(500).json({
      message: "Recenze se nepodařilo načíst."
    });
  }
});

router.post("/api/reviews", requireVerifiedUser, async (req, res) => {
  const providerUserId = Number(req.body.providerUserId);
  const bookingId = Number(req.body.bookingId);
  const rating = Number(req.body.rating);
  const comment = (req.body.comment || "").trim();

  if (!isValidDatabaseId(providerUserId) || !Number.isInteger(rating)) {
    return res.status(400).json({
      message: "Vyplň Barbera a hodnocení."
    });
  }

  if (!isValidDatabaseId(bookingId)) {
    return res.status(400).json({
      message: "Recenzi jde přidat jen ke konkrétní rezervaci."
    });
  }

  if (rating < 1 || rating > 5) {
    return res.status(400).json({
      message: "Hodnocení musí být od 1 do 5."
    });
  }

  if (comment.length > 2000) {
    return res.status(400).json({
      message: "Komentář může mít maximálně 2000 znaků."
    });
  }

  if (providerUserId === req.user.id) {
    return res.status(400).json({
      message: "Sebe sama hodnotit nemůžeš."
    });
  }

  // Recenze se váže na jednu konkrétní rezervaci dokončenou na obou stranách.
  const booking = await findCompletedBookingForReview({
    bookingId,
    providerUserId,
    clientUserId: req.user.id
  });

  if (!booking) {
    return res.status(403).json({
      message: "Recenzi můžeš přidat jen po dokončení rezervace na obou stranách."
    });
  }

  try {
    const review = await createReview({
      providerUserId,
      authorUserId: req.user.id,
      offerId: booking.offer_id,
      bookingId: booking.id,
      rating,
      comment
    });

    return res.status(201).json({
      message: "Recenze byla uložena.",
      review
    });
  } catch (error) {
    if (error?.code === "23505") {
      return res.status(409).json({
        message: "Tuhle rezervaci jsi už hodnotil."
      });
    }

    return res.status(500).json({
      message: "Recenzi se nepodařilo uložit."
    });
  }
});

router.post("/api/bookings", requireVerifiedUser, bookingWriteRateLimit, async (req, res) => {
  if (req.user.role !== "poptavajici") {
    return res.status(403).json({
      message: "Termín může rezervovat jen Klient."
    });
  }

  const offerId = Number(req.body.offerId);
  const providerUserId = Number(req.body.providerUserId);
  const requestedAt = (req.body.requestedAt || "").trim();
  const note = (req.body.note || "").trim();

  if (!isValidDatabaseId(offerId) || !isValidDatabaseId(providerUserId) || !requestedAt) {
    return res.status(400).json({
      message: "Vyber nabídku a termín rezervace."
    });
  }

  const requestedTimestamp = new Date(requestedAt).getTime();

  if (!Number.isFinite(requestedTimestamp)) {
    return res.status(400).json({
      message: "Termín rezervace není platný."
    });
  }

  try {
    const offer = await findOfferById(offerId);

    if (!offer || offer.user_id !== providerUserId) {
      return res.status(400).json({
        message: "Vybraný Barber nebo nabídka nejsou platní."
      });
    }

    if (offer.user_id === req.user.id) {
      return res.status(400).json({
        message: "Vlastní termín rezervovat nemůžeš."
      });
    }

    const normalizedRequestedAt = new Date(requestedTimestamp).toISOString();

    if (offer.available_at && new Date(normalizedRequestedAt).getTime() < new Date(offer.available_at).getTime()) {
      return res.status(400).json({
        message: "Vybraný termín je dříve než dostupnost služby."
      });
    }

    const slotPayload = await listOfferBookingSlots({
      offerId,
      fromDate: normalizedRequestedAt,
      days: 3
    });

    if (slotPayload?.hasCustomAvailability) {
      const isAllowedSlot = (slotPayload.slots || []).some((slot) => slot.starts_at === normalizedRequestedAt);

      if (!isAllowedSlot) {
        return res.status(400).json({
          message: "Vybraný termín není v aktuálně dostupných slotech barbera."
        });
      }
    }

    // Kontrola konfliktu i vložení běží v jedné transakci se zámkem na barberovi.
    const { conflict, booking } = await createBookingIfFree({
      offerId,
      providerUserId,
      clientUserId: req.user.id,
      requestedAt: normalizedRequestedAt,
      note
    });

    if (conflict) {
      return res.status(409).json({
        message: "Barber už má v tomto termínu jinou rezervaci."
      });
    }

    const bookingContext = await getBookingNotificationContext(booking.id);
    if (bookingContext) {
      sendBookingCreatedNotifications(bookingContext).catch(() => {});
    }

    return res.status(201).json({
      message: "Rezervace byla odeslána.",
      booking,
      paymentRequired: false
    });
  } catch (error) {
    console.error("Booking creation failed:", error);
    return res.status(500).json({
      message: "Rezervaci se nepodařilo uložit."
    });
  }
});

router.patch("/api/bookings/:bookingId", requireVerifiedUser, async (req, res) => {
  const bookingId = Number(req.params.bookingId);
  const status = (req.body.status || "").trim();
  const action = (req.body.action || "").trim();

  if (
    !isValidDatabaseId(bookingId)
    || (!["confirmed", "cancelled"].includes(status) && !["provider_completed", "client_completed"].includes(action))
  ) {
    return res.status(400).json({
      message: "Stav rezervace není platný."
    });
  }

  try {
    let booking = null;

    if (req.user.role === "nabizejici" && action === "provider_completed") {
      booking = await markBookingCompletedByProvider({
        bookingId,
        providerUserId: req.user.id
      });
    } else if (req.user.role === "poptavajici" && action === "client_completed") {
      booking = await markBookingCompletedByClient({
        bookingId,
        clientUserId: req.user.id
      });
    } else if (req.user.role === "nabizejici") {
      booking = await updateBookingStatus({
        bookingId,
        providerUserId: req.user.id,
        status
      });
    } else if (req.user.role === "poptavajici" && status === "cancelled") {
      booking = await cancelBookingByClient({
        bookingId,
        clientUserId: req.user.id
      });
    } else {
      return res.status(403).json({
        message: "Tento stav rezervace nemůžeš měnit."
      });
    }

    if (
      booking
      && status === "cancelled"
      && booking.payment_status === "requires_payment"
      && Number(booking.wallet_applied_cents || 0) > 0
    ) {
      booking = await releaseBookingWalletIfNeeded(
        booking,
        "booking_payment_released",
        `Vrácení walletu po zrušení rezervace #${booking.id}`
      ) || booking;
    }

    if (!booking) {
      return res.status(404).json({
        message: "Rezervace nebyla nalezena."
      });
    }

    if (req.user.role === "nabizejici" && status === "confirmed" && booking.payment_status !== "paid") {
      const offer = await findOfferById(booking.offer_id);
      const paymentAmountCents = offer ? calculateBookingDepositAmount(offer) : 0;
      const paymentRequiredAt = new Date().toISOString();
      const paymentExpiresAt = addMinutes(paymentRequiredAt, getBookingPaymentExpirationMinutes()).toISOString();

      if (paymentAmountCents > 0) {
        booking = await updateBookingPaymentStatusByProvider({
          bookingId: booking.id,
          providerUserId: req.user.id,
          paymentStatus: "requires_payment",
          depositAmountCents: paymentAmountCents,
          paymentRequiredAt,
          paymentExpiresAt
        }) || booking;
      }
    }

    const bookingContext = await getBookingNotificationContext(booking.id);
    if (bookingContext) {
      sendBookingStatusNotifications(bookingContext, getBookingStatusLabel(booking.status)).catch(() => {});

      if (req.user.role === "nabizejici" && status === "confirmed" && booking.payment_status === "requires_payment") {
        sendBookingPaymentRequestNotification(bookingContext).catch(() => {});
      }

      if (booking.status === "completed") {
        sendReviewReminderNotification(bookingContext).catch(() => {});
      }
    }

    return res.json({
      message:
        action === "provider_completed"
          ? "Označil jsi rezervaci jako dokončenou."
          : action === "client_completed"
            ? "Potvrdil jsi dokončení služby."
            : "Stav rezervace byl upraven.",
      booking
    });
  } catch (error) {
    return res.status(500).json({
      message: "Stav rezervace se nepodařilo upravit."
    });
  }
});

router.get("/api/bookings/:bookingId/repeat-context", requireVerifiedUser, async (req, res) => {
  if (req.user.role !== "poptavajici") {
    return res.status(403).json({
      message: "Historii opakované rezervace může otevřít jen Klient."
    });
  }

  const bookingId = Number(req.params.bookingId);

  if (!isValidDatabaseId(bookingId)) {
    return res.status(400).json({
      message: "Rezervace není platná."
    });
  }

  try {
    const booking = await findBookingByIdForClient({
      bookingId,
      clientUserId: req.user.id
    });

    if (!booking) {
      return res.status(404).json({
        message: "Původní rezervace nebyla nalezena."
      });
    }

    return res.json({
      booking: {
        id: booking.id,
        offer_id: booking.offer_id,
        offer_title: booking.offer_title,
        provider_user_id: booking.provider_user_id,
        requested_at: booking.requested_at,
        note: booking.note || "",
        status: booking.status,
        payment_status: booking.payment_status
      }
    });
  } catch (error) {
    return res.status(500).json({
      message: "Kontext původní rezervace se nepodařilo načíst."
    });
  }
});

router.post("/api/bookings/:bookingId/checkout-session", requireVerifiedUser, bookingWriteRateLimit, async (req, res) => {
  if (req.user.role !== "poptavajici") {
    return res.status(403).json({
      message: "Platbu může otevřít jen Klient."
    });
  }

  const bookingId = Number(req.params.bookingId);

  if (!isValidDatabaseId(bookingId)) {
    return res.status(400).json({
      message: "Rezervace není platná."
    });
  }

  // Dýško je nepovinné; když dorazí, musí to být celé kladné číslo v haléřích.
  const tipAmountCents = req.body.tipAmountCents === undefined || req.body.tipAmountCents === null || req.body.tipAmountCents === ""
    ? 0
    : Number(req.body.tipAmountCents);

  if (!isValidTipAmount(tipAmountCents)) {
    return res.status(400).json({
      message: "Dýško musí být celé číslo v haléřích a v rozumné výši."
    });
  }

  let booking = null;
  let walletReservedThisRequestCents = 0;

  try {
    booking = await findBookingByIdForClient({
      bookingId,
      clientUserId: req.user.id
    });

    if (!booking) {
      return res.status(404).json({
        message: "Rezervace nebyla nalezena."
      });
    }

    if (booking.payment_status === "paid") {
      return res.json({
        message: "Rezervace už je zaplacená.",
        paymentRequired: false
      });
    }

    if (booking.status !== "confirmed") {
      return res.status(400).json({
        message: "Platba bude dostupná až po potvrzení termínu barberem."
      });
    }

    if (booking.payment_expires_at && new Date(booking.payment_expires_at).getTime() < Date.now()) {
      return res.status(400).json({
        message: "Platební okno už vypršelo. Požádej barbera o novou rezervaci."
      });
    }

    const offer = await findOfferById(booking.offer_id);

    if (!offer) {
      return res.status(404).json({
        message: "Nabídka rezervace nebyla nalezena."
      });
    }

    const clientProfile = await findClientProfileByUserId(req.user.id);
    const walletBalanceCents = Number(clientProfile?.wallet_balance_cents || 0);
    const alreadyAppliedWalletCents = Number(booking.wallet_applied_cents || 0);
    const breakdown = buildBookingPaymentBreakdown({
      bookingAmountCents: booking.deposit_amount_cents,
      walletBalanceCents,
      alreadyAppliedWalletCents,
      tipAmountCents
    });
    let walletToApplyCents = breakdown.walletAppliedCents;

    if (!breakdown.isChargeable) {
      return res.status(400).json({
        message: "Zbytek k doplacení je pod minimem platební brány. Ozvi se prosím podpoře."
      });
    }

    if (!alreadyAppliedWalletCents && walletToApplyCents > 0) {
      const consumedWallet = await consumeClientWalletBalance({
        clientUserId: req.user.id,
        bookingId: booking.id,
        amountCents: walletToApplyCents,
        reason: "booking_payment",
        note: `Rezervace walletu pro booking #${booking.id}`
      });

      if (!consumedWallet) {
        walletToApplyCents = 0;
      } else {
        walletReservedThisRequestCents = walletToApplyCents;
      }
    }

    const totalAmountCents = breakdown.totalAmountCents;
    // Wallet kryje jen službu, dýško se k doplatku vždycky přičítá.
    const serviceRemainderCents = Math.max(0, totalAmountCents - walletToApplyCents);
    const remainingAmountCents = serviceRemainderCents + tipAmountCents;

    if (remainingAmountCents === 0 && totalAmountCents > 0) {
      const paidBooking = await markBookingPaidByWallet({
        bookingId: booking.id,
        clientUserId: req.user.id,
        walletAppliedCents: walletToApplyCents
      });

      const bookingContext = paidBooking ? await getBookingNotificationContext(paidBooking.id) : null;
      if (bookingContext) {
        sendBookingPaidNotifications(bookingContext).catch(() => {});
      }

      const refreshedProfile = await findClientProfileByUserId(req.user.id);
      return res.json({
        message: "Rezervace byla uhrazena z walletu.",
        paymentRequired: false,
        booking: paidBooking,
        walletBalanceCents: Number(refreshedProfile?.wallet_balance_cents || 0)
      });
    }

    if (!isStripeEnabled()) {
      return res.status(400).json({
        message: "Stripe není na serveru nakonfigurovaný."
      });
    }

    // Každé otevření platby dřív vyrobilo novou Stripe session a tu starou nechalo
    // placenou. Zaplacení staršího odkazu pak buď nemělo k čemu patřit, nebo strhlo
    // částku podruhé. Použitelnou session proto recyklujeme a nepoužitelnou zavřeme.
    if (booking.stripe_checkout_session_id) {
      try {
        const existing = await retrieveCheckoutSession(booking.stripe_checkout_session_id);
        const isReusable = existing
          && existing.status === "open"
          && Number(existing.amount_total || 0) === remainingAmountCents
          && Number(existing.metadata?.walletAppliedCents || 0) === walletToApplyCents
          // Změna dýška musí vždycky znamenat novou session, jinak by klient
          // zaplatil částku z předchozího pokusu.
          && Number(existing.metadata?.tipAmountCents || 0) === tipAmountCents;

        if (isReusable) {
          return res.json({
            message: walletToApplyCents > 0
              ? "Část platby jsme pokryli z walletu, zbytek doplať ve Stripe."
              : "Pokračuj prosím v platbě ve Stripe.",
            paymentRequired: true,
            checkoutUrl: existing.url || "",
            walletAppliedCents: walletToApplyCents,
            tipAmountCents,
            remainingAmountCents,
            publishableKey: process.env.STRIPE_PUBLISHABLE_KEY || ""
          });
        }

        if (existing && existing.status === "open") {
          await expireCheckoutSession(booking.stripe_checkout_session_id);
        }
      } catch (sessionError) {
        // Starou session se nepodařilo načíst ani zavřít — nová se stejně vytvoří,
        // ale ať je v logu stopa.
        console.error(`Recyklace checkout session rezervace #${booking.id} selhala:`, sessionError.message);
      }
    }

    // Stripe strhává přesně doplatek po walletu — žádné dopočítávání z ceny nabídky.
    const checkoutSession = await createBookingCheckoutSession({
      booking: {
        ...booking,
        wallet_applied_cents: walletToApplyCents
      },
      offer,
      amountCents: remainingAmountCents,
      tipAmountCents,
      customerEmail: req.user.email
    });

    if (!checkoutSession) {
      throw new Error("Stripe checkout session se nevytvořila.");
    }

    await updateBookingPaymentSession({
      bookingId: booking.id,
      clientUserId: req.user.id,
      paymentStatus: "requires_payment",
      depositAmountCents: totalAmountCents,
      tipAmountCents,
      walletAppliedCents: walletToApplyCents,
      stripeCheckoutSessionId: checkoutSession.sessionId,
      stripePaymentIntentId: checkoutSession.paymentIntentId,
      paymentRequiredAt: booking.payment_required_at || new Date().toISOString(),
      paymentExpiresAt: booking.payment_expires_at || addMinutes(new Date(), getBookingPaymentExpirationMinutes()).toISOString()
    });

    return res.json({
      message: walletToApplyCents > 0
        ? "Část platby jsme pokryli z walletu, zbytek doplať ve Stripe."
        : "Pokračuj prosím v platbě ve Stripe.",
      paymentRequired: true,
      checkoutUrl: checkoutSession.checkoutUrl,
      walletAppliedCents: walletToApplyCents,
      tipAmountCents,
      remainingAmountCents,
      publishableKey: process.env.STRIPE_PUBLISHABLE_KEY || ""
    });
  } catch (error) {
    if (booking && walletReservedThisRequestCents > 0) {
      try {
        await restoreClientWalletBalance({
          clientUserId: req.user.id,
          bookingId: booking.id,
          amountCents: walletReservedThisRequestCents,
          reason: "booking_payment_released",
          note: `Vrácení walletu po chybě checkoutu rezervace #${booking.id}`
        });

        await clearBookingWalletApplication({
          bookingId: booking.id,
          clientUserId: req.user.id
        });
      } catch (rollbackError) {
        console.error("Wallet rollback after checkout-session failure failed:", rollbackError);
      }
    }

    return res.status(500).json({
      message: "Platební session se nepodařilo vytvořit."
    });
  }
});

router.get("/api/bookings/:bookingId/payment-summary", requireVerifiedUser, async (req, res) => {
  if (req.user.role !== "poptavajici") {
    return res.status(403).json({
      message: "Platební přehled může otevřít jen Klient."
    });
  }

  const bookingId = Number(req.params.bookingId);

  if (!isValidDatabaseId(bookingId)) {
    return res.status(400).json({
      message: "Rezervace není platná."
    });
  }

  try {
    const booking = await findBookingByIdForClient({
      bookingId,
      clientUserId: req.user.id
    });

    if (!booking) {
      return res.status(404).json({
        message: "Rezervace nebyla nalezena."
      });
    }

    if (booking.payment_status === "paid") {
      return res.json({
        message: "Rezervace už je zaplacená.",
        paymentRequired: false,
        booking
      });
    }

    if (booking.status !== "confirmed") {
      return res.status(400).json({
        message: "Platba bude dostupná až po potvrzení termínu barberem."
      });
    }

    if (booking.payment_expires_at && new Date(booking.payment_expires_at).getTime() < Date.now()) {
      return res.status(400).json({
        message: "Platební okno už vypršelo. Požádej barbera o novou rezervaci."
      });
    }

    const clientProfile = await findClientProfileByUserId(req.user.id);
    const walletBalanceCents = Number(clientProfile?.wallet_balance_cents || 0);
    const breakdown = buildBookingPaymentBreakdown({
      bookingAmountCents: booking.deposit_amount_cents,
      walletBalanceCents,
      alreadyAppliedWalletCents: booking.wallet_applied_cents,
      tipAmountCents: booking.tip_amount_cents
    });

    return res.json({
      paymentRequired: breakdown.remainingAmountCents > 0,
      stripeEnabled: isStripeEnabled(),
      booking: {
        id: booking.id,
        offerTitle: booking.offer_title,
        requestedAt: booking.requested_at,
        paymentExpiresAt: booking.payment_expires_at
      },
      summary: {
        totalAmountCents: breakdown.totalAmountCents,
        walletAppliedCents: breakdown.walletAppliedCents,
        remainingAmountCents: breakdown.remainingAmountCents,
        tipAmountCents: breakdown.tipAmountCents,
        serviceRemainderCents: breakdown.serviceRemainderCents,
        grandTotalCents: breakdown.grandTotalCents,
        isFullyCoveredByWallet: breakdown.isFullyCoveredByWallet,
        hasReservedWalletAmount: Number(booking.wallet_applied_cents || 0) > 0
      }
    });
  } catch (error) {
    return res.status(500).json({
      message: "Platební přehled se nepodařilo načíst."
    });
  }
});

router.get("/api/bookings/:bookingId/calendar.ics", requireVerifiedUser, async (req, res) => {
  const bookingId = Number(req.params.bookingId);

  if (!isValidDatabaseId(bookingId)) {
    return res.status(400).json({
      message: "Rezervace není platná."
    });
  }

  try {
    const booking = await getBookingNotificationContext(bookingId);

    if (!booking || (booking.provider_user_id !== req.user.id && booking.client_user_id !== req.user.id)) {
      return res.status(404).json({
        message: "Rezervace nebyla nalezena."
      });
    }

    if (!["confirmed", "completed"].includes(String(booking.status || ""))) {
      return res.status(400).json({
        message: "Kalendář je dostupný až u potvrzené rezervace."
      });
    }

    const startsAt = new Date(booking.requested_at);
    const durationMinutes = Number(booking.duration_minutes || 60);
    const endsAt = addMinutes(startsAt, durationMinutes);
    const counterpart = req.user.role === "nabizejici" ? booking.client_name : booking.provider_name;
    const summary = `${booking.offer_title} - ${counterpart}`;
    const description = `Rezervace služby ${booking.offer_title} mezi ${booking.provider_name} a ${booking.client_name}.`;
    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Barber Go Home//Booking//CS",
      "BEGIN:VEVENT",
      `UID:booking-${booking.id}@barbergohome.local`,
      `DTSTAMP:${formatIcsDate(new Date())}`,
      `DTSTART:${formatIcsDate(startsAt)}`,
      `DTEND:${formatIcsDate(endsAt)}`,
      `SUMMARY:${escapeIcsText(summary)}`,
      `DESCRIPTION:${escapeIcsText(description)}`,
      "END:VEVENT",
      "END:VCALENDAR"
    ].join("\r\n");

    res.setHeader("Content-Type", "text/calendar; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="booking-${booking.id}.ics"`);
    return res.send(ics);
  } catch (error) {
    return res.status(500).json({
      message: "Kalendář se nepodařilo vygenerovat."
    });
  }
});

router.post("/api/bookings/:bookingId/report-issue", requireVerifiedUser, bookingWriteRateLimit, async (req, res) => {
  const bookingId = Number(req.params.bookingId);
  const details = String(req.body.details || "").trim();

  if (!isValidDatabaseId(bookingId) || !details) {
    return res.status(400).json({
      message: "Doplň stručný popis problému."
    });
  }

  try {
    const report = await createBookingIssueReport({
      bookingId,
      reporterUserId: req.user.id,
      details
    });

    if (!report) {
      return res.status(404).json({
        message: "Rezervaci nebo přístup k ní se nepodařilo ověřit."
      });
    }

    return res.status(201).json({
      message: "Problém jsme zaznamenali. Ozveme se podle potřeby.",
      report
    });
  } catch (error) {
    return res.status(500).json({
      message: "Problém se nepodařilo odeslat."
    });
  }
});

router.get("/api/conversations", requireVerifiedUser, async (req, res) => {
  try {
    const conversations = await listConversationsByUser(req.user.id);
    return res.json({ conversations });
  } catch (error) {
    return res.status(500).json({
      message: "Nepodařilo se načíst zprávy."
    });
  }
});

router.post("/api/conversations", requireVerifiedUser, conversationWriteRateLimit, async (req, res) => {
  const bookingId = Number(req.body.bookingId);
  const responseId = Number(req.body.responseId);
  const hasBooking = isValidDatabaseId(bookingId);
  const hasResponse = isValidDatabaseId(responseId);

  // Chat se váže buď na rezervaci, nebo na odpověď na poptávku — nikdy na obojí.
  if (hasBooking === hasResponse) {
    return res.status(400).json({
      message: "Vyber platnou rezervaci nebo odpověď na poptávku pro chat."
    });
  }

  try {
    const conversation = hasBooking
      ? await ensureConversationForBooking({ bookingId, userId: req.user.id })
      : await ensureConversationForRequestResponse({ responseId, userId: req.user.id });

    if (!conversation) {
      return res.status(400).json({
        message: hasBooking
          ? "Chat můžeš otevřít až u své rezervace."
          : "Chat můžeš otevřít jen u odpovědi na svoji poptávku."
      });
    }

    return res.json({
      message: "Konverzace je připravená.",
      conversation
    });
  } catch (error) {
    return res.status(500).json({
      message: "Konverzaci se nepodařilo vytvořit."
    });
  }
});

router.get("/api/conversations/:conversationId/messages", requireVerifiedUser, async (req, res) => {
  try {
    const payload = await listMessagesForConversation({
      conversationId: Number(req.params.conversationId),
      userId: req.user.id
    });

    if (!payload) {
      return res.status(404).json({
        message: "Konverzace nebyla nalezena."
      });
    }

    await markConversationRead({
      conversationId: Number(req.params.conversationId),
      userId: req.user.id
    });

    return res.json(payload);
  } catch (error) {
    return res.status(500).json({
      message: "Zprávy se nepodařilo načíst."
    });
  }
});

router.post("/api/conversations/:conversationId/messages", requireVerifiedUser, conversationWriteRateLimit, async (req, res) => {
  const body = String(req.body.body || "").trim();
  let imageUrl = "";
  let imageMimeType = "";

  if (!body && !req.body.imageDataUrl) {
    return res.status(400).json({
      message: "Napiš zprávu nebo přidej fotku."
    });
  }

  if (body.length > 2000) {
    return res.status(400).json({
      message: "Zpráva může mít maximálně 2000 znaků."
    });
  }

  try {
    if (req.body.imageDataUrl) {
      const savedImage = await saveConversationImageFromDataUrl(String(req.body.imageDataUrl));
      imageUrl = savedImage.url;
      imageMimeType = savedImage.mimeType;
    }

    const message = await createConversationMessage({
      conversationId: Number(req.params.conversationId),
      userId: req.user.id,
      body,
      imageUrl,
      imageMimeType
    });

    if (!message) {
      return res.status(404).json({
        message: "Konverzace nebyla nalezena."
      });
    }

    const payload = await listMessagesForConversation({
      conversationId: Number(req.params.conversationId),
      userId: req.user.id
    });

    if (payload?.conversation) {
      const senderIsProvider = req.user.id === payload.conversation.provider_user_id;
      sendConversationMessageNotification({
        conversation: payload.conversation,
        recipientEmail: senderIsProvider ? payload.conversation.client_email : payload.conversation.provider_email,
        recipientName: senderIsProvider ? payload.conversation.client_name : payload.conversation.provider_name,
        senderName: senderIsProvider ? payload.conversation.provider_name : payload.conversation.client_name,
        messagePreview: body || "Fotka v chatu"
      }).catch(() => {});
    }

    return res.status(201).json({
      message: "Zpráva byla odeslána.",
      item: message
    });
  } catch (error) {
    return res.status(500).json({
      message: "Zprávu se nepodařilo odeslat."
    });
  }
});

router.put("/api/client-profile", requireVerifiedUser, async (req, res) => {
  if (req.user.role !== "poptavajici") {
    return res.status(403).json({ message: "Profil Klienta může upravovat jen Klient." });
  }

  const phone = (req.body.phone || "").trim();
  const bio = (req.body.bio || "").trim();
  const city = (req.body.city || "").trim();
  const profilePhotoUrl = (req.body.profilePhotoUrl || "").trim();

  if (phone && !isValidPhone(phone)) {
    return res.status(400).json({ message: "Zadej platné telefonní číslo." });
  }

  if (!isValidUploadedPhotoPath(profilePhotoUrl)) {
    return res.status(400).json({ message: "Profilová fotka musí být nahraná přes formulář." });
  }

  try {
    const phoneNormalized = normalizePhone(phone);
    await clearPhoneVerificationIfChanged(req, phoneNormalized);

    const profile = await upsertClientProfile({
      userId: req.user.id,
      phone: phone || null,
      phoneNormalized: phoneNormalized || null,
      profilePhotoUrl: profilePhotoUrl || null,
      bio: bio || null,
      city: city || null
    });
    return res.json({ message: "Profil byl uložen.", profile });
  } catch (error) {
    return res.status(500).json({ message: "Profil se nepodařilo uložit." });
  }
});

router.post("/api/client-photo-upload", requireVerifiedUser, async (req, res) => {
  if (req.user.role !== "poptavajici") {
    return res.status(403).json({ message: "Jen pro Klient účet." });
  }

  try {
    const profilePhotoUrl = await saveProfilePhotoFromDataUrl(req.body.imageDataUrl);
    const current = await findClientProfileByUserId(req.user.id);
    const profile = await upsertClientProfile({
      userId: req.user.id,
      phone: current?.phone || null,
      phoneNormalized: current?.phone_normalized || null,
      profilePhotoUrl,
      bio: current?.bio || null,
      city: current?.city || null
    });
    return res.json({ message: "Profilová fotka byla nahrána.", profile });
  } catch (error) {
    return res.status(400).json({ message: error.message || "Fotku se nepodařilo nahrát." });
  }
});

module.exports = router;
