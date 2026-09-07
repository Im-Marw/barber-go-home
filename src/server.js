// Zóna se musí přibít jako úplně první, ještě před jakoukoli prací s Date.
require("./config/timezone");
const express = require("express");
const path = require("path");
const session = require("express-session");
const passport = require("passport");
const pgSession = require("connect-pg-simple")(session);
const dotenv = require("dotenv");
const { pool } = require("./db");
const authRoutes = require("./routes/auth");
const adminRoutes = require("./routes/admin");
const devRoutes = require("./routes/dev");
const marketRoutes = require("./routes/market");
const { handleStripeWebhook } = require("./routes/stripe");
const { createSecurityHeadersMiddleware } = require("./middleware/securityHeaders");
const { attachUser } = require("./middleware/auth");
const { isEmailVerificationRequired } = require("./utils/emailVerification");
const {
  cleanupExpiredMarketplaceItems,
  clearBookingWalletApplication,
  expireBookingPayment,
  listBookingsNeedingPaymentExpiration,
  listBookingsNeedingReminder,
  markBookingReminderSent
} = require("./models/marketModel");
const { restoreClientWalletBalance } = require("./models/userModel");
const {
  sendBookingPaymentExpiredNotifications,
  sendUpcomingBookingReminder
} = require("./utils/marketNotifications");

dotenv.config();

const port = process.env.PORT || 3000;
const publicDir = path.join(__dirname, "..", "public");

function sendProtectedPage(req, res, pageName) {
  if (isEmailVerificationRequired() && req.user && !req.user.email_verified_at) {
    return res.redirect("/verify-email");
  }

  return res.sendFile(path.join(publicDir, pageName));
}

async function processBookingReminders() {
  try {
    const bookings = await listBookingsNeedingReminder();

    for (const booking of bookings) {
      if (!booking.provider_reminder_sent_at) {
        const sent = await sendUpcomingBookingReminder(booking, "provider");
        if (sent) {
          await markBookingReminderSent({ bookingId: booking.id, target: "provider" });
        }
      }

      if (!booking.client_reminder_sent_at) {
        const sent = await sendUpcomingBookingReminder(booking, "client");
        if (sent) {
          await markBookingReminderSent({ bookingId: booking.id, target: "client" });
        }
      }
    }
  } catch (error) {
    console.error("Booking reminder job failed:", error.message);
  }
}

async function processBookingPaymentExpirations() {
  try {
    const bookings = await listBookingsNeedingPaymentExpiration();

    for (const booking of bookings) {
      const expired = await expireBookingPayment({ bookingId: booking.id });

      if (expired) {
        const walletAppliedCents = Number(expired.wallet_applied_cents || 0);

        if (walletAppliedCents > 0) {
          await restoreClientWalletBalance({
            clientUserId: expired.client_user_id,
            bookingId: expired.id,
            amountCents: walletAppliedCents,
            reason: "booking_payment_expired",
            note: `Vrácení walletu po expiraci platby rezervace #${expired.id}`
          });

          await clearBookingWalletApplication({
            bookingId: expired.id,
            clientUserId: expired.client_user_id
          });
        }

        await sendBookingPaymentExpiredNotifications({
          ...booking,
          ...expired
        });
      }
    }
  } catch (error) {
    console.error("Booking payment expiration job failed:", error.message);
  }
}

async function processMarketplaceCleanup() {
  try {
    const summary = await cleanupExpiredMarketplaceItems();
    const deletedRequests = Number(summary?.deleted_requests || 0);
    const deletedOffers = Number(summary?.deleted_offers || 0);

    if (deletedRequests > 0 || deletedOffers > 0) {
      console.log(
        `Marketplace cleanup removed ${deletedRequests} expired requests and ${deletedOffers} expired offers.`
      );
    }
  } catch (error) {
    console.error("Marketplace cleanup job failed:", error.message);
  }
}

// Endpointy přijímající data URL nahrávky (dohledané přes save*FromDataUrl).
const uploadBodyPaths = [
  "/api/register",
  "/api/provider-photo-upload",
  "/api/client-photo-upload",
  "/api/provider-verification",
  "/api/offers",
  "/api/offers/:offerId",
  "/api/conversations/:conversationId/messages"
];

const browserPackages = ["three", "gsap", "lenis"];

function createApp() {
  const app = express();
  const isProduction = process.env.NODE_ENV === "production";
  const sessionStoreMode = process.env.SESSION_STORE || (isProduction ? "postgres" : "memory");

  if (isProduction) {
    app.set("trust proxy", 1);
  }

  app.use(createSecurityHeadersMiddleware({ isProduction }));

  app.post("/api/stripe/webhook", express.raw({ type: "application/json" }), handleStripeWebhook);

  // Velká těla patří jen na endpointy, které přijímají data URL nahrávky. Globálně
  // znamenaly 70 MB do paměti na jakýkoli POST. Největší legitimní upload je video
  // nabídky 50 MB, base64 ≈ 67 MB.
  app.use(uploadBodyPaths, express.json({ limit: "70mb" }));
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: true, limit: "1mb" }));

  app.use(express.static(publicDir));

  // Frontend importuje tyhle tři balíčky přímo (public/index.html importmap,
  // public/js/barbr-home-3d.js). Servírovat celý node_modules kvůli nim nemusíme.
  browserPackages.forEach((packageName) => {
    app.use(
      `/node_modules/${packageName}`,
      express.static(path.join(__dirname, "..", "node_modules", packageName))
    );
  });

  // Session secret nesmí v produkci zůstat na vývojové výchozí hodnotě — kdokoli
  // ji zná, si umí podepsat platnou session cookie pro libovolný účet.
  const sessionSecret = process.env.SESSION_SECRET || "";

  if (isProduction && sessionSecret.length < 32) {
    throw new Error(
      "SESSION_SECRET musí být v produkci nastavený na náhodnou hodnotu (min. 32 znaků)."
    );
  }

  const sessionStore = sessionStoreMode === "postgres"
    ? new pgSession({
        pool,
        tableName: "user_sessions",
        createTableIfMissing: true
      })
    : undefined;

  app.use(
    session({
      store: sessionStore,
      name: process.env.SESSION_NAME || "marketplace.sid",
      secret: sessionSecret || "development-secret",
      resave: false,
      saveUninitialized: false,
      unset: "destroy",
      cookie: {
        httpOnly: true,
        sameSite: "lax",
        secure: isProduction,
        maxAge: 1000 * 60 * 60 * 24 * 7
      }
    })
  );

  app.use(passport.initialize());
  app.use(attachUser);

  app.get("/", (req, res) => {
    res.sendFile(path.join(publicDir, "index.html"));
  });

  app.get("/dashboard", (req, res) => sendProtectedPage(req, res, "dashboard.html"));
  app.get("/admin", (req, res) => sendProtectedPage(req, res, "admin.html"));
  app.get("/profil", (req, res) => sendProtectedPage(req, res, "dashboard.html"));

  app.get("/login", (req, res) => {
    if (req.user?.email_verified_at) {
      return res.redirect("/profil");
    }

    if (isEmailVerificationRequired() && req.user && !req.user.email_verified_at) {
      return res.redirect("/verify-email");
    }

    return res.sendFile(path.join(publicDir, "login.html"));
  });

  app.get("/register", (req, res) => {
    if (req.user?.email_verified_at) {
      return res.redirect("/profil");
    }

    if (isEmailVerificationRequired() && req.user && !req.user.email_verified_at) {
      return res.redirect("/verify-email");
    }

    return res.sendFile(path.join(publicDir, "register.html"));
  });

  app.get("/verify-email", (req, res) => {
    if (!isEmailVerificationRequired()) {
      return res.redirect("/profil");
    }

    if (req.user?.email_verified_at) {
      return res.redirect("/profil");
    }

    return res.sendFile(path.join(publicDir, "verify-email.html"));
  });

  app.get("/forgot-password", (req, res) => {
    res.sendFile(path.join(publicDir, "forgot-password.html"));
  });

  app.get("/reset-password", (req, res) => {
    res.sendFile(path.join(publicDir, "reset-password.html"));
  });

  app.get("/search", (req, res) => {
    res.sendFile(path.join(publicDir, "search.html"));
  });

  app.get("/leaderboard", (req, res) => {
    res.sendFile(path.join(publicDir, "leaderboard.html"));
  });

  app.get("/terms", (req, res) => {
    res.sendFile(path.join(publicDir, "terms.html"));
  });

  app.get("/providers/:providerUserId", (req, res) => {
    res.sendFile(path.join(publicDir, "provider.html"));
  });

  app.get("/offers/:offerId", (req, res) => {
    res.sendFile(path.join(publicDir, "offer.html"));
  });

  app.get("/requests/:requestId", (req, res) => {
    res.sendFile(path.join(publicDir, "request.html"));
  });

  app.get("/bookings/new", (req, res) => sendProtectedPage(req, res, "booking.html"));

  app.use(authRoutes);
  app.use(adminRoutes);
  app.use(devRoutes);
  app.use(marketRoutes);

  app.use((error, req, res, next) => {
    if (error?.type === "entity.too.large") {
      return res.status(413).json({
        message: "Nahrávaný soubor je příliš velký. Profilová fotka má limit 3 MB, obrázek nabídky 5 MB a video nabídky 50 MB."
      });
    }

    return next(error);
  });

  app.use((req, res) => {
    res.status(404).sendFile(path.join(publicDir, "404.html"));
  });

  return app;
}

function startServer({ listenPort = port, startReminderJobs = true } = {}) {
  const app = createApp();
  const server = app.listen(listenPort, () => {
    console.log(`Server running on http://localhost:${listenPort}`);
    if (startReminderJobs) {
      processMarketplaceCleanup();
      processBookingReminders();
      processBookingPaymentExpirations();
      server._marketplaceCleanupTimer = setInterval(processMarketplaceCleanup, 5 * 60 * 1000);
      server._bookingReminderTimer = setInterval(processBookingReminders, 15 * 60 * 1000);
      server._bookingPaymentExpirationTimer = setInterval(processBookingPaymentExpirations, 5 * 60 * 1000);
    }
  });

  return server;
}

if (require.main === module) {
  startServer();
}

module.exports = {
  createApp,
  processMarketplaceCleanup,
  processBookingPaymentExpirations,
  processBookingReminders,
  startServer
};
