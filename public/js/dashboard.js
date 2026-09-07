(function () {
  const {
    clearBoxMessage,
    createEmptyState,
    destroyRequestCarousels,
    escapeHtml,
    formatDateTime,
    formatRole,
    initAutocomplete,
    initLocationAutocomplete,
    initRequestCarousels,
    renderBookingCard,
    renderMarketCard,
    renderOfferCarousel,
    renderRequestCarousel,
    renderRating,
    requestJson,
    setBoxMessage,
    showToast,
    syncNavigation,
    uploadProviderPhoto
  } = window.appShared;

  async function initDashboard() {
    const urlParams = new URLSearchParams(window.location.search);
    const title = document.getElementById("dashboard-title");
    const roleText = document.getElementById("dashboard-role");
    const messageBox = document.getElementById("dashboard-message");
    const form = document.getElementById("market-form");
    const marketTitleInput = document.getElementById("market-title");
    const marketMetaInput = document.getElementById("market-meta");
    const marketCityInput = document.getElementById("market-city");
    const formTitle = document.getElementById("form-title");
    const metaLabel = document.getElementById("market-meta-label");
    const submitButton = document.getElementById("market-submit-button");
    const cancelEditButton = document.getElementById("market-cancel-edit-button");
    const myItems = document.getElementById("my-items");
    const requestsList = document.getElementById("requests-list");
    const offersList = document.getElementById("offers-list");
    const offerExtraFields = document.getElementById("offer-extra-fields");
    const offerMediaInput = document.getElementById("offer-media");
    const offerMediaPreview = document.getElementById("offer-media-preview");
    const providerProfileCard = document.getElementById("provider-profile-card");
    const providerVerificationCard = document.getElementById("provider-verification-card");
    const providerVerificationStatus = document.getElementById("provider-verification-status");
    const providerVerificationForm = document.getElementById("provider-verification-form");
    const verificationMethodSelect = document.getElementById("verification-method");
    const verificationIcoFields = document.getElementById("verification-ico-fields");
    const verificationDocumentFields = document.getElementById("verification-document-fields");
    const verificationIntroVideoInput = document.getElementById("verification-intro-video");
    const verificationIntroVideoPreview = document.getElementById("verification-intro-video-preview");
    const providerAnalyticsCard = document.getElementById("provider-analytics-card");
    const providerCreditsCard = document.getElementById("provider-credits-card");
    const providerCreditsSummary = document.getElementById("provider-credits-summary");
    const billingOverviewTitle = document.getElementById("billing-overview-title");
    const billingHistoryCard = document.getElementById("billing-history-card");
    const billingHistoryTitle = document.getElementById("billing-history-title");
    const billingHistoryList = document.getElementById("billing-history-list");
    const providerStatsKpis = document.getElementById("provider-stats-kpis");
    const providerStatsChart = document.getElementById("provider-stats-chart");
    const providerStatsOffers = document.getElementById("provider-stats-offers");
    const onboardingCard = document.getElementById("onboarding-card");
    const onboardingTitle = document.getElementById("onboarding-title");
    const onboardingDescription = document.getElementById("onboarding-description");
    const onboardingList = document.getElementById("onboarding-list");
    const onboardingComplete = document.getElementById("onboarding-complete");
    const providerReviewsCard = document.getElementById("provider-reviews-card");
    const providerBookingsCard = document.getElementById("provider-bookings-card");
    const clientBookingsCard = document.getElementById("client-bookings-card");
    const messagesCard = document.getElementById("messages-card");
    const profileForm = document.getElementById("provider-profile-form");
    const providerReviewsList = document.getElementById("provider-reviews-list");
    const providerBookingsList = document.getElementById("provider-bookings-list");
    const clientBookingsList = document.getElementById("client-bookings-list");
    const dashboardHeroAvatar = document.getElementById("dashboard-hero-avatar");
    const dashboardHeroKicker = document.getElementById("dashboard-hero-kicker");
    const dashboardHeroRoleBadge = document.getElementById("dashboard-hero-role-badge");
    const dashboardHeroActivityBadge = document.getElementById("dashboard-hero-activity-badge");
    const dashboardHeroSupportBadge = document.getElementById("dashboard-hero-support-badge");
    const dashboardCompletionRing = document.getElementById("dashboard-completion-ring");
    const dashboardCompletionValue = document.getElementById("dashboard-completion-value");
    const dashboardCompletionTitle = document.getElementById("dashboard-completion-title");
    const dashboardCompletionText = document.getElementById("dashboard-completion-text");
    const dashboardTabBookingsLabel = document.getElementById("dashboard-tab-bookings-label");
    const dashboardTabCreateLabel = document.getElementById("dashboard-tab-create-label");
    const dashboardTabBookingsBadge = document.getElementById("dashboard-tab-bookings-badge");
    const dashboardTabConversationsBadge = document.getElementById("dashboard-tab-conversations-badge");
    const dashboardTabReviewsBadge = document.getElementById("dashboard-tab-reviews-badge");
    const dashboardLogoutButton = document.getElementById("dashboard-logout-button");
    const providerBookingsFilters = document.getElementById("provider-bookings-filters");
    const clientBookingsFilters = document.getElementById("client-bookings-filters");
    const conversationsList = document.getElementById("conversations-list");
    const conversationThread = document.getElementById("conversation-thread");
    const conversationTitle = document.getElementById("conversation-title");
    const conversationMeta = document.getElementById("conversation-meta");
    const conversationBookingLink = document.getElementById("conversation-booking-link");
    const conversationEmptyState = document.getElementById("conversation-empty-state");
    const conversationMessages = document.getElementById("conversation-messages");
    const conversationForm = document.getElementById("conversation-form");
    const conversationInput = document.getElementById("conversation-input");
    const conversationImageInput = document.getElementById("conversation-image");
    const conversationImagePreview = document.getElementById("conversation-image-preview");
    const messagesSummary = document.getElementById("messages-summary");
    const messagesUnreadPill = document.getElementById("messages-unread-pill");
    const paymentSummaryPopup = document.getElementById("payment-summary-popup");
    const paymentSummaryContent = document.getElementById("payment-summary-content");
    const paymentSummaryClose = document.getElementById("payment-summary-close");
    const paymentSummaryConfirm = document.getElementById("payment-summary-confirm");
    const photoPreview = document.getElementById("provider-photo-preview");
    const clientProfileCard = document.getElementById("client-profile-card");
    const clientProfileForm = document.getElementById("client-profile-form");
    const clientPhotoInput = document.getElementById("client-photo");
    const clientPhotoPreview = document.getElementById("client-photo-preview");
    const securityCard = document.getElementById("security-card");
    const twoFactorStatus = document.getElementById("two-factor-status");
    const trustStatus = document.getElementById("trust-status");
    const phoneVerificationRequestForm = document.getElementById("phone-verification-request-form");
    const phoneVerificationConfirmForm = document.getElementById("phone-verification-confirm-form");
    const phoneVerificationCopy = document.getElementById("phone-verification-copy");
    const phoneVerificationDebugNote = document.getElementById("phone-verification-debug-note");
    const twoFactorSetupBox = document.getElementById("two-factor-setup-box");
    const twoFactorQr = document.getElementById("two-factor-qr");
    const twoFactorSecret = document.getElementById("two-factor-secret");
    const twoFactorEnableForm = document.getElementById("two-factor-enable-form");
    const twoFactorDisableForm = document.getElementById("two-factor-disable-form");
    const twoFactorStartButton = document.getElementById("two-factor-start-button");
    const twoFactorConfirmButton = document.getElementById("two-factor-confirm-button");
    const availableDateInput = document.getElementById("market-available-date");
    const availableTimeInput = document.getElementById("market-available-time");
    const weeklyAvailabilityBox = document.getElementById("provider-weekly-availability");
    const blockedRangesBox = document.getElementById("provider-blocked-ranges");
    const addBlockedRangeButton = document.getElementById("provider-add-block-range");
    const tabButtons = Array.from(document.querySelectorAll("[data-dashboard-tab]"));
    const tabPanels = Array.from(document.querySelectorAll("[data-dashboard-panel]"));
    const roleScopedTabButtons = Array.from(document.querySelectorAll("[data-dashboard-scope]"));
    
    // Overview cards
    const overviewStats = document.getElementById("overview-stats");
    const overviewMyBookings = document.getElementById("overview-my-bookings");
    const overviewMyBookingsPreview = document.getElementById("overview-my-bookings-preview");
    const overviewUnreadMessages = document.getElementById("overview-unread-messages");
    const overviewMessagesPreview = document.getElementById("overview-messages-preview");
    const overviewPendingBookings = document.getElementById("overview-pending-bookings");
    const overviewBookingsPreview = document.getElementById("overview-bookings-preview");
    const overviewNewReviews = document.getElementById("overview-new-reviews");
    const overviewReviewsPreview = document.getElementById("overview-reviews-preview");
    const overviewSavedItems = document.getElementById("overview-saved-items");
    const overviewSavedItemsPreview = document.getElementById("overview-saved-items-preview");
    const favoriteProvidersCard = document.getElementById("favorite-providers-card");
    const favoriteProvidersList = document.getElementById("favorite-providers-list");
    const savedOffersCard = document.getElementById("saved-offers-card");
    const savedOffersList = document.getElementById("saved-offers-list");

    if (!title || !roleText || !form || !myItems) {
      return;
    }

    let currentUser = null;
    let editingItem = null;
    let currentProviderProfile = null;
    let currentOfferMedia = [];
    let currentConversationId = null;
    let currentConversations = [];
    let currentConversationPollTimer = null;
    let currentConversationImage = null;
    let currentPaymentSummaryBookingId = null;
    let currentTwoFactorSetupActive = false;
    let currentPhoneVerificationPending = false;
    let lastKnownUnreadCount = 0;
    let bookingFilterState = {
      provider: "all",
      client: "all"
    };
    let currentBlockedRanges = [];
    const weekdayLabels = ["Neděle", "Pondělí", "Úterý", "Středa", "Čtvrtek", "Pátek", "Sobota"];

    function renderDashboardAvatar(photoUrl = "", fallbackName = "") {
      if (!dashboardHeroAvatar) {
        return;
      }

      const safeName = String(fallbackName || currentUser?.name || "Uživatel").trim();
      const initial = escapeHtml((safeName || "U").charAt(0).toUpperCase());

      dashboardHeroAvatar.innerHTML = photoUrl
        ? `<img src="${escapeHtml(photoUrl)}" alt="Profilová fotka ${escapeHtml(safeName || "uživatele")}" />`
        : `<span class="profile-dashboard-avatar-initial">${initial}</span>`;
    }

    function setDashboardBadge(element, value) {
      if (!element) {
        return;
      }

      const count = Number(value || 0);
      element.textContent = String(count);
      element.classList.toggle("hidden", count <= 0);
    }

    function getCompletionStats(checks = []) {
      const total = checks.length;
      const completed = checks.filter(([, isDone]) => Boolean(isDone)).length;
      const percent = total ? Math.round((completed / total) * 100) : 0;
      return { completed, total, percent };
    }

    function getDashboardChecklistConfig(market) {
      if (currentUser?.role === "poptavajici") {
        return {
          title: "Checklist Klienta",
          description: "Vyplněný profil a první aktivita ti usnadní domluvu s Barbery.",
          completeMessage: "Tvůj účet je kompletní. Můžeš snadněji navazovat domluvu s Barbery.",
          checks: [
            ["Profilová fotka", Boolean(market.clientProfile?.profile_photo_url)],
            ["Město", Boolean(market.clientProfile?.city)],
            ["Telefon", Boolean(market.clientProfile?.phone)],
            ["O mně", Boolean(market.clientProfile?.bio)],
            ["První poptávka", Boolean(market.myRequests?.length)],
            ["První rezervace", Boolean(market.clientBookings?.length)]
          ]
        };
      }

      return {
        title: "Checklist profilu",
        description: "Silný profil se lépe porovnává ve výsledcích a působí důvěryhodněji.",
        completeMessage: "Tvůj účet je kompletní. Profil je připravený a může působit důvěryhodněji ve výsledcích.",
        checks: [
          ["Profilová fotka", Boolean(market.profile?.profile_photo_url)],
          ["Město", Boolean(market.profile?.city)],
          ["Telefon", Boolean(market.profile?.phone)],
          ["Bio", Boolean(market.profile?.bio)],
          ["Dojezd nebo oblast poskytování", Boolean(market.profile?.travel_km || market.profile?.service_area)],
          ["První nabídka", Boolean(market.myOffers?.length)],
          ["Žádost o ověření", ["pending_review", "approved"].includes(market.profile?.verification_status)],
          ["Schválení adminem", market.profile?.verification_status === "approved"]
        ]
      };
    }

    function syncDashboardNavigationForRole() {
      if (!currentUser) {
        return;
      }

      const isProvider = currentUser.role === "nabizejici";

      roleScopedTabButtons.forEach((button) => {
        const scope = button.dataset.dashboardScope;
        const shouldShow = scope === "provider" ? isProvider : scope === "client" ? !isProvider : true;
        button.classList.toggle("hidden", !shouldShow);
      });

      if (dashboardTabBookingsLabel) {
        dashboardTabBookingsLabel.textContent = isProvider ? "Příchozí rezervace" : "Moje rezervace";
      }

      if (dashboardTabCreateLabel) {
        dashboardTabCreateLabel.textContent = isProvider ? "Nová nabídka" : "Nová poptávka";
      }
    }

    function renderDashboardHero(market, onboardingConfig) {
      if (!currentUser) {
        return;
      }

      const isProvider = currentUser.role === "nabizejici";
      const profile = isProvider ? (market.profile || {}) : (market.clientProfile || {});
      const unreadCount = Number(market.unreadConversationCount || 0);
      const bookingsCount = isProvider
        ? Number(market.pendingBookingsCount || 0)
        : Number((market.clientBookings || []).length);
      const tertiaryCount = isProvider
        ? Number(market.newReviewsCount || 0)
        : Number((market.savedOffers || []).length + (market.favoriteProviders || []).length);
      const completion = getCompletionStats(onboardingConfig?.checks || []);

      renderDashboardAvatar(profile.profile_photo_url || "", currentUser.name || "");

      if (dashboardHeroKicker) {
        dashboardHeroKicker.textContent = isProvider ? "Barberský dashboard" : "Klientský dashboard";
      }

      if (dashboardHeroRoleBadge) {
        dashboardHeroRoleBadge.textContent = isProvider ? "Barber účet" : "Klient účet";
      }

      if (dashboardHeroActivityBadge) {
        dashboardHeroActivityBadge.textContent = isProvider
          ? `${bookingsCount} nových rezervací`
          : `${bookingsCount} rezervací`;
      }

      if (dashboardHeroSupportBadge) {
        dashboardHeroSupportBadge.textContent = isProvider
          ? `${tertiaryCount} nových recenzí`
          : `${tertiaryCount} uložených položek`;
      }

      if (dashboardCompletionRing) {
        dashboardCompletionRing.style.setProperty("--completion-angle", `${Math.max(0, Math.min(100, completion.percent)) * 3.6}deg`);
      }

      if (dashboardCompletionValue) {
        dashboardCompletionValue.textContent = `${completion.percent}%`;
      }

      if (dashboardCompletionTitle) {
        dashboardCompletionTitle.textContent = completion.percent >= 100
          ? "Profil připraven"
          : completion.percent >= 70
            ? "Jsi skoro hotový"
            : "Doplň pár detailů";
      }

      if (dashboardCompletionText) {
        dashboardCompletionText.textContent = completion.percent >= 100
          ? (isProvider
              ? "Profil je kompletní a připravený na nové rezervace."
              : "Profil je kompletní a připravený na rychlejší domluvu s Barbery.")
          : `${completion.completed} z ${completion.total} bodů checklistu je hotovo.`;
      }

      setDashboardBadge(dashboardTabBookingsBadge, bookingsCount);
      setDashboardBadge(dashboardTabConversationsBadge, unreadCount);
      setDashboardBadge(dashboardTabReviewsBadge, isProvider ? tertiaryCount : 0);
    }

    if (marketTitleInput) {
      initAutocomplete(
        marketTitleInput,
        [
          "Klasický pánský střih",
          "Střih + mytí vlasů ( pokud je u klienta možnost)",
          "Střih + styling",
          "Úprava vousů",
          "Holení břitvou",
          "Kompletní balíček (vlasy + vousy)",
          "Kontury / line-up (rychlá úprava detailů)",
          "Dětský střih",
          "Domácí VIP servis (delší čas + full péče)",
          "Barvení vlasů / vousů",
          "Odstranění chloupků voskem (nos, uši)",
          "Masáž hlavy",
          "Styling na event (svatba, focení, večer)",
          "Expresní střih (rychlovka do X minut)"
        ],
        "market-title-list"
      );
    }

    if (marketMetaInput) {
      initAutocomplete(
        marketMetaInput,
        [
          "500 Kč",
          "800 Kč",
          "1 000 Kč",
          "1 500 Kč",
          "2 000 Kč",
          "2 500 Kč",
          "3 000 Kč",
          "5 000 Kč"
        ],
        "market-price-list"
      );
    }

    if (marketCityInput) {
      initLocationAutocomplete(marketCityInput, "market-city-list");
    }

    if (availableDateInput && window.flatpickr) {
      window.flatpickr(availableDateInput, {
        altInput: true,
        altFormat: "j. n. Y",
        dateFormat: "Y-m-d",
        minDate: "today",
        locale: "cs"
      });
    }

    if (availableTimeInput) {
      const options = [];

      for (let hour = 0; hour <= 23; hour += 1) {
        for (let minute = 0; minute < 60; minute += 5) {
          options.push(`${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`);
        }
      }

      initAutocomplete(availableTimeInput, options, "market-available-time-list");
    }

    async function refreshCurrentUserState() {
      const data = await requestJson("/api/me");
      currentUser = data.user;
      renderTwoFactorState();
      renderTrustState();
      return currentUser;
    }

    function buildAvailableAtValue() {
      const dateValue = String(availableDateInput?.value || "").trim();
      const timeValue = String(availableTimeInput?.value || "").trim();

      if (!dateValue && !timeValue) {
        return "";
      }

      if (!dateValue || !timeValue) {
        throw new Error("Vyplň datum i čas dostupnosti.");
      }

      if (!/^\d{2}:\d{2}$/.test(timeValue)) {
        throw new Error("Zadej čas ve formátu HH:MM.");
      }

      const [hours, minutes] = timeValue.split(":").map(Number);

      if (!Number.isInteger(hours) || !Number.isInteger(minutes) || hours > 23 || minutes > 59) {
        throw new Error("Zadej platný čas.");
      }

      return `${dateValue}T${timeValue}`;
    }

    async function readFileAsDataUrl(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.addEventListener("load", () => resolve(String(reader.result || "")));
        reader.addEventListener("error", () => reject(new Error("Soubor se nepodařilo načíst.")));
        reader.readAsDataURL(file);
      });
    }

    function formatCzkFromCents(amountCents) {
      return `${(Math.max(0, Number(amountCents) || 0) / 100).toLocaleString("cs-CZ")} Kč`;
    }

    // Dýško drží popup ve stavu, ať ho může přepočítat bez dotazu na server.
    let selectedTipCents = 0;
    let lastPaymentSummary = null;

    const TIP_PRESETS_CENTS = [0, 5000, 10000, 20000];

    function closePaymentSummaryPopup() {
      currentPaymentSummaryBookingId = null;
      // Dýško je volba pro konkrétní rezervaci, u další musí začínat na nule.
      selectedTipCents = 0;
      lastPaymentSummary = null;

      if (!paymentSummaryPopup) {
        return;
      }

      paymentSummaryPopup.classList.add("hidden");
      paymentSummaryPopup.setAttribute("aria-hidden", "true");
      document.body.classList.remove("has-register-popup");
    }

    function openPaymentSummaryPopup() {
      if (!paymentSummaryPopup) {
        return;
      }

      paymentSummaryPopup.classList.remove("hidden");
      paymentSummaryPopup.setAttribute("aria-hidden", "false");
      document.body.classList.add("has-register-popup");
    }

    function renderPaymentSummaryContent(data) {
      if (!paymentSummaryContent || !paymentSummaryConfirm) {
        return;
      }

      lastPaymentSummary = data;
      const summary = data.summary || {};
      const booking = data.booking || {};
      // Wallet kryje jen službu — dýško se k doplatku vždycky přičítá.
      const serviceRemainderCents = Number(
        summary.serviceRemainderCents !== undefined
          ? summary.serviceRemainderCents
          : summary.remainingAmountCents || 0
      );
      const remainingWithTipCents = serviceRemainderCents + selectedTipCents;
      const coveredByWallet = serviceRemainderCents === 0;
      const needsStripe = remainingWithTipCents > 0;
      const canProceed = (coveredByWallet && !needsStripe) || data.stripeEnabled;
      const ctaLabel = needsStripe ? "Pokračovat do Stripe" : "Zaplatit z walletu";
      const note = !needsStripe
        ? "Celá rezervace se uhradí z walletu a rezervace se rovnou označí jako zaplacená."
        : data.stripeEnabled
          ? "Wallet se použije na službu automaticky. Dýško se platí kartou."
          : "Pro doplatek kartou chybí Stripe konfigurace na serveru.";

      const tipButtons = TIP_PRESETS_CENTS
        .map((cents) => `
          <button
            type="button"
            class="button ghost tip-preset${cents === selectedTipCents ? " is-active" : ""}"
            data-tip-cents="${cents}"
          >${cents === 0 ? "Bez dýška" : escapeHtml(formatCzkFromCents(cents))}</button>
        `)
        .join("");

      paymentSummaryContent.innerHTML = `
        <article class="payment-summary-card">
          <div>
            <p class="provider-name">${escapeHtml(booking.offerTitle || "Rezervace")}</p>
            ${booking.requestedAt ? `<p class="card-meta compact-text">${escapeHtml(formatDateTime(booking.requestedAt))}</p>` : ""}
            ${booking.paymentExpiresAt ? `<p class="card-meta compact-text">Platbu dokonči do ${escapeHtml(formatDateTime(booking.paymentExpiresAt))}</p>` : ""}
          </div>
          <div class="payment-summary-breakdown">
            <div class="payment-summary-line">
              <span>Celkem</span>
              <strong>${escapeHtml(formatCzkFromCents(summary.totalAmountCents))}</strong>
            </div>
            <div class="payment-summary-line">
              <span>Použito z walletu</span>
              <strong>${escapeHtml(formatCzkFromCents(summary.walletAppliedCents))}</strong>
            </div>
            <div class="payment-summary-line">
              <span>Dýško pro barbera</span>
              <strong>${escapeHtml(formatCzkFromCents(selectedTipCents))}</strong>
            </div>
            <div class="payment-summary-line">
              <span>${needsStripe ? "Doplatek kartou" : "Zbývá doplatit"}</span>
              <strong>${escapeHtml(formatCzkFromCents(remainingWithTipCents))}</strong>
            </div>
          </div>
          <div class="payment-tip-picker">
            <p class="card-meta compact-text">Chceš barberovi přidat dýško?</p>
            <div class="payment-tip-presets">${tipButtons}</div>
            <label for="payment-tip-custom">Vlastní částka v Kč</label>
            <input
              id="payment-tip-custom"
              type="number"
              min="0"
              max="5000"
              step="10"
              inputmode="numeric"
              value="${selectedTipCents ? selectedTipCents / 100 : ""}"
              placeholder="0"
            />
          </div>
          <p class="payment-summary-note">${escapeHtml(note)}</p>
          ${
            summary.hasReservedWalletAmount
              ? `<span class="meta-pill">Wallet část už je pro tuhle rezervaci rezervovaná</span>`
              : ""
          }
        </article>
      `;

      paymentSummaryConfirm.textContent = ctaLabel;
      paymentSummaryConfirm.disabled = !canProceed;

      paymentSummaryContent.querySelectorAll("[data-tip-cents]").forEach((button) => {
        button.addEventListener("click", () => {
          selectedTipCents = Number(button.dataset.tipCents) || 0;
          renderPaymentSummaryContent(lastPaymentSummary);
        });
      });

      const customTipInput = paymentSummaryContent.querySelector("#payment-tip-custom");
      if (customTipInput) {
        customTipInput.addEventListener("change", () => {
          const koruny = Math.max(0, Math.min(5000, Math.round(Number(customTipInput.value) || 0)));
          selectedTipCents = koruny * 100;
          renderPaymentSummaryContent(lastPaymentSummary);
        });
      }
    }

    async function startBookingPayment(bookingId) {
      const data = await requestJson(`/api/bookings/${bookingId}/checkout-session`, {
        method: "POST",
        body: JSON.stringify({ tipAmountCents: selectedTipCents })
      });

      if (data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
        return;
      }

      closePaymentSummaryPopup();
      setBoxMessage(messageBox, data.message || "Rezervace už nevyžaduje platbu.");
      await loadMarketData();
    }

    async function openBookingPaymentSummary(bookingId) {
      const data = await requestJson(`/api/bookings/${bookingId}/payment-summary`);

      if (data.paymentRequired === false && !data.summary) {
        setBoxMessage(messageBox, data.message || "Rezervace už nevyžaduje platbu.");
        await loadMarketData();
        return;
      }

      currentPaymentSummaryBookingId = bookingId;
      renderPaymentSummaryContent(data);
      openPaymentSummaryPopup();
    }

    function resetConversationImagePicker() {
      currentConversationImage = null;

      if (conversationImageInput) {
        conversationImageInput.value = "";
      }

      if (conversationImagePreview) {
        conversationImagePreview.innerHTML = "";
        conversationImagePreview.classList.add("hidden");
      }
    }

    [paymentSummaryClose, paymentSummaryConfirm].forEach((button) => {
      if (!button) {
        return;
      }

      button.addEventListener("click", async () => {
        if (button === paymentSummaryClose) {
          closePaymentSummaryPopup();
          return;
        }

        if (!currentPaymentSummaryBookingId) {
          return;
        }

        paymentSummaryConfirm.disabled = true;

        try {
          await startBookingPayment(currentPaymentSummaryBookingId);
        } catch (error) {
          setBoxMessage(messageBox, error.message, true);
          paymentSummaryConfirm.disabled = false;
        }
      });
    });

    if (paymentSummaryPopup) {
      paymentSummaryPopup.addEventListener("click", (event) => {
        if (event.target.hasAttribute("data-payment-summary-close")) {
          closePaymentSummaryPopup();
        }
      });

      document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && !paymentSummaryPopup.classList.contains("hidden")) {
          closePaymentSummaryPopup();
        }
      });
    }

    function renderConversationImagePreview(dataUrl) {
      if (!conversationImagePreview) {
        return;
      }

      if (!dataUrl) {
        conversationImagePreview.innerHTML = "";
        conversationImagePreview.classList.add("hidden");
        return;
      }

      conversationImagePreview.innerHTML = `
        <div class="conversation-image-preview-card">
          <img src="${escapeHtml(dataUrl)}" alt="Náhled fotky do zprávy" class="conversation-image-thumb" />
          <button type="button" class="button small ghost" data-conversation-image-clear>Odebrat fotku</button>
        </div>
      `;
      conversationImagePreview.classList.remove("hidden");
    }

    async function createOfferMediaItem(file) {
      const isImage = file.type.startsWith("image/");
      const isVideo = file.type.startsWith("video/");
      const allowedTypes = ["image/jpeg", "image/png", "image/webp", "video/mp4", "video/webm", "video/quicktime"];

      if (!allowedTypes.includes(file.type) || (!isImage && !isVideo)) {
        throw new Error("Média nabídky musí být JPG, PNG, WEBP, MP4, WEBM nebo MOV.");
      }

      if (isImage && file.size > 5 * 1024 * 1024) {
        throw new Error("Obrázek nabídky může mít maximálně 5 MB.");
      }

      if (isVideo && file.size > 50 * 1024 * 1024) {
        throw new Error("Video nabídky může mít maximálně 50 MB.");
      }

      return {
        mediaType: isVideo ? "video" : "image",
        mimeType: file.type,
        previewUrl: await readFileAsDataUrl(file),
        source: "new"
      };
    }

    function renderOfferMediaPreview() {
      if (!offerMediaPreview) {
        return;
      }

      if (!currentOfferMedia.length) {
        offerMediaPreview.innerHTML = createEmptyState("Zatím nemáš přidané žádné fotky ani video k nabídce.");
        return;
      }

      offerMediaPreview.innerHTML = currentOfferMedia
        .map((item, index) => {
          const src = item.previewUrl || item.fileUrl || "";
          const mediaMarkup = item.mediaType === "video"
            ? `<video class="offer-media-thumb" src="${escapeHtml(src)}" muted playsinline preload="metadata"></video>`
            : `<img class="offer-media-thumb" src="${escapeHtml(src)}" alt="Médium nabídky ${index + 1}" loading="lazy" />`;

          return `
            <article class="offer-media-item">
              <div class="offer-media-thumb-wrap">
                ${mediaMarkup}
              </div>
              <div class="card-meta-row">
                <span class="meta-pill">${item.mediaType === "video" ? "Video" : "Fotka"} ${index === 0 ? "• hlavní vizuál" : ""}</span>
                <button type="button" class="button small ghost" data-offer-media-remove="${index}">Odebrat</button>
              </div>
            </article>
          `;
        })
        .join("");
    }

    function renderPhotoPreview(photoUrl) {
      if (!photoPreview) {
        return;
      }

      renderDashboardAvatar(photoUrl || "", currentUser?.name || "");
      photoPreview.innerHTML = photoUrl
        ? `<img class="provider-avatar" src="${escapeHtml(photoUrl)}" alt="Profilová fotka" />`
        : createEmptyState("Zatím nemáš nahranou profilovou fotku.");
    }

    function getVerificationStatusMeta(status) {
      if (status === "approved") {
        return {
          badge: "Schváleno",
          badgeClass: "success",
          description: "Tvůj barber profil je schválený a může se veřejně zobrazovat ve vyhledávání i na detailu."
        };
      }

      if (status === "pending_review") {
        return {
          badge: "Čeká na schválení",
          badgeClass: "warning",
          description: "Žádost byla odeslaná administrátorovi. Do schválení profil a nabídky neuvidí veřejnost."
        };
      }

      if (status === "rejected") {
        return {
          badge: "Zamítnuto",
          badgeClass: "error",
          description: "Žádost byla zamítnuta. Uprav podklady a pošli ji znovu."
        };
      }

      return {
        badge: "Není odesláno",
        badgeClass: "",
        description: "Dokud nepošleš žádost a admin ji neschválí, barber profil se nebude veřejně zobrazovat."
      };
    }

    function syncVerificationMethodFields() {
      if (!verificationMethodSelect) {
        return;
      }

      const method = verificationMethodSelect.value;
      const usesIco = method === "ico";
      const verificationDocumentInput = providerVerificationForm?.elements?.verificationDocument;

      if (verificationIcoFields) {
        verificationIcoFields.classList.toggle("hidden", !usesIco);
      }

      if (verificationDocumentFields) {
        verificationDocumentFields.classList.toggle("hidden", usesIco);
      }

      if (verificationDocumentInput) {
        verificationDocumentInput.required = !usesIco && !currentProviderProfile?.verification_document_url;
      }
    }

    function renderVerificationIntroVideoPreview(profile) {
      if (!verificationIntroVideoPreview) {
        return;
      }

      if (!profile?.verification_intro_video_url) {
        verificationIntroVideoPreview.innerHTML = "";
        return;
      }

      verificationIntroVideoPreview.innerHTML = `
        <div class="verification-media-preview-card">
          <video
            class="verification-media-preview-video"
            src="${escapeHtml(profile.verification_intro_video_url)}"
            controls
            preload="metadata"
            playsinline
          ></video>
          <div class="card-meta-row">
            <span class="card-meta">Aktuální video pro schválení</span>
            <a
              href="${escapeHtml(profile.verification_intro_video_url)}"
              class="button small ghost"
              target="_blank"
              rel="noopener noreferrer"
            >Otevřít video</a>
          </div>
        </div>
      `;
    }

    function renderProviderVerification(profile) {
      currentProviderProfile = profile || null;

      if (!providerVerificationStatus) {
        return;
      }

      const meta = getVerificationStatusMeta(profile?.verification_status);
      const methodLabel = {
        ico: "IČO",
        certificate: "Certifikát z barber kurzu",
        school: "Vyučení kadeřník / kadeřnice"
      }[profile?.verification_method] || "Zatím neuvedeno";
      const requestedAt = profile?.verification_requested_at
        ? `Odesláno ${formatDateTime(profile.verification_requested_at)}`
        : "";
      const reviewedAt = profile?.verification_reviewed_at
        ? `Vyřízeno ${formatDateTime(profile.verification_reviewed_at)}`
        : "";
      const rejectionReason = profile?.verification_rejection_reason
        ? `<p class="card-meta"><strong>Důvod zamítnutí:</strong> ${escapeHtml(profile.verification_rejection_reason)}</p>`
        : "";
      const companyId = profile?.company_id_number
        ? `<span class="meta-pill">IČO ${escapeHtml(profile.company_id_number)}</span>`
        : "";
      const documentLink = profile?.verification_document_url
        ? `<a href="${escapeHtml(profile.verification_document_url)}" class="button small ghost" target="_blank" rel="noopener noreferrer">Otevřít doklad</a>`
        : "";
      const introVideoLink = profile?.verification_intro_video_url
        ? `<a href="${escapeHtml(profile.verification_intro_video_url)}" class="button small ghost" target="_blank" rel="noopener noreferrer">Otevřít video</a>`
        : "";

      providerVerificationStatus.innerHTML = `
        <article class="verification-status-card">
          <div class="card-meta-row">
            <span class="meta-pill ${meta.badgeClass ? `is-${meta.badgeClass}` : ""}">${escapeHtml(meta.badge)}</span>
            <span class="meta-pill">Metoda: ${escapeHtml(methodLabel)}</span>
            ${companyId}
          </div>
          <p class="muted">${escapeHtml(meta.description)}</p>
          ${requestedAt ? `<p class="card-meta">${escapeHtml(requestedAt)}</p>` : ""}
          ${reviewedAt ? `<p class="card-meta">${escapeHtml(reviewedAt)}</p>` : ""}
          ${rejectionReason}
          <div class="card-meta-row">
            ${documentLink}
            ${introVideoLink}
          </div>
        </article>
      `;

      renderVerificationIntroVideoPreview(profile);

      if (providerVerificationForm) {
        providerVerificationForm.classList.toggle(
          "hidden",
          ["approved", "pending_review"].includes(profile?.verification_status)
        );
      }

      if (verificationIntroVideoInput) {
        verificationIntroVideoInput.required = !profile?.verification_intro_video_url;
      }

      syncVerificationMethodFields();
    }

    function activateTab(tabName) {
      tabButtons.forEach((button) => {
        const isActive = button.dataset.dashboardTab === tabName;
        button.setAttribute("aria-selected", String(isActive));
        button.classList.toggle("is-active", isActive);
      });

      tabPanels.forEach((panel) => {
        panel.classList.toggle("hidden", panel.dataset.dashboardPanel !== tabName);
      });
    }

    tabButtons.forEach((button) => {
      button.addEventListener("click", () => activateTab(button.dataset.dashboardTab));
    });

    function syncFormMode() {
      const isEditing = Boolean(editingItem);
      if (formTitle) {
        formTitle.textContent = isEditing
          ? (editingItem.type === "request" ? "Upravit poptávku" : "Upravit nabídku")
          : currentUser.role === "poptavajici" ? "Nová poptávka" : "Nová nabídka";
      }
      if (metaLabel) {
        const isClient = currentUser.role === "poptavajici";
        metaLabel.textContent = isClient ? "Rozpočet" : "Cena";

        // Meze musí sedět na ty serverové (OFFER_PRICE_LIMITS ve validation.js).
        const metaInput = document.getElementById("market-meta");
        if (metaInput) {
          metaInput.placeholder = isClient ? "např. 850 Kč" : "0 – 2000 Kč, např. 850 Kč";
        }
      }
      if (submitButton) {
        submitButton.textContent = isEditing
          ? "Uložit změny"
          : currentUser.role === "poptavajici" ? "Vytvořit poptávku" : "Vytvořit nabídku";
      }
      if (cancelEditButton) {
        cancelEditButton.classList.toggle("hidden", !isEditing);
      }
    }

    function resetMarketForm() {
      editingItem = null;
      currentOfferMedia = [];
      form.reset();
      if (availableDateInput?._flatpickr) {
        availableDateInput._flatpickr.clear();
      }
      if (availableTimeInput) {
        availableTimeInput.value = "";
      }
      if (offerMediaInput) {
        offerMediaInput.value = "";
      }
      renderOfferMediaPreview();
      syncFormMode();
    }

    function populateMarketForm(item, type) {
      editingItem = { id: item.id, type };
      currentOfferMedia = [];
      form.elements.title.value = item.title || "";
      form.elements.description.value = item.description || "";
      form.elements.meta.value = type === "request" ? item.budget || "" : item.price || "";

      if (type === "offer") {
        currentOfferMedia = Array.isArray(item.media)
          ? item.media.map((mediaItem) => ({
              mediaType: mediaItem.media_type,
              mimeType: mediaItem.mime_type || "",
              fileUrl: mediaItem.file_url,
              previewUrl: mediaItem.file_url,
              source: "existing"
            }))
          : [];
        if (form.elements.clientType) {
          form.elements.clientType.value = item.client_type || "both";
        }
        if (form.elements.serviceCategory) {
          form.elements.serviceCategory.value = item.service_category || "haircut";
        }
        if (form.elements.durationMinutes) {
          form.elements.durationMinutes.value = item.duration_minutes || "";
        }
        if (form.elements.priceDetails) {
          form.elements.priceDetails.value = item.price_details || "";
        }
        if (marketCityInput) {
          marketCityInput.value = item.city || "";
        }
        if (item.available_at) {
          const isoValue = String(item.available_at);
          const dateValue = isoValue.slice(0, 10);
          const timeValue = isoValue.slice(11, 16);
          if (availableDateInput?._flatpickr) {
            availableDateInput._flatpickr.setDate(dateValue, true, "Y-m-d");
          } else if (availableDateInput) {
            availableDateInput.value = dateValue;
          }
          if (availableTimeInput) {
            availableTimeInput.value = timeValue;
          }
        } else {
          if (availableDateInput?._flatpickr) {
            availableDateInput._flatpickr.clear();
          } else if (availableDateInput) {
            availableDateInput.value = "";
          }
          if (availableTimeInput) {
            availableTimeInput.value = "";
          }
        }
        renderOfferMediaPreview();
      }

      if (type !== "offer") {
        renderOfferMediaPreview();
      }

      syncFormMode();
      activateTab("create");
      form.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    function renderList(container, items, type, emptyMessage, options = {}) {
      if (!items.length) {
        destroyRequestCarousels(container);
        container.innerHTML = createEmptyState(emptyMessage);
        return;
      }

      destroyRequestCarousels(container);
      container.innerHTML = type === "request"
        ? renderRequestCarousel(items, options)
        : type === "offer"
          ? renderOfferCarousel(items, options)
          : items.map((item) => renderMarketCard(item, type, options)).join("");

      if (type === "request" || type === "offer") {
        initRequestCarousels(container);
      }
    }

    function matchesBookingFilter(item, filterKey) {
      if (!filterKey || filterKey === "all") {
        return true;
      }

      if (filterKey === "pending") {
        return String(item.status || "") === "pending";
      }

      if (filterKey === "completed") {
        return String(item.status || "") === "completed";
      }

      if (filterKey === "requires_payment" || filterKey === "paid") {
        return String(item.payment_status || "") === filterKey;
      }

      return true;
    }

    function applyBookingFilterButtons(scope) {
      const root = scope === "provider" ? providerBookingsFilters : clientBookingsFilters;
      if (!root) {
        return;
      }

      Array.from(root.querySelectorAll("[data-booking-filter]")).forEach((button) => {
        const isActive = button.dataset.bookingFilter === bookingFilterState[scope];
        button.classList.toggle("is-active", isActive);
        button.setAttribute("aria-pressed", isActive ? "true" : "false");
      });
    }

    function renderBookings(container, items, mode, emptyMessage) {
      if (!container) {
        return;
      }

      const scope = mode === "provider" ? "provider" : "client";
      const activeFilter = bookingFilterState[scope] || "all";
      const filteredItems = (items || []).filter((item) => matchesBookingFilter(item, activeFilter));
      applyBookingFilterButtons(scope);

      if (!filteredItems.length) {
        container.innerHTML = createEmptyState(
          activeFilter === "all"
            ? emptyMessage
            : "V tomhle filtru teď není žádná rezervace."
        );
        return;
      }

      container.innerHTML = filteredItems.map((item) => renderBookingCard(item, mode)).join("");
    }

    function renderConversations(conversations = []) {
      if (!conversationsList) {
        return;
      }

      currentConversations = conversations;

      if (!conversations.length) {
        conversationsList.innerHTML = createEmptyState("Zatím nemáš žádnou konverzaci. Otevři chat z rezervace.");
        if (conversationThread) {
          conversationThread.classList.remove("has-active-conversation");
        }
        if (conversationEmptyState) {
          conversationEmptyState.classList.remove("hidden");
        }
        if (conversationMessages) {
          conversationMessages.innerHTML = "";
        }
        return;
      }

      conversationsList.innerHTML = conversations
        .map((conversation) => {
          const lastMessage = String(conversation.last_message_body || "").trim();
          const isActive = Number(conversation.id) === Number(currentConversationId);
          const unreadCount = Number(conversation.unread_count || 0);

          return `
            <button
              type="button"
              class="conversation-preview ${isActive ? "is-active" : ""}"
              data-conversation-id="${escapeHtml(conversation.id)}"
            >
              <span class="conversation-preview-top">
                <span class="conversation-preview-name">${escapeHtml(conversation.counterpart_name || "Konverzace")}</span>
                <span class="meta-pill">${escapeHtml(formatDateTime(conversation.last_message_created_at || conversation.last_message_at || conversation.created_at))}</span>
              </span>
              <span class="conversation-preview-top">
                <span class="conversation-preview-offer">${escapeHtml(conversation.offer_title || "Rezervace")}</span>
                ${unreadCount > 0 ? `<span class="meta-pill is-success">Nové ${escapeHtml(String(unreadCount))}</span>` : ""}
              </span>
              <span class="conversation-preview-body">${escapeHtml(lastMessage || "Zatím bez zpráv. Můžeš napsat první zprávu.")}</span>
            </button>
          `;
        })
        .join("");
    }

    function updateUnreadSummary(conversations = [], options = {}) {
      if (!messagesSummary || !messagesUnreadPill) {
        return;
      }

      const { suppressToast = false } = options;
      const unreadCount = conversations.reduce((sum, item) => sum + Number(item.unread_count || 0), 0);

      messagesSummary.classList.toggle("hidden", unreadCount <= 0);
      messagesUnreadPill.textContent = unreadCount === 1 ? "1 nová zpráva" : `${unreadCount} nových zpráv`;
      setDashboardBadge(dashboardTabConversationsBadge, unreadCount);

      if (!suppressToast && unreadCount > lastKnownUnreadCount) {
        const difference = unreadCount - lastKnownUnreadCount;
        showToast(difference === 1 ? "Máš novou zprávu." : `Máš ${difference} nových zpráv.`, "success");
      }

      lastKnownUnreadCount = unreadCount;
      document.title = unreadCount > 0 ? `(${unreadCount}) Profil` : "Profil";
    }

    function renderConversationMessages(messages = []) {
      if (!conversationMessages) {
        return;
      }

      if (conversationEmptyState) {
        conversationEmptyState.classList.add("hidden");
      }

      if (conversationThread) {
        conversationThread.classList.add("has-active-conversation");
      }

      if (!messages.length) {
        conversationMessages.innerHTML = createEmptyState("Zatím tu nejsou žádné zprávy.");
        return;
      }

      let previousDayKey = "";

      conversationMessages.innerHTML = messages
        .map((item) => {
          const isOwn = Number(item.sender_user_id) === Number(currentUser?.id);
          const createdAt = new Date(item.created_at);
          const dayKey = Number.isNaN(createdAt.getTime()) ? String(item.created_at || "") : `${createdAt.getFullYear()}-${createdAt.getMonth()}-${createdAt.getDate()}`;
          const showDayDivider = dayKey !== previousDayKey;
          previousDayKey = dayKey;
          const imageMarkup = item.image_url
            ? `
              <a href="${escapeHtml(item.image_url)}" target="_blank" rel="noopener noreferrer" class="conversation-image-link">
                <img
                  src="${escapeHtml(item.image_url)}"
                  alt="Fotka ve zprávě"
                  class="conversation-message-image"
                  loading="lazy"
                />
              </a>
            `
            : "";
          const bodyMarkup = item.body
            ? `<p class="conversation-message-body">${escapeHtml(item.body || "")}</p>`
            : "";

          return `
            ${showDayDivider ? `<div class="conversation-day-divider"><span>${escapeHtml(formatDateTime(item.created_at).split(" ").slice(0, 3).join(" "))}</span></div>` : ""}
            <article class="conversation-message-row ${isOwn ? "is-own" : ""}">
              <div class="conversation-avatar" aria-hidden="true">${escapeHtml((isOwn ? "Ty" : item.sender_name || "U").slice(0, 1).toUpperCase())}</div>
              <article class="conversation-message ${isOwn ? "is-own" : ""}">
                <p class="conversation-message-author">${escapeHtml(isOwn ? "Ty" : item.sender_name || "Uživatel")}</p>
                ${imageMarkup}
                ${bodyMarkup}
                <p class="conversation-message-meta">${escapeHtml(formatDateTime(item.created_at))}</p>
              </article>
            </article>
          `;
        })
        .join("");

      conversationMessages.scrollTop = conversationMessages.scrollHeight;
    }

    async function openConversation(conversationId) {
      if (!Number.isInteger(Number(conversationId))) {
        return;
      }

      const payload = await requestJson(`/api/conversations/${conversationId}/messages`);
      currentConversationId = Number(conversationId);

      if (conversationThread) {
        conversationThread.classList.add("has-active-conversation");
      }

      if (conversationEmptyState) {
        conversationEmptyState.classList.add("hidden");
      }

      if (conversationTitle) {
        conversationTitle.textContent = payload.conversation.offer_title || "Konverzace";
      }

      if (conversationMeta) {
        const counterpartName = currentUser?.role === "nabizejici"
          ? payload.conversation.client_name
          : payload.conversation.provider_name;
        conversationMeta.textContent = `${counterpartName || "Kontakt"} • ${payload.conversation.booking_status === "completed" ? "dokončená rezervace" : "rezervace"} • ${formatDateTime(payload.conversation.requested_at)}`;
      }

      if (conversationBookingLink) {
        conversationBookingLink.href = `/offers/${payload.conversation.offer_id}`;
        conversationBookingLink.classList.remove("hidden");
      }

      renderConversationMessages(payload.messages || []);
      updateUnreadSummary(currentConversations, { suppressToast: true });
      await loadConversations({
        preferredConversationId: Number(conversationId),
        keepCurrentSelection: true,
        skipAutoOpen: true
      });
    }

    async function ensureConversationForBookingAndOpen(bookingId) {
      const response = await requestJson("/api/conversations", {
        method: "POST",
        body: JSON.stringify({ bookingId })
      });

      const conversationId = Number(response.conversation?.id);
      await loadConversations({ preferredConversationId: conversationId, skipAutoOpen: true });
      await openConversation(conversationId);
    }

    async function loadConversations(options = {}) {
      if (!messagesCard) {
        return;
      }

      const {
        preferredConversationId = null,
        keepCurrentSelection = false,
        skipAutoOpen = false,
        suppressToast = false
      } = options;

      const data = await requestJson("/api/conversations");
      const conversations = data.conversations || [];
      const nextConversationId = Number.isInteger(Number(preferredConversationId))
        ? Number(preferredConversationId)
        : keepCurrentSelection && Number.isInteger(Number(currentConversationId))
          ? Number(currentConversationId)
          : conversations[0]?.id
            ? Number(conversations[0].id)
            : null;

      renderConversations(conversations);
      updateUnreadSummary(conversations, { suppressToast });

      if (!skipAutoOpen && nextConversationId && conversations.some((item) => Number(item.id) === Number(nextConversationId))) {
        await openConversation(nextConversationId);
      } else if (!nextConversationId) {
        currentConversationId = null;
        if (conversationThread) {
          conversationThread.classList.remove("has-active-conversation");
        }
        if (conversationTitle) {
          conversationTitle.textContent = "Konverzace";
        }
        if (conversationMeta) {
          conversationMeta.textContent = "Vyber konverzaci vlevo a historie zůstane otevřená tady.";
        }
        if (conversationBookingLink) {
          conversationBookingLink.classList.add("hidden");
          conversationBookingLink.removeAttribute("href");
        }
        if (conversationMessages) {
          conversationMessages.innerHTML = "";
        }
        if (conversationEmptyState) {
          conversationEmptyState.classList.remove("hidden");
        }
      }
    }

    function startConversationPolling() {
      if (currentConversationPollTimer) {
        window.clearInterval(currentConversationPollTimer);
      }

      currentConversationPollTimer = window.setInterval(async () => {
        if (document.hidden) {
          return;
        }

        try {
          await loadConversations({
            keepCurrentSelection: true,
            skipAutoOpen: !Number.isInteger(Number(currentConversationId))
          });
        } catch (_) {
          // Silent polling failure, manual refresh paths still work.
        }
      }, 12000);
    }

    function fillProfileForm(profile) {
      if (!profileForm || !profile) {
        return;
      }

      profileForm.elements.phone.value = profile.phone || "";
      profileForm.elements.profilePhotoUrl.value = profile.profile_photo_url || "";
      profileForm.elements.city.value = profile.city || "";
      profileForm.elements.travelKm.value = profile.travel_km || "";
      profileForm.elements.serviceArea.value = profile.service_area || "";
      profileForm.elements.cancellationPolicy.value = profile.cancellation_policy || "";
      profileForm.elements.acceptsPhoneContact.checked = Boolean(profile.accepts_phone_contact);
      profileForm.elements.acceptsEmailContact.checked = Boolean(profile.accepts_email_contact);
      profileForm.elements.slotDurationMinutes.value = profile.slot_duration_minutes || 60;
      profileForm.elements.bufferMinutes.value = profile.buffer_minutes || 0;
      profileForm.elements.minimumNoticeHours.value = profile.minimum_notice_hours || 2;
      profileForm.elements.bio.value = profile.bio || "";
      renderWeeklyAvailability(profile.weekly_availability || []);
      currentBlockedRanges = Array.isArray(profile.blocked_ranges) ? profile.blocked_ranges.slice() : [];
      renderBlockedRanges();
      renderPhotoPreview(profile.profile_photo_url || "");
    }

    function renderWeeklyAvailability(items = []) {
      if (!weeklyAvailabilityBox) {
        return;
      }

      const map = new Map(
        items.map((item) => [Number(item.weekday), item])
      );

      weeklyAvailabilityBox.innerHTML = weekdayLabels.map((label, weekday) => {
        const item = map.get(weekday);
        const enabled = Boolean(item);
        return `
          <div class="availability-row">
            <label class="check-row">
              <input type="checkbox" data-availability-enabled="${weekday}" ${enabled ? "checked" : ""} />
              <span>${escapeHtml(label)}</span>
            </label>
            <input type="time" data-availability-start="${weekday}" value="${escapeHtml(item?.start_time || "09:00")}" />
            <input type="time" data-availability-end="${weekday}" value="${escapeHtml(item?.end_time || "17:00")}" />
          </div>
        `;
      }).join("");
    }

    function getWeeklyAvailabilityPayload() {
      return weekdayLabels.flatMap((_, weekday) => {
        const enabled = weeklyAvailabilityBox?.querySelector(`[data-availability-enabled="${weekday}"]`)?.checked;
        const start = weeklyAvailabilityBox?.querySelector(`[data-availability-start="${weekday}"]`)?.value;
        const end = weeklyAvailabilityBox?.querySelector(`[data-availability-end="${weekday}"]`)?.value;

        if (!enabled || !start || !end) {
          return [];
        }

        return [{
          weekday,
          start_time: start,
          end_time: end
        }];
      });
    }

    function renderBlockedRanges() {
      if (!blockedRangesBox) {
        return;
      }

      if (!currentBlockedRanges.length) {
        blockedRangesBox.innerHTML = createEmptyState("Zatím nemáš přidané žádné blokace času.");
        return;
      }

      blockedRangesBox.innerHTML = currentBlockedRanges.map((item, index) => `
        <article class="card">
          <div class="card-body">
            <div class="card-meta-row">
              <span class="meta-pill">${escapeHtml(formatDateTime(item.starts_at || item.startsAt))}</span>
              <span class="meta-pill">${escapeHtml(formatDateTime(item.ends_at || item.endsAt))}</span>
            </div>
            ${item.reason ? `<p class="card-meta">${escapeHtml(item.reason)}</p>` : ""}
            <button type="button" class="button small ghost" data-remove-blocked-range="${index}">Odebrat blokaci</button>
          </div>
        </article>
      `).join("");
    }

    renderWeeklyAvailability([]);
    renderBlockedRanges();

    function fillClientProfileForm(profile) {
      if (!clientProfileForm) return;
      clientProfileForm.elements.phone.value = profile?.phone || "";
      clientProfileForm.elements.clientPhotoUrl.value = profile?.profile_photo_url || "";
      clientProfileForm.elements.city.value = profile?.city || "";
      clientProfileForm.elements.bio.value = profile?.bio || "";
      renderDashboardAvatar(profile?.profile_photo_url || "", currentUser?.name || "");
      if (clientPhotoPreview) {
        clientPhotoPreview.innerHTML = profile?.profile_photo_url
          ? `<img class="provider-avatar" src="${escapeHtml(profile.profile_photo_url)}" alt="Profilová fotka" />`
          : createEmptyState("Zatím nemáš nahranou profilovou fotku.");
      }
    }

    function renderTwoFactorState() {
      if (!securityCard || !twoFactorStatus || !currentUser) {
        return;
      }

      const isEnabled = Boolean(currentUser.twoFactorEnabled);
      const adminBadge = currentUser.isAdmin ? `<span class="meta-pill">Admin účet</span>` : "";

      twoFactorStatus.innerHTML = `
        <article class="verification-status-card">
          <div class="card-meta-row">
            <span class="meta-pill ${isEnabled ? "is-success" : "is-warning"}">
              ${escapeHtml(isEnabled ? "2FA aktivní" : "2FA vypnuté")}
            </span>
            ${adminBadge}
          </div>
          <p class="muted">
            ${escapeHtml(
              isEnabled
                ? "Při každém přihlášení budeš po heslu zadávat i kód z autentikátoru."
                : "Zapni si TOTP autentikátor pro bezpečnější přihlášení do účtu."
            )}
          </p>
        </article>
      `;

      if (twoFactorEnableForm) {
        twoFactorEnableForm.classList.toggle("hidden", isEnabled);
      }

      if (twoFactorDisableForm) {
        twoFactorDisableForm.classList.toggle("hidden", !isEnabled);
      }

      if (twoFactorSetupBox) {
        twoFactorSetupBox.classList.toggle("hidden", isEnabled || !currentTwoFactorSetupActive);
      }

      if (twoFactorConfirmButton) {
        twoFactorConfirmButton.classList.toggle("hidden", isEnabled || !currentTwoFactorSetupActive);
      }

      if (twoFactorStartButton) {
        twoFactorStartButton.classList.toggle("hidden", isEnabled || currentTwoFactorSetupActive);
      }
    }

    function renderTrustState() {
      if (!trustStatus || !currentUser) {
        return;
      }

      const badges = [
        currentUser.emailVerified ? `<span class="meta-pill is-success">Ověřený e-mail</span>` : `<span class="meta-pill">E-mail čeká na ověření</span>`,
        currentUser.phoneVerified ? `<span class="meta-pill is-success">Ověřený telefon</span>` : `<span class="meta-pill">Telefon neověřený</span>`,
        currentUser.role === "nabizejici"
          ? currentUser.trustBadges?.verifiedBarber
            ? `<span class="meta-pill is-success">Schválený barber</span>`
            : `<span class="meta-pill">Barber čeká na schválení</span>`
          : ""
      ].filter(Boolean).join("");

      trustStatus.innerHTML = `
        <article class="verification-status-card">
          <div class="card-meta-row">${badges}</div>
          <p class="muted">
            ${escapeHtml(
              currentUser.phone
                ? `Aktuální telefon pro trust vrstvu: ${currentUser.phone}.`
                : "Telefon zatím na účtu nemáš. Přidej ho do profilu a pak ho ověř."
            )}
          </p>
        </article>
      `;

      if (phoneVerificationCopy) {
        phoneVerificationCopy.textContent = currentUser.phone
          ? currentUser.phoneVerified
            ? `Telefon ${currentUser.phone} už je ověřený.`
            : `Na číslo ${currentUser.phone} připravíme ověřovací kód.`
          : "Nejdřív si ulož telefon do profilu. Pak ti připravíme ověřovací kód.";
      }

      if (phoneVerificationRequestForm) {
        phoneVerificationRequestForm.classList.toggle("hidden", !currentUser.phone || currentUser.phoneVerified);
      }

      if (phoneVerificationConfirmForm) {
        phoneVerificationConfirmForm.classList.toggle("hidden", !currentPhoneVerificationPending || currentUser.phoneVerified);
      }

      if (phoneVerificationDebugNote) {
        phoneVerificationDebugNote.classList.toggle("hidden", !phoneVerificationDebugNote.textContent);
      }
    }

    function resetTwoFactorSetupUi() {
      currentTwoFactorSetupActive = false;

      if (twoFactorQr) {
        twoFactorQr.src = "";
        twoFactorQr.classList.add("hidden");
      }

      if (twoFactorSecret) {
        twoFactorSecret.value = "";
      }

      if (twoFactorEnableForm?.elements?.token) {
        twoFactorEnableForm.elements.token.value = "";
      }

      if (twoFactorDisableForm?.elements?.token) {
        twoFactorDisableForm.elements.token.value = "";
      }

      renderTwoFactorState();
    }

    function resetPhoneVerificationUi() {
      currentPhoneVerificationPending = false;

      if (phoneVerificationConfirmForm?.elements?.code) {
        phoneVerificationConfirmForm.elements.code.value = "";
      }

      if (phoneVerificationDebugNote) {
        phoneVerificationDebugNote.textContent = "";
        phoneVerificationDebugNote.classList.add("hidden");
      }

      renderTrustState();
    }

    function renderOnboarding(config) {
      if (!onboardingList) {
        return;
      }

      const {
        title,
        description,
        completeMessage,
        checks
      } = config;

      const isComplete = checks.every(([, done]) => done);

      if (onboardingTitle) {
        onboardingTitle.textContent = title;
      }

      if (onboardingDescription) {
        onboardingDescription.textContent = description;
      }

      if (onboardingComplete) {
        onboardingComplete.textContent = completeMessage;
        onboardingComplete.classList.toggle("hidden", !isComplete);
      }

      onboardingList.classList.toggle("hidden", isComplete);

      onboardingList.innerHTML = checks
        .map(
          ([label, done]) => `
            <div class="check-item ${done ? "is-complete" : ""}">
              <span class="check-dot" aria-hidden="true">✓</span>
              <span>${escapeHtml(label)}</span>
            </div>
          `
        )
        .join("");
    }

    function renderFavoriteProviders(items = []) {
      if (!favoriteProvidersCard || !favoriteProvidersList) {
        return;
      }

      favoriteProvidersCard.classList.toggle("hidden", currentUser.role !== "poptavajici");

      if (!items.length) {
        favoriteProvidersList.innerHTML = createEmptyState("Zatím tu nemáš žádné oblíbené barbary.");
        return;
      }

      favoriteProvidersList.innerHTML = items.map((provider) => {
        const avatar = provider.profile_photo_url
          ? `<img class="provider-avatar" src="${escapeHtml(provider.profile_photo_url)}" alt="${escapeHtml(provider.name || "Barber")}" loading="lazy" />`
          : `<span class="provider-avatar placeholder-avatar">${escapeHtml(String(provider.name || "B").charAt(0).toUpperCase())}</span>`;
        const rating = Number(provider.average_rating || 0) > 0
          ? renderRating(provider.average_rating, provider.review_count)
          : `<span class="muted">Zatím bez hodnocení</span>`;

        return `
          <article class="market-item">
            <div class="market-card-header">
              <div class="provider-head-main">
                ${avatar}
                <div class="market-card-copy">
                  <p class="provider-name">${escapeHtml(provider.name || "Barber")}</p>
                  <p class="card-meta compact-text">${escapeHtml(provider.city || "Město neuvedeno")}</p>
                </div>
              </div>
              <span class="result-badge request-badge">Oblíbený</span>
            </div>
            <div class="card-body">
              <div class="card-meta-row trust-badge-row">
                ${provider.email_verified ? `<span class="meta-pill is-success">Ověřený e-mail</span>` : ""}
                ${provider.phone_verified_at ? `<span class="meta-pill is-success">Ověřený telefon</span>` : ""}
                ${provider.verification_status === "approved" ? `<span class="meta-pill is-success">Schválený barber</span>` : ""}
              </div>
              ${provider.bio ? `<p class="market-description">${escapeHtml(provider.bio)}</p>` : ""}
              <div class="card-meta-row">
                ${provider.travel_km ? `<span class="meta-pill">Dojezd ${escapeHtml(Number(provider.travel_km).toLocaleString("cs-CZ"))} km</span>` : ""}
                ${provider.service_area ? `<span class="meta-pill">${escapeHtml(provider.service_area)}</span>` : ""}
              </div>
              <p class="rating-line">${rating}</p>
              <div class="card-meta-row">
                <a href="/providers/${encodeURIComponent(provider.user_id)}" class="button small">Otevřít profil</a>
              </div>
            </div>
          </article>
        `;
      }).join("");
    }

    function renderSavedOffers(items = []) {
      if (!savedOffersCard || !savedOffersList) {
        return;
      }

      savedOffersCard.classList.toggle("hidden", currentUser.role !== "poptavajici");
      renderList(savedOffersList, items, "offer", "Zatím tu nemáš žádné uložené nabídky.", {
        showBookingForm: currentUser.role === "poptavajici",
        bookingState: currentUser.role === "poptavajici" ? "active" : "provider"
      });
    }

    function renderReviews(reviews) {
      if (!providerReviewsList) {
        return;
      }

      if (!reviews.length) {
        providerReviewsList.innerHTML = createEmptyState("Zatím nemáš žádné recenze.");
        return;
      }

      providerReviewsList.innerHTML = reviews
        .map(
          (review) => `
            <article class="review-item">
              <h3>${renderRating(review.rating, 0)}</h3>
              <p>${escapeHtml(review.comment)}</p>
              <p class="card-meta">Autor: ${escapeHtml(review.author_name)}</p>
              <p class="card-meta">Přidáno: ${escapeHtml(formatDateTime(review.created_at))}</p>
            </article>
          `
        )
        .join("");
    }

    function formatMetricValue(value, suffix = "") {
      return `${Number(value || 0).toLocaleString("cs-CZ")}${suffix}`;
    }

    function renderProviderStats(stats, days) {
      if (!providerStatsKpis || !providerStatsChart || !providerStatsOffers) {
        return;
      }

      const periodLabel = { 1: "dnes", 7: "za 7 dní", 14: "za 14 dní", 30: "za 30 dní" }[days] || "za 30 dní";
      const chartHeading = document.getElementById("provider-stats-chart-label");
      if (chartHeading) chartHeading.textContent = `Views ${periodLabel}`;

      if (!stats || !stats.summary || !stats.summary.total_offers) {
        providerStatsKpis.innerHTML = "";
        providerStatsChart.innerHTML = createEmptyState("Jakmile zveřejníš nabídku a někdo ji otevře, začne se tu zobrazovat trend.");
        providerStatsOffers.innerHTML = createEmptyState("Zatím nemáš nabídky s aktivitou.");
        return;
      }

      const kpis = [
        ["Nabídky", formatMetricValue(stats.summary.total_offers)],
        ["Zobrazení", formatMetricValue(stats.summary.total_views)],
        ["Rezervace", formatMetricValue(stats.summary.active_bookings)],
        ["Konverze", formatMetricValue(stats.summary.conversion_rate, " %")]
      ];

      providerStatsKpis.innerHTML = kpis
        .map(
          ([label, value]) => `
            <article class="stats-kpi-card">
              <p class="stats-kpi-label">${escapeHtml(label)}</p>
              <p class="stats-kpi-value">${escapeHtml(value)}</p>
            </article>
          `
        )
        .join("");

      const chartData = stats.chart;
      const maxViews = Math.max(...chartData.map((item) => Number(item.views || 0)), 1);
      const W = 600;
      const H = 140;
      const PAD = { top: 12, right: 12, bottom: 32, left: 28 };
      const innerW = W - PAD.left - PAD.right;
      const innerH = H - PAD.top - PAD.bottom;
      const n = chartData.length;

      const xPos = (i) => PAD.left + (n <= 1 ? innerW / 2 : (i / (n - 1)) * innerW);
      const yPos = (v) => PAD.top + innerH - (Number(v || 0) / maxViews) * innerH;

      const points = chartData.map((item, i) => [xPos(i), yPos(item.views)]);
      const polyline = points.map(([x, y]) => `${x},${y}`).join(" ");
      const fillPath = `M ${points[0][0]},${PAD.top + innerH} ` +
        points.map(([x, y]) => `L ${x},${y}`).join(" ") +
        ` L ${points[points.length - 1][0]},${PAD.top + innerH} Z`;

      // x-axis labels: show ~5 evenly
      const labelStep = Math.max(1, Math.floor((n - 1) / 4));
      const labelIndices = new Set(
        Array.from({ length: 5 }, (_, k) => Math.min(Math.round(k * (n - 1) / 4), n - 1))
      );

      const xLabels = chartData.map((item, i) => {
        if (!labelIndices.has(i)) return "";
        const d = new Date(item.day);
        return `<text x="${xPos(i)}" y="${H - 4}" text-anchor="middle" class="chart-axis-label">${d.getDate()}.${d.getMonth() + 1}.</text>`;
      }).join("");

      // y-axis: 3 lines
      const yGridLines = [0, 0.5, 1].map((frac) => {
        const y = PAD.top + innerH - frac * innerH;
        const val = Math.round(frac * maxViews);
        return `
          <line x1="${PAD.left}" y1="${y}" x2="${W - PAD.right}" y2="${y}" class="chart-grid-line" />
          <text x="${PAD.left - 4}" y="${y + 4}" text-anchor="end" class="chart-axis-label">${val}</text>
        `;
      }).join("");

      const dotElements = points.map(([x, y], i) => {
        const label = (() => { const d = new Date(chartData[i].day); return `${d.getDate()}.${d.getMonth() + 1}.`; })();
        return `<circle cx="${x}" cy="${y}" r="4" class="chart-dot" data-tip="${label}: ${chartData[i].views} zobrazení" />`;
      }).join("");

      providerStatsChart.innerHTML = `
        <div class="chart-svg-wrap">
          <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" class="chart-svg" aria-hidden="true">
            <defs>
              <linearGradient id="chartFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="var(--gold)" stop-opacity="0.28"/>
                <stop offset="100%" stop-color="var(--gold)" stop-opacity="0.02"/>
              </linearGradient>
            </defs>
            ${yGridLines}
            <path d="${fillPath}" fill="url(#chartFill)" />
            <polyline points="${polyline}" fill="none" stroke="var(--gold)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
            ${dotElements}
            ${xLabels}
          </svg>
          <div class="chart-tooltip hidden" id="chart-tooltip"></div>
        </div>
      `;

      // Tooltip on hover
      providerStatsChart.querySelectorAll(".chart-dot").forEach((dot) => {
        const tooltip = providerStatsChart.querySelector("#chart-tooltip");
        dot.addEventListener("mouseenter", (e) => {
          if (!tooltip) return;
          tooltip.textContent = dot.dataset.tip;
          tooltip.classList.remove("hidden");
        });
        dot.addEventListener("mousemove", (e) => {
          if (!tooltip) return;
          const rect = providerStatsChart.getBoundingClientRect();
          tooltip.style.left = `${e.clientX - rect.left + 12}px`;
          tooltip.style.top = `${e.clientY - rect.top - 28}px`;
        });
        dot.addEventListener("mouseleave", () => {
          if (tooltip) tooltip.classList.add("hidden");
        });
      });

      providerStatsOffers.innerHTML = stats.offers.length
        ? stats.offers
            .slice(0, 6)
            .map(
              (offer) => `
                <article class="stats-offer-item">
                  <div>
                    <h3 class="stats-offer-title"><a href="/offers/${offer.id}">${escapeHtml(offer.title)}</a></h3>
                    <p class="card-meta">Vloženo ${escapeHtml(formatDateTime(offer.created_at))}</p>
                  </div>
                  <div class="card-meta-row">
                    <span class="meta-pill">Views ${escapeHtml(String(offer.total_views))}</span>
                    <span class="meta-pill">30 dní ${escapeHtml(String(offer.views_30d))}</span>
                    <span class="meta-pill">Rezervace ${escapeHtml(String(offer.active_bookings))}</span>
                    <span class="meta-pill">Konverze ${escapeHtml(String(offer.conversion_rate))} %</span>
                  </div>
                </article>
              `
            )
            .join("")
        : createEmptyState("Zatím nemáš nabídky s aktivitou.");
    }

    function renderBillingSummaryCards(items = [], note = "") {
      if (!providerCreditsSummary) {
        return;
      }

      providerCreditsSummary.innerHTML = `
        <div class="stats-kpi-grid billing-kpi-grid">
          ${items.map((item) => `
            <article class="stats-kpi-card">
              <p class="stats-kpi-label">${escapeHtml(item.label)}</p>
              <p class="stats-kpi-value">${escapeHtml(item.value)}</p>
            </article>
          `).join("")}
        </div>
        ${note ? `<p class="muted">${escapeHtml(note)}</p>` : ""}
      `;
    }

    function getWalletReasonLabel(reason) {
      const labels = {
        booking_payment: "Platba rezervace z walletu",
        booking_refund: "Refund rezervace do walletu",
        booking_payment_expired: "Vrácení po expiraci platby"
      };

      return labels[String(reason || "")] || String(reason || "Wallet pohyb");
    }

    function renderBillingHistory(entries = [], emptyMessage = "Zatím tu nejsou žádné platební pohyby.") {
      if (!billingHistoryList) {
        return;
      }

      if (!entries.length) {
        billingHistoryList.innerHTML = createEmptyState(emptyMessage);
        return;
      }

      billingHistoryList.innerHTML = entries.map((entry) => `
        <article class="market-item">
          <div class="market-card-header">
            <div class="market-card-copy">
              <p class="provider-name">${escapeHtml(entry.title)}</p>
              <p class="card-meta compact-text">${escapeHtml(entry.subtitle)}</p>
            </div>
            <span class="meta-pill ${escapeHtml(entry.badgeClass || "")}">${escapeHtml(entry.badge)}</span>
          </div>
          <div class="card-body">
            <div class="card-meta-row">
              ${entry.pills.map((pill) => `<span class="meta-pill ${escapeHtml(pill.className || "")}">${escapeHtml(pill.label)}</span>`).join("")}
            </div>
            ${entry.note ? `<p class="card-meta compact-text">${escapeHtml(entry.note)}</p>` : ""}
            ${entry.href ? `<div class="card-meta-row"><a href="${escapeHtml(entry.href)}" class="button small ghost">Otevřít detail nabídky</a></div>` : ""}
          </div>
        </article>
      `).join("");
    }

    function renderProviderBilling(profile, bookings = []) {
      if (billingOverviewTitle) {
        billingOverviewTitle.textContent = "Příjmy, platby a kredity";
      }

      if (billingHistoryTitle) {
        billingHistoryTitle.textContent = "Platební historie rezervací";
      }

      const paidBookings = bookings.filter((item) => String(item.payment_status || "") === "paid");
      const refundedBookings = bookings.filter((item) => String(item.payment_status || "") === "refunded");
      const pendingPaymentBookings = bookings.filter((item) => String(item.payment_status || "") === "requires_payment");
      const paidVolumeCents = paidBookings.reduce((sum, item) => sum + Number(item.deposit_amount_cents || 0), 0);
      const refundedVolumeCents = refundedBookings.reduce((sum, item) => sum + Number(item.refund_amount_cents || 0), 0);
      const pendingVolumeCents = pendingPaymentBookings.reduce((sum, item) => {
        const total = Number(item.deposit_amount_cents || 0);
        const wallet = Number(item.wallet_applied_cents || 0);
        return sum + Math.max(0, total - wallet);
      }, 0);
      const creditsBalance = Number(profile?.credits_balance || 0);
      const totalCreditsEarned = Number(profile?.credits_total_earned || 0);

      renderBillingSummaryCards(
        [
          { label: "Zaplaceno klienty", value: formatCzkFromCents(paidVolumeCents) },
          { label: "Čeká na úhradu", value: formatCzkFromCents(pendingVolumeCents) },
          { label: "Refundováno", value: formatCzkFromCents(refundedVolumeCents) },
          { label: "Aktuální kredity", value: Number(creditsBalance).toLocaleString("cs-CZ", { maximumFractionDigits: 2 }) },
          { label: "Celkem kreditů", value: Number(totalCreditsEarned).toLocaleString("cs-CZ", { maximumFractionDigits: 2 }) }
        ],
        "Kredity se připíšou po oboustranném potvrzení dokončení rezervace. Přehled níže ukazuje, co už klient zaplatil, co čeká na platbu a co bylo refundováno."
      );

      const history = bookings
        .filter((item) => ["requires_payment", "paid", "refunded", "failed"].includes(String(item.payment_status || "")))
        .slice()
        .sort((a, b) => {
          const aTime = new Date(a.paid_at || a.refunded_at || a.payment_expires_at || a.payment_required_at || a.created_at).getTime();
          const bTime = new Date(b.paid_at || b.refunded_at || b.payment_expires_at || b.payment_required_at || b.created_at).getTime();
          return bTime - aTime;
        })
        .map((item) => {
          const totalAmountCents = Number(item.deposit_amount_cents || 0);
          const walletAppliedCents = Number(item.wallet_applied_cents || 0);
          const stripeCents = Math.max(0, totalAmountCents - walletAppliedCents);

          return {
            title: item.offer_title || "Rezervace",
            subtitle: `${item.client_name || "Klient"} • ${formatDateTime(item.requested_at || item.created_at)}`,
            badge: window.appShared.getBookingPaymentStatusLabel(item.payment_status) || "Platba",
            badgeClass: window.appShared.getBookingPaymentBadgeClass(item.payment_status),
            pills: [
              { label: `Celkem ${formatCzkFromCents(totalAmountCents)}` },
              walletAppliedCents > 0 ? { label: `Wallet ${formatCzkFromCents(walletAppliedCents)}` } : null,
              stripeCents > 0 ? { label: `Stripe ${formatCzkFromCents(stripeCents)}` } : null,
              item.paid_at ? { label: `Zaplaceno ${formatDateTime(item.paid_at)}` } : null,
              item.refunded_at ? { label: `Refund ${formatDateTime(item.refunded_at)}` } : null,
              item.payment_expires_at && item.payment_status === "requires_payment" ? { label: `Uhradit do ${formatDateTime(item.payment_expires_at)}` } : null
            ].filter(Boolean),
            note: item.refund_reason
              ? `Důvod refundu: ${item.refund_reason}`
              : item.payment_status === "requires_payment"
                ? "Termín je potvrzený a čeká na doplacení od klienta."
                : "",
            href: `/offers/${item.offer_id}`
          };
        });

      renderBillingHistory(history, "Zatím tu nejsou žádné platby nebo refundy od klientů.");
    }

    function renderClientBilling(profile, bookings = [], transactions = []) {
      if (billingOverviewTitle) {
        billingOverviewTitle.textContent = "Platby, wallet a refundy";
      }

      if (billingHistoryTitle) {
        billingHistoryTitle.textContent = "Historie plateb a walletu";
      }

      const paidBookings = bookings.filter((item) => ["paid", "refunded"].includes(String(item.payment_status || "")));
      const pendingPaymentBookings = bookings.filter((item) => String(item.payment_status || "") === "requires_payment");
      const paidVolumeCents = paidBookings.reduce((sum, item) => sum + Number(item.deposit_amount_cents || 0), 0);
      const refundedVolumeCents = bookings.reduce((sum, item) => sum + Number(item.refund_amount_cents || 0), 0);
      const walletUsedCents = transactions
        .filter((item) => item.direction === "debit")
        .reduce((sum, item) => sum + Number(item.amount_cents || 0), 0);
      const walletBalanceCents = Number(profile?.wallet_balance_cents || 0);
      const dueCents = pendingPaymentBookings.reduce((sum, item) => {
        const total = Number(item.deposit_amount_cents || 0);
        const wallet = Number(item.wallet_applied_cents || 0);
        return sum + Math.max(0, total - wallet);
      }, 0);

      renderBillingSummaryCards(
        [
          { label: "Zaplacené rezervace", value: formatCzkFromCents(paidVolumeCents) },
          { label: "Čeká na doplacení", value: formatCzkFromCents(dueCents) },
          { label: "Refundováno", value: formatCzkFromCents(refundedVolumeCents) },
          { label: "Použito z walletu", value: formatCzkFromCents(walletUsedCents) },
          { label: "Zůstatek walletu", value: formatCzkFromCents(walletBalanceCents) }
        ],
        "Když admin vrátí platbu do walletu, můžeš ji použít na další rezervaci. Pokud wallet nestačí na celou částku, zbytek se doplatí přes Stripe."
      );

      const bookingHistory = bookings
        .filter((item) => ["requires_payment", "paid", "refunded", "failed"].includes(String(item.payment_status || "")))
        .map((item) => {
        const totalAmountCents = Number(item.deposit_amount_cents || 0);
        const walletAppliedCents = Number(item.wallet_applied_cents || 0);
        const stripeCents = Math.max(0, totalAmountCents - walletAppliedCents);

        return {
          title: item.offer_title || "Rezervace",
          subtitle: `${item.provider_name || "Barber"} • ${formatDateTime(item.requested_at || item.created_at)}`,
          badge: window.appShared.getBookingPaymentStatusLabel(item.payment_status) || "Rezervace",
          badgeClass: window.appShared.getBookingPaymentBadgeClass(item.payment_status),
          pills: [
            totalAmountCents > 0 ? { label: `Celkem ${formatCzkFromCents(totalAmountCents)}` } : null,
            walletAppliedCents > 0 ? { label: `Wallet ${formatCzkFromCents(walletAppliedCents)}` } : null,
            stripeCents > 0 && ["paid", "requires_payment", "refunded"].includes(String(item.payment_status || "")) ? { label: `Stripe ${formatCzkFromCents(stripeCents)}` } : null,
            item.paid_at ? { label: `Zaplaceno ${formatDateTime(item.paid_at)}` } : null,
            item.refunded_at ? { label: `Refund ${formatDateTime(item.refunded_at)}` } : null,
            item.payment_expires_at && item.payment_status === "requires_payment" ? { label: `Uhradit do ${formatDateTime(item.payment_expires_at)}` } : null
          ].filter(Boolean),
          note: item.refund_reason
            ? `Důvod refundu: ${item.refund_reason}`
            : item.payment_status === "failed"
              ? "Platba vypršela nebo nebyla dokončená včas."
              : "",
          href: `/offers/${item.offer_id}`,
          sortAt: new Date(item.paid_at || item.refunded_at || item.payment_expires_at || item.created_at).getTime()
        };
      });

      const walletHistory = transactions.map((item) => ({
        title: item.offer_title || "Wallet pohyb",
        subtitle: item.direction === "credit" ? "Připsání do walletu" : "Použití walletu",
        badge: item.direction === "credit" ? "Wallet +" : "Wallet -",
        badgeClass: item.direction === "credit" ? "is-success" : "is-warning",
        pills: [
          { label: `${item.direction === "credit" ? "+" : "-"} ${formatCzkFromCents(Number(item.amount_cents || 0))}` },
          item.created_at ? { label: formatDateTime(item.created_at) } : null,
          item.reason ? { label: getWalletReasonLabel(item.reason) } : null
        ].filter(Boolean),
        note: item.note || "",
        href: item.booking_id ? `/offers/${item.offer_id || ""}` : "",
        sortAt: new Date(item.created_at).getTime()
      }));

      const history = [...bookingHistory, ...walletHistory]
        .sort((a, b) => b.sortAt - a.sortAt)
        .map(({ sortAt, ...rest }) => rest);

      renderBillingHistory(history, "Zatím tu nejsou žádné platby, refundy ani wallet pohyby.");
    }

    async function loadMarketData() {
      const market = await requestJson("/api/market");
      const onboardingConfig = getDashboardChecklistConfig(market);

      renderDashboardHero(market, onboardingConfig);

      if (requestsList) {
        renderList(requestsList, market.requests, "request", "Zatím nejsou žádné poptávky.", {
          requestActionState: currentUser.role === "nabizejici" ? "provider" : null
        });
      }

      if (offersList) {
        renderList(offersList, market.offers, "offer", "Zatím nejsou žádné nabídky.", {
          showBookingForm: currentUser.role === "poptavajici",
          bookingState: currentUser.role === "poptavajici" ? "active" : "provider"
        });
      }

      // Render overview
      if (overviewStats) {
        const stats = [];
        if (currentUser.role === "nabizejici") {
          const viewsThisMonth = market.providerStats?.thisMonth?.total_views || 0;
          const bookingsThisMonth = market.providerStats?.thisMonth?.total_bookings || 0;
          stats.push(
            { label: "Zobrazení nabídek", value: String(viewsThisMonth) },
            { label: "Rezervace tento měsíc", value: String(bookingsThisMonth) }
          );
        }
        stats.push(
          { label: "Nové zprávy", value: String(market.unreadConversationCount || 0) },
          { label: "Nové rezervace", value: String(market.pendingBookingsCount || 0) }
        );
        if (currentUser.role === "poptavajici") {
          stats.push({ label: "Moje rezervace", value: String((market.clientBookings || []).length) });
        }
        if (currentUser.role === "nabizejici") {
          stats.push({ label: "Nové recenze", value: String(market.newReviewsCount || 0) });
        }
        
        overviewStats.innerHTML = stats
          .map((stat) => `
            <div class="kpi-item">
              <div class="kpi-value">${escapeHtml(stat.value)}</div>
              <div class="kpi-label">${escapeHtml(stat.label)}</div>
            </div>
          `)
          .join("");
      }

      // Render overview unread messages preview
      if (overviewUnreadMessages && overviewMessagesPreview) {
        const unreadConversations = (market.unreadConversations || []).slice(0, 3);
        const hasUnread = unreadConversations.length > 0;
        overviewUnreadMessages.classList.toggle("hidden", !hasUnread);
        
        if (hasUnread) {
          overviewMessagesPreview.innerHTML = unreadConversations
            .map((conv) => `
              <div class="mini-card">
                <p><strong>${escapeHtml(conv.counterpart_name || "Uživatel")}</strong></p>
                <p class="muted">${escapeHtml((conv.last_message || "").substring(0, 60))}...</p>
              </div>
            `)
            .join("");
        }
      }

      // Render overview pending bookings preview
      if (overviewPendingBookings && overviewBookingsPreview) {
        const pendingBookings = (market.pendingBookings || []).slice(0, 3);
        const hasPending = pendingBookings.length > 0;
        overviewPendingBookings.classList.toggle("hidden", !hasPending);
        
        if (hasPending) {
          overviewBookingsPreview.innerHTML = pendingBookings
            .map((booking) => `
              <div class="mini-card">
                <p><strong>${escapeHtml(booking.counterpart_name || "Klient/Barber")}</strong></p>
                <p class="muted">${escapeHtml(booking.offer_title || booking.title || "Rezervace")}</p>
              </div>
            `)
            .join("");
        }
      }

      if (currentUser.role === "poptavajici" && overviewMyBookings && overviewMyBookingsPreview) {
        const clientBookings = (market.clientBookings || []).slice(0, 3);
        const hasClientBookings = clientBookings.length > 0;
        overviewMyBookings.classList.toggle("hidden", !hasClientBookings);

        if (hasClientBookings) {
          overviewMyBookingsPreview.innerHTML = clientBookings
            .map((booking) => renderBookingCard(booking, "client"))
            .join("");
        }
      }

      if (currentUser.role === "poptavajici" && overviewSavedItems && overviewSavedItemsPreview) {
        const savedOffers = market.savedOffers || [];
        const favoriteProviders = market.favoriteProviders || [];
        const hasSavedItems = savedOffers.length > 0 || favoriteProviders.length > 0;
        overviewSavedItems.classList.toggle("hidden", !hasSavedItems);

        if (hasSavedItems) {
          overviewSavedItemsPreview.innerHTML = [
            favoriteProviders.length
              ? `<div class="mini-card"><p><strong>Oblíbení barbeři</strong></p><p class="muted">${escapeHtml(String(favoriteProviders.length))} uložených profilů</p></div>`
              : "",
            savedOffers.length
              ? `<div class="mini-card"><p><strong>Uložené nabídky</strong></p><p class="muted">${escapeHtml(String(savedOffers.length))} služeb k návratu</p></div>`
              : ""
          ].filter(Boolean).join("");
        }
      } else if (overviewSavedItems) {
        overviewSavedItems.classList.add("hidden");
      }

      // Render overview new reviews preview (only for providers)
      if (overviewNewReviews && overviewReviewsPreview && currentUser.role === "nabizejici") {
        const newReviews = (market.newReviews || []).slice(0, 3);
        const hasNew = newReviews.length > 0;
        overviewNewReviews.classList.toggle("hidden", !hasNew);
        
        if (hasNew) {
          overviewReviewsPreview.innerHTML = newReviews
            .map((review) => `
              <div class="mini-card">
                <p><strong>${escapeHtml(review.reviewer_name || "Uživatel")}</strong></p>
                <div class="review-rating">${"⭐".repeat(Math.min(5, Math.max(1, review.rating || 0)))}</div>
                <p class="muted">${escapeHtml((review.content || "").substring(0, 60))}...</p>
              </div>
            `)
            .join("");
        }
      }

      if (currentUser.role === "poptavajici") {
        if (clientBookingsCard) {
          clientBookingsCard.classList.remove("hidden");
        }
        if (providerBookingsCard) {
          providerBookingsCard.classList.add("hidden");
        }
        if (overviewMyBookings) {
          overviewMyBookings.classList.remove("hidden");
        }
        renderList(myItems, market.myRequests, "request", "Zatím jsi nevytvořil žádnou poptávku.", {
          customActions: (item) => `
            <div class="card-meta-row">
              <button type="button" class="button small ghost" data-item-action="edit" data-item-type="request" data-item-id="${escapeHtml(item.id)}">Upravit</button>
              <button type="button" class="button small ghost" data-item-action="delete" data-item-type="request" data-item-id="${escapeHtml(item.id)}">Smazat</button>
            </div>
          `
        });
        renderFavoriteProviders(market.favoriteProviders || []);
        renderSavedOffers(market.savedOffers || []);
        renderBookings(clientBookingsList, market.clientBookings || [], "client", "Zatím nemáš žádné rezervace.");
        renderClientBilling(market.clientProfile || {}, market.clientBookings || [], market.clientWalletTransactions || []);
        fillClientProfileForm(market.clientProfile || null);
        renderOnboarding(onboardingConfig);
      } else {
        if (clientBookingsCard) {
          clientBookingsCard.classList.add("hidden");
        }
        if (providerBookingsCard) {
          providerBookingsCard.classList.remove("hidden");
        }
        if (overviewMyBookings) {
          overviewMyBookings.classList.add("hidden");
        }
        if (overviewSavedItems) {
          overviewSavedItems.classList.add("hidden");
        }
        if (favoriteProvidersCard) {
          favoriteProvidersCard.classList.add("hidden");
        }
        if (savedOffersCard) {
          savedOffersCard.classList.add("hidden");
        }
        renderList(myItems, market.myOffers, "offer", "Zatím jsi nevytvořil žádnou nabídku.", {
          customActions: (item) => `
            <div class="card-meta-row">
              <button type="button" class="button small ghost" data-item-action="edit" data-item-type="offer" data-item-id="${escapeHtml(item.id)}">Upravit</button>
              <button type="button" class="button small ghost" data-item-action="delete" data-item-type="offer" data-item-id="${escapeHtml(item.id)}">Smazat</button>
            </div>
          `
        });
        renderProviderStats(market.providerStats || null, 30);
        renderProviderBilling(market.profile || {}, market.providerBookings || []);
        fillProfileForm(market.profile || {});
        renderProviderVerification(market.profile || {});
        renderOnboarding(onboardingConfig);
        renderReviews(market.myReviews || []);
        renderBookings(providerBookingsList, market.providerBookings || [], "provider", "Zatím nemáš žádné příchozí rezervace.");

        // Period picker
        const periodButtons = document.querySelectorAll(".stats-period-btn");
        periodButtons.forEach((btn) => {
          btn.addEventListener("click", async () => {
            const days = Number(btn.dataset.days);
            periodButtons.forEach((b) => b.classList.remove("is-active"));
            btn.classList.add("is-active");
            try {
              const statsData = await requestJson(`/api/provider-stats?days=${days}`);
              renderProviderStats(statsData.providerStats || null, days);
            } catch (_) {
              // keep current display
            }
          });
        });
      }

      if (messagesCard) {
        messagesCard.classList.remove("hidden");
      }

      await loadConversations({ keepCurrentSelection: true, suppressToast: true });
    }

    try {
      const data = await requestJson("/api/me");
      currentUser = data.user;

      title.textContent = `Ahoj, ${currentUser.name}`;
      roleText.textContent = `Tvůj typ účtu je ${formatRole(currentUser.role)}.`;
      renderDashboardAvatar("", currentUser.name || "");
      syncDashboardNavigationForRole();
      syncFormMode();

      if (offerExtraFields) {
        offerExtraFields.classList.toggle("hidden", currentUser.role !== "nabizejici");
      }

      if (providerProfileCard) {
        providerProfileCard.classList.toggle("hidden", currentUser.role !== "nabizejici");
      }

      if (providerVerificationCard) {
        providerVerificationCard.classList.toggle("hidden", currentUser.role !== "nabizejici");
      }

      if (onboardingCard) {
        onboardingCard.classList.remove("hidden");
      }

      if (providerAnalyticsCard) {
        providerAnalyticsCard.classList.toggle("hidden", currentUser.role !== "nabizejici");
      }

      if (providerCreditsCard) {
        providerCreditsCard.classList.toggle("hidden", !["nabizejici", "poptavajici"].includes(currentUser.role));
      }

      if (providerReviewsCard) {
        providerReviewsCard.classList.toggle("hidden", currentUser.role !== "nabizejici");
      }

      if (providerBookingsCard) {
        providerBookingsCard.classList.toggle("hidden", currentUser.role !== "nabizejici");
      }

      if (clientBookingsCard) {
        clientBookingsCard.classList.toggle("hidden", currentUser.role !== "poptavajici");
      }

      if (clientProfileCard) {
        clientProfileCard.classList.toggle("hidden", currentUser.role !== "poptavajici");
      }

      if (dashboardLogoutButton) {
        dashboardLogoutButton.addEventListener("click", async () => {
          try {
            await requestJson("/api/logout", { method: "POST" });
            window.location.href = "/";
          } catch (logoutError) {
            showToast("Odhlášení se nezdařilo.", "error");
          }
        });
      }

      renderTwoFactorState();
      renderTrustState();

      await loadMarketData();
      startConversationPolling();

      if (urlParams.get("booking") === "created") {
        setBoxMessage(messageBox, "Rezervace byla odeslána a najdeš ji níže v sekci Moje rezervace.");
        urlParams.delete("booking");
        const nextQuery = urlParams.toString();
        window.history.replaceState({}, "", nextQuery ? `/profil?${nextQuery}` : "/profil");
        activateTab("overview");
      } else if (urlParams.get("booking") === "paid") {
        setBoxMessage(messageBox, "Platba proběhla úspěšně. Rezervace je potvrzená a uhrazená.", false);
        urlParams.delete("booking");
        urlParams.delete("session_id");
        const nextQuery = urlParams.toString();
        window.history.replaceState({}, "", nextQuery ? `/profil?${nextQuery}` : "/profil");
        activateTab("overview");
      } else if (urlParams.get("booking") === "payment-cancelled") {
        setBoxMessage(messageBox, "Platba nebyla dokončena. Potvrzenou rezervaci můžeš doplatit později z dashboardu.", true);
        urlParams.delete("booking");
        urlParams.delete("bookingId");
        const nextQuery = urlParams.toString();
        window.history.replaceState({}, "", nextQuery ? `/profil?${nextQuery}` : "/profil");
        activateTab("overview");
      }
    } catch (error) {
      window.location.href = "/login";
      return;
    }

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) {
        loadConversations({
          keepCurrentSelection: true,
          skipAutoOpen: !Number.isInteger(Number(currentConversationId)),
          suppressToast: true
        }).catch(() => {});
      }
    });

    window.addEventListener("beforeunload", () => {
      if (currentConversationPollTimer) {
        window.clearInterval(currentConversationPollTimer);
      }
    });

    if (verificationMethodSelect) {
      syncVerificationMethodFields();
      verificationMethodSelect.addEventListener("change", syncVerificationMethodFields);
    }

    if (verificationIntroVideoInput) {
      verificationIntroVideoInput.addEventListener("change", async () => {
        const file = verificationIntroVideoInput.files?.[0];

        if (!file) {
          renderVerificationIntroVideoPreview(currentProviderProfile);
          return;
        }

        try {
          const previewUrl = await readFileAsDataUrl(file);
          renderVerificationIntroVideoPreview({
            verification_intro_video_url: previewUrl
          });
        } catch (error) {
          setBoxMessage(messageBox, error.message, true);
        }
      });
    }

    if (offerMediaInput) {
      renderOfferMediaPreview();

      offerMediaInput.addEventListener("change", async () => {
        const files = Array.from(offerMediaInput.files || []);

        if (!files.length) {
          return;
        }

        try {
          const nextItems = [];

          for (const file of files) {
            nextItems.push(await createOfferMediaItem(file));
          }

          const combined = [...currentOfferMedia, ...nextItems];
          const videoCount = combined.filter((item) => item.mediaType === "video").length;

          if (combined.length > 6) {
            throw new Error("K nabídce můžeš přidat maximálně 6 souborů.");
          }

          if (videoCount > 1) {
            throw new Error("K nabídce můžeš přidat maximálně jedno video.");
          }

          currentOfferMedia = combined;
          renderOfferMediaPreview();
          offerMediaInput.value = "";
        } catch (error) {
          setBoxMessage(messageBox, error.message, true);
          offerMediaInput.value = "";
        }
      });
    }

    if (offerMediaPreview) {
      offerMediaPreview.addEventListener("click", (event) => {
        const removeButton = event.target.closest("[data-offer-media-remove]");

        if (!removeButton) {
          return;
        }

        const index = Number(removeButton.dataset.offerMediaRemove);

        if (!Number.isInteger(index)) {
          return;
        }

        currentOfferMedia = currentOfferMedia.filter((_, itemIndex) => itemIndex !== index);
        renderOfferMediaPreview();
      });
    }

    if (addBlockedRangeButton) {
      addBlockedRangeButton.addEventListener("click", () => {
        const startsAt = profileForm?.elements?.blockStart?.value || "";
        const endsAt = profileForm?.elements?.blockEnd?.value || "";
        const reason = profileForm?.elements?.blockReason?.value || "";

        if (!startsAt || !endsAt) {
          showToast("Vyplň začátek a konec blokace.", "error");
          return;
        }

        if (new Date(startsAt).getTime() >= new Date(endsAt).getTime()) {
          showToast("Konec blokace musí být po začátku.", "error");
          return;
        }

        currentBlockedRanges.push({
          starts_at: new Date(startsAt).toISOString(),
          ends_at: new Date(endsAt).toISOString(),
          reason: String(reason).trim()
        });
        renderBlockedRanges();
        profileForm.elements.blockStart.value = "";
        profileForm.elements.blockEnd.value = "";
        profileForm.elements.blockReason.value = "";
      });
    }

    if (blockedRangesBox) {
      blockedRangesBox.addEventListener("click", (event) => {
        const button = event.target.closest("[data-remove-blocked-range]");
        if (!button) {
          return;
        }

        const index = Number(button.dataset.removeBlockedRange);
        currentBlockedRanges = currentBlockedRanges.filter((_, itemIndex) => itemIndex !== index);
        renderBlockedRanges();
      });
    }

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      clearBoxMessage(messageBox);

      const previousText = submitButton.textContent;
      submitButton.disabled = true;
      submitButton.textContent = "Ukládám...";

      try {
        const formData = new FormData(form);
        const payload = {
          title: formData.get("title"),
          description: formData.get("description")
        };

        if (currentUser.role === "poptavajici") {
          payload.budget = formData.get("meta");
        } else {
          payload.price = formData.get("meta");
          payload.serviceCategory = formData.get("serviceCategory");
          payload.durationMinutes = formData.get("durationMinutes");
          payload.priceDetails = formData.get("priceDetails");
          payload.clientType = formData.get("clientType");
          payload.city = formData.get("city");
          payload.availableAt = buildAvailableAtValue();
          payload.media = currentOfferMedia.map((item) =>
            item.source === "existing"
              ? {
                  mediaType: item.mediaType,
                  mimeType: item.mimeType,
                  fileUrl: item.fileUrl || item.previewUrl
                }
              : {
                  mediaType: item.mediaType,
                  mimeType: item.mimeType,
                  dataUrl: item.previewUrl
                }
          );
        }

        const isEditing = Boolean(editingItem);
        const endpoint = editingItem
          ? `/${editingItem.type === "request" ? "api/requests" : "api/offers"}/${editingItem.id}`
          : currentUser.role === "poptavajici" ? "/api/requests" : "/api/offers";

        await requestJson(endpoint, {
          method: isEditing ? "PUT" : "POST",
          body: JSON.stringify(payload)
        });

        resetMarketForm();
        setBoxMessage(
          messageBox,
          isEditing
            ? (currentUser.role === "poptavajici" ? "Poptávka byla upravena." : "Nabídka byla upravena.")
            : (currentUser.role === "poptavajici" ? "Poptávka byla uložena." : "Nabídka byla uložena.")
        );
        await loadMarketData();
        activateTab("overview");
      } catch (error) {
        setBoxMessage(messageBox, error.message, true);
      } finally {
        submitButton.disabled = false;
        submitButton.textContent = previousText;
      }
    });

    if (cancelEditButton) {
      cancelEditButton.addEventListener("click", () => {
        resetMarketForm();
        clearBoxMessage(messageBox);
      });
    }

    if (profileForm) {
      profileForm.elements.profilePhoto?.addEventListener("change", async (event) => {
        const file = event.target.files?.[0];
        if (!file) {
          renderPhotoPreview(profileForm.elements.profilePhotoUrl.value || "");
          return;
        }

        try {
          const previewUrl = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.addEventListener("load", () => resolve(String(reader.result || "")));
            reader.addEventListener("error", () => reject(new Error("Soubor se nepodařilo načíst.")));
            reader.readAsDataURL(file);
          });
          renderPhotoPreview(previewUrl);
        } catch (error) {
          setBoxMessage(messageBox, error.message, true);
        }
      });

      profileForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        clearBoxMessage(messageBox);

        const profileSubmitButton = profileForm.querySelector("button[type='submit']");
        const previousText = profileSubmitButton?.textContent || "";
        if (profileSubmitButton) {
          profileSubmitButton.disabled = true;
          profileSubmitButton.textContent = "Ukládám...";
        }

        const formData = new FormData(profileForm);
        const photoFile = formData.get("profilePhoto");
        const payload = {
          phone: String(formData.get("phone") || "").trim(),
          profilePhotoUrl: String(formData.get("profilePhotoUrl") || "").trim(),
          city: String(formData.get("city") || "").trim(),
          bio: String(formData.get("bio") || "").trim(),
          serviceArea: String(formData.get("serviceArea") || "").trim(),
          travelKm: String(formData.get("travelKm") || "").trim(),
          cancellationPolicy: String(formData.get("cancellationPolicy") || "").trim(),
          slotDurationMinutes: String(formData.get("slotDurationMinutes") || "").trim(),
          bufferMinutes: String(formData.get("bufferMinutes") || "").trim(),
          minimumNoticeHours: String(formData.get("minimumNoticeHours") || "").trim(),
          acceptsPhoneContact: profileForm.elements.acceptsPhoneContact.checked,
          acceptsEmailContact: profileForm.elements.acceptsEmailContact.checked,
          weeklyAvailability: getWeeklyAvailabilityPayload(),
          blockedRanges: currentBlockedRanges
        };

        try {
          if (photoFile instanceof File && photoFile.size > 0) {
            const profile = await uploadProviderPhoto(photoFile);
            payload.profilePhotoUrl = profile.profile_photo_url || payload.profilePhotoUrl || "";
            profileForm.elements.profilePhotoUrl.value = payload.profilePhotoUrl;
            renderPhotoPreview(payload.profilePhotoUrl);
          }

          await requestJson("/api/profile", {
            method: "PUT",
            body: JSON.stringify(payload)
          });

          await refreshCurrentUserState();
          profileForm.elements.profilePhoto.value = "";
          setBoxMessage(messageBox, "Profil barbera byl uložen.");
          await loadMarketData();
          activateTab("overview");
        } catch (error) {
          setBoxMessage(messageBox, error.message, true);
        } finally {
          if (profileSubmitButton) {
            profileSubmitButton.disabled = false;
            profileSubmitButton.textContent = previousText;
          }
        }
      });
    }

    if (providerVerificationForm) {
      providerVerificationForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        clearBoxMessage(messageBox);

        const submitBtn = providerVerificationForm.querySelector("button[type='submit']");
        const prevText = submitBtn?.textContent || "";

        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.textContent = "Odesílám...";
        }

        try {
          const formData = new FormData(providerVerificationForm);
          const payload = Object.fromEntries(formData.entries());
          const documentFile = formData.get("verificationDocument");
          const introVideoFile = formData.get("verificationIntroVideo");
          const usesDocument = payload.verificationMethod !== "ico";

          delete payload.verificationDocument;
          delete payload.verificationIntroVideo;

          if (usesDocument && documentFile instanceof File && documentFile.size > 0) {
            payload.documentDataUrl = await readFileAsDataUrl(documentFile);
          } else if (usesDocument && currentProviderProfile?.verification_document_url) {
            payload.verificationDocumentUrl = currentProviderProfile.verification_document_url;
          }

          if (introVideoFile instanceof File && introVideoFile.size > 0) {
            payload.introVideoDataUrl = await readFileAsDataUrl(introVideoFile);
          } else if (currentProviderProfile?.verification_intro_video_url) {
            payload.verificationIntroVideoUrl = currentProviderProfile.verification_intro_video_url;
            payload.verificationIntroVideoMimeType = currentProviderProfile.verification_intro_video_mime_type || "";
          } else {
            throw new Error("Nahraj krátké představovací video pro schválení.");
          }

          await requestJson("/api/provider-verification-request", {
            method: "POST",
            body: JSON.stringify(payload)
          });

          if (providerVerificationForm.elements.verificationDocument) {
            providerVerificationForm.elements.verificationDocument.value = "";
          }
          if (providerVerificationForm.elements.verificationIntroVideo) {
            providerVerificationForm.elements.verificationIntroVideo.value = "";
          }
          setBoxMessage(messageBox, "Žádost o ověření byla odeslána.");
          await loadMarketData();
          activateTab("overview");
        } catch (error) {
          setBoxMessage(messageBox, error.message, true);
        } finally {
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = prevText;
          }
        }
      });
    }

    if (clientProfileForm) {
      if (clientPhotoInput) {
        clientPhotoInput.addEventListener("change", async () => {
          const file = clientPhotoInput.files?.[0];
          if (!file) return;
          try {
            const previewUrl = await new Promise((resolve, reject) => {
              const reader = new FileReader();
              reader.addEventListener("load", () => resolve(String(reader.result || "")));
              reader.addEventListener("error", () => reject(new Error("Soubor se nepodařilo načíst.")));
              reader.readAsDataURL(file);
            });
            if (clientPhotoPreview) {
              clientPhotoPreview.innerHTML = `<img class="provider-avatar" src="${escapeHtml(previewUrl)}" alt="Náhled" />`;
            }
            renderDashboardAvatar(previewUrl, currentUser?.name || "");
          } catch (error) {
            setBoxMessage(messageBox, error.message, true);
          }
        });
      }

      clientProfileForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        clearBoxMessage(messageBox);

        const btn = clientProfileForm.querySelector("button[type='submit']");
        const prevText = btn?.textContent || "";
        if (btn) { btn.disabled = true; btn.textContent = "Ukládám..."; }

        const formData = new FormData(clientProfileForm);
        const payload = Object.fromEntries(formData.entries());
        const photoFile = formData.get("clientPhoto");

        try {
          if (photoFile instanceof File && photoFile.size > 0) {
            const dataUrl = await new Promise((resolve, reject) => {
              const reader = new FileReader();
              reader.addEventListener("load", () => resolve(String(reader.result || "")));
              reader.addEventListener("error", () => reject(new Error("Soubor se nepodařilo načíst.")));
              reader.readAsDataURL(photoFile);
            });
            const uploadResult = await requestJson("/api/client-photo-upload", {
              method: "POST",
              body: JSON.stringify({ imageDataUrl: dataUrl })
            });
            payload.clientPhotoUrl = uploadResult.profile?.profile_photo_url || "";
            if (clientProfileForm.elements.clientPhotoUrl) {
              clientProfileForm.elements.clientPhotoUrl.value = payload.clientPhotoUrl;
            }
            if (clientPhotoPreview && payload.clientPhotoUrl) {
              clientPhotoPreview.innerHTML = `<img class="provider-avatar" src="${escapeHtml(payload.clientPhotoUrl)}" alt="Profilová fotka" />`;
            }
            renderDashboardAvatar(payload.clientPhotoUrl, currentUser?.name || "");
          }

          await requestJson("/api/client-profile", {
            method: "PUT",
            body: JSON.stringify({
              phone: payload.phone || "",
              bio: payload.bio || "",
              city: payload.city || "",
              profilePhotoUrl: payload.clientPhotoUrl || ""
            })
          });

          await refreshCurrentUserState();
          if (clientProfileForm.elements.clientPhoto) clientProfileForm.elements.clientPhoto.value = "";
          setBoxMessage(messageBox, "Profil byl uložen.");
          await loadMarketData();
          activateTab("overview");
        } catch (error) {
          setBoxMessage(messageBox, error.message, true);
        } finally {
          if (btn) { btn.disabled = false; btn.textContent = prevText; }
        }
      });
    }

    if (twoFactorStartButton) {
      twoFactorStartButton.addEventListener("click", async () => {
        clearBoxMessage(messageBox);
        const previousText = twoFactorStartButton.textContent;
        twoFactorStartButton.disabled = true;
        twoFactorStartButton.textContent = "Připravuji...";

        try {
          const data = await requestJson("/api/2fa/setup", {
            method: "POST"
          });

          currentTwoFactorSetupActive = true;

          if (twoFactorQr) {
            twoFactorQr.src = data.qrCodeDataUrl || "";
            twoFactorQr.classList.toggle("hidden", !data.qrCodeDataUrl);
          }

          if (twoFactorSecret) {
            twoFactorSecret.value = data.secret || "";
          }

          renderTwoFactorState();
          setBoxMessage(messageBox, data.message || "QR kód je připravený.");
          twoFactorEnableForm?.elements?.token?.focus();
        } catch (error) {
          setBoxMessage(messageBox, error.message, true);
        } finally {
          twoFactorStartButton.disabled = false;
          twoFactorStartButton.textContent = previousText;
        }
      });
    }

    if (twoFactorEnableForm) {
      twoFactorEnableForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        clearBoxMessage(messageBox);

        const submitButton = twoFactorEnableForm.querySelector("button[type='submit']");
        const previousText = submitButton?.textContent || "";

        if (submitButton) {
          submitButton.disabled = true;
          submitButton.textContent = "Zapínám...";
        }

        try {
          const formData = new FormData(twoFactorEnableForm);
          await requestJson("/api/2fa/enable", {
            method: "POST",
            body: JSON.stringify({
              token: String(formData.get("token") || "").trim()
            })
          });

          currentUser.twoFactorEnabled = true;
          resetTwoFactorSetupUi();
          setBoxMessage(messageBox, "Dvoufázové ověření je zapnuté.");
        } catch (error) {
          setBoxMessage(messageBox, error.message, true);
        } finally {
          if (submitButton) {
            submitButton.disabled = false;
            submitButton.textContent = previousText;
          }
        }
      });
    }

    if (twoFactorDisableForm) {
      twoFactorDisableForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        clearBoxMessage(messageBox);

        const submitButton = twoFactorDisableForm.querySelector("button[type='submit']");
        const previousText = submitButton?.textContent || "";

        if (submitButton) {
          submitButton.disabled = true;
          submitButton.textContent = "Vypínám...";
        }

        try {
          const formData = new FormData(twoFactorDisableForm);
          await requestJson("/api/2fa/disable", {
            method: "POST",
            body: JSON.stringify({
              token: String(formData.get("token") || "").trim(),
              password: String(formData.get("password") || "")
            })
          });

          currentUser.twoFactorEnabled = false;
          resetTwoFactorSetupUi();
          setBoxMessage(messageBox, "Dvoufázové ověření je vypnuté.");
        } catch (error) {
          setBoxMessage(messageBox, error.message, true);
        } finally {
          if (submitButton) {
            submitButton.disabled = false;
            submitButton.textContent = previousText;
          }
        }
      });
    }

    if (phoneVerificationRequestForm) {
      phoneVerificationRequestForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        clearBoxMessage(messageBox);

        const submitButton = phoneVerificationRequestForm.querySelector("button[type='submit']");
        const previousText = submitButton?.textContent || "";

        if (submitButton) {
          submitButton.disabled = true;
          submitButton.textContent = "Připravuji kód...";
        }

        try {
          const data = await requestJson("/api/phone-verification/request", {
            method: "POST"
          });

          currentPhoneVerificationPending = true;

          if (phoneVerificationDebugNote) {
            phoneVerificationDebugNote.textContent = data.devCode
              ? `Dev kód pro ověření telefonu: ${data.devCode}`
              : "";
            phoneVerificationDebugNote.classList.toggle("hidden", !data.devCode);
          }

          renderTrustState();
          setBoxMessage(messageBox, data.message || "Telefonní kód je připravený.");
          phoneVerificationConfirmForm?.elements?.code?.focus();
        } catch (error) {
          setBoxMessage(messageBox, error.message, true);
        } finally {
          if (submitButton) {
            submitButton.disabled = false;
            submitButton.textContent = previousText;
          }
        }
      });
    }

    if (phoneVerificationConfirmForm) {
      phoneVerificationConfirmForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        clearBoxMessage(messageBox);

        const submitButton = phoneVerificationConfirmForm.querySelector("button[type='submit']");
        const previousText = submitButton?.textContent || "";

        if (submitButton) {
          submitButton.disabled = true;
          submitButton.textContent = "Ověřuji telefon...";
        }

        try {
          const formData = new FormData(phoneVerificationConfirmForm);
          await requestJson("/api/phone-verification/verify", {
            method: "POST",
            body: JSON.stringify({
              code: String(formData.get("code") || "").trim()
            })
          });

          await refreshCurrentUserState();
          resetPhoneVerificationUi();
          setBoxMessage(messageBox, "Telefon byl úspěšně ověřen.");
        } catch (error) {
          setBoxMessage(messageBox, error.message, true);
        } finally {
          if (submitButton) {
            submitButton.disabled = false;
            submitButton.textContent = previousText;
          }
        }
      });
    }

    if (conversationImageInput) {
      conversationImageInput.addEventListener("change", async () => {
        const file = conversationImageInput.files?.[0];

        if (!file) {
          resetConversationImagePicker();
          return;
        }

        try {
          if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
            throw new Error("Fotka ve zprávě musí být JPG, PNG nebo WEBP.");
          }

          if (file.size > 5 * 1024 * 1024) {
            throw new Error("Fotka ve zprávě může mít maximálně 5 MB.");
          }

          currentConversationImage = await readFileAsDataUrl(file);
          renderConversationImagePreview(currentConversationImage);
        } catch (error) {
          resetConversationImagePicker();
          setBoxMessage(messageBox, error.message, true);
        }
      });
    }

    if (conversationImagePreview) {
      conversationImagePreview.addEventListener("click", (event) => {
        const clearButton = event.target.closest("[data-conversation-image-clear]");

        if (!clearButton) {
          return;
        }

        resetConversationImagePicker();
      });
    }

    if (providerBookingsList) {
      providerBookingsList.addEventListener("click", async (event) => {
        const openConversationButton = event.target.closest("[data-open-conversation-booking]");

        if (openConversationButton) {
          openConversationButton.disabled = true;

          try {
            await ensureConversationForBookingAndOpen(Number(openConversationButton.dataset.openConversationBooking));
            setBoxMessage(messageBox, "Chat s klientem je otevřený.");
          } catch (error) {
            setBoxMessage(messageBox, error.message, true);
          } finally {
            openConversationButton.disabled = false;
          }
          return;
        }

        const paymentButton = event.target.closest("[data-booking-payment-session]");

        if (paymentButton) {
          paymentButton.disabled = true;

          try {
            await openBookingPaymentSummary(Number(paymentButton.dataset.bookingPaymentSession));
          } catch (error) {
            setBoxMessage(messageBox, error.message, true);
          } finally {
            paymentButton.disabled = false;
          }
          return;
        }

        const reportIssueButton = event.target.closest("[data-report-booking-issue]");

        if (reportIssueButton) {
          const details = window.prompt("Stručně popiš problém s rezervací:");
          if (!details || !details.trim()) {
            return;
          }

          reportIssueButton.disabled = true;

          try {
            await requestJson(`/api/bookings/${reportIssueButton.dataset.reportBookingIssue}/report-issue`, {
              method: "POST",
              body: JSON.stringify({ details: details.trim() })
            });
            setBoxMessage(messageBox, "Problém jsme zaznamenali.");
          } catch (error) {
            setBoxMessage(messageBox, error.message, true);
          } finally {
            reportIssueButton.disabled = false;
          }
          return;
        }

        const button = event.target.closest("[data-booking-action]");

        if (!button) {
          return;
        }

        const confirmed = window.confirm(
          button.dataset.bookingAction === "confirmed"
            ? "Potvrdit tuto rezervaci Barberem?"
            : button.dataset.bookingAction === "provider_completed"
              ? "Opravdu potvrzuješ, že služba proběhla a klient byl ostříhán?"
            : "Opravdu chceš změnit stav této rezervace?"
        );

        if (!confirmed) {
          return;
        }

        button.disabled = true;

        try {
          await requestJson(`/api/bookings/${button.dataset.bookingId}`, {
            method: "PATCH",
            body: JSON.stringify(
              button.dataset.bookingAction === "provider_completed"
                ? { action: button.dataset.bookingAction }
                : { status: button.dataset.bookingAction }
            )
          });

          setBoxMessage(
            messageBox,
            button.dataset.bookingAction === "provider_completed"
              ? "Dokončení služby bylo potvrzeno."
              : button.dataset.bookingAction === "confirmed"
                ? "Termín byl potvrzen. Klient teď dostane výzvu k platbě."
              : "Stav rezervace byl upraven."
          );
          await loadMarketData();
        } catch (error) {
          setBoxMessage(messageBox, error.message, true);
        }
      });
    }

    providerBookingsFilters?.addEventListener("click", async (event) => {
      const button = event.target.closest("[data-booking-filter]");
      if (!button) {
        return;
      }

      bookingFilterState.provider = button.dataset.bookingFilter || "all";
      applyBookingFilterButtons("provider");
      await loadMarketData();
    });

    clientBookingsFilters?.addEventListener("click", async (event) => {
      const button = event.target.closest("[data-booking-filter]");
      if (!button) {
        return;
      }

      bookingFilterState.client = button.dataset.bookingFilter || "all";
      applyBookingFilterButtons("client");
      await loadMarketData();
    });

    function bindClientBookingInteractions(container) {
      if (!container) {
        return;
      }

      function updateInlineReviewStars(form, hoveredValue = null) {
        if (!form) {
          return;
        }

        const selectedValue = Number(form.dataset.selectedRating || 0);
        const stars = Array.from(form.querySelectorAll("[data-booking-review-star]"));

        stars.forEach((star) => {
          const starValue = Number(star.dataset.bookingReviewStar);
          star.classList.toggle("is-hovered", Number.isInteger(hoveredValue) && hoveredValue > 0 && starValue <= hoveredValue);
          star.classList.toggle("is-selected", selectedValue > 0 && starValue <= selectedValue);
        });
      }

      container.addEventListener("mousemove", (event) => {
        const starButton = event.target.closest("[data-booking-review-star]");

        if (!starButton) {
          return;
        }

        const form = starButton.closest("[data-booking-review-form]");
        const hoveredValue = Number(starButton.dataset.bookingReviewStar);
        updateInlineReviewStars(form, hoveredValue);
      });

      container.addEventListener("mouseout", (event) => {
        const starButton = event.target.closest("[data-booking-review-star]");

        if (!starButton) {
          return;
        }

        const form = starButton.closest("[data-booking-review-form]");
        const nextTarget = event.relatedTarget;

        if (form && nextTarget && form.contains(nextTarget)) {
          return;
        }

        updateInlineReviewStars(form, null);
      });

      container.addEventListener("click", async (event) => {
        const starButton = event.target.closest("[data-booking-review-star]");

        if (starButton) {
          const form = starButton.closest("[data-booking-review-form]");
          if (!form) {
            return;
          }

          const selectedValue = Number(starButton.dataset.bookingReviewStar);
          const ratingInput = form.querySelector("[data-booking-review-rating]");

          if (ratingInput) {
            ratingInput.value = String(selectedValue);
          }

          form.dataset.selectedRating = String(selectedValue);
          updateInlineReviewStars(form, null);

          return;
        }

        const openConversationButton = event.target.closest("[data-open-conversation-booking]");

        if (openConversationButton) {
          openConversationButton.disabled = true;

          try {
            await ensureConversationForBookingAndOpen(Number(openConversationButton.dataset.openConversationBooking));
            setBoxMessage(messageBox, "Chat s barberem je otevřený.");
          } catch (error) {
            setBoxMessage(messageBox, error.message, true);
          } finally {
            openConversationButton.disabled = false;
          }
          return;
        }

        const paymentButton = event.target.closest("[data-booking-payment-session]");

        if (paymentButton) {
          paymentButton.disabled = true;

          try {
            await openBookingPaymentSummary(Number(paymentButton.dataset.bookingPaymentSession));
          } catch (error) {
            setBoxMessage(messageBox, error.message, true);
          } finally {
            paymentButton.disabled = false;
          }
          return;
        }

        const reportIssueButton = event.target.closest("[data-report-booking-issue]");

        if (reportIssueButton) {
          const details = window.prompt("Stručně popiš problém s rezervací:");
          if (!details || !details.trim()) {
            return;
          }

          reportIssueButton.disabled = true;

          try {
            await requestJson(`/api/bookings/${reportIssueButton.dataset.reportBookingIssue}/report-issue`, {
              method: "POST",
              body: JSON.stringify({ details: details.trim() })
            });
            setBoxMessage(messageBox, "Problém jsme zaznamenali.");
          } catch (error) {
            setBoxMessage(messageBox, error.message, true);
          } finally {
            reportIssueButton.disabled = false;
          }
          return;
        }

        const button = event.target.closest("[data-booking-action]");

        if (!button) {
          return;
        }

        const confirmed = window.confirm(
          button.dataset.bookingAction === "client_completed"
            ? "Potvrzuješ, že tě barber opravdu ostříhal?"
            : "Opravdu chceš zrušit tuto rezervaci?"
        );

        if (!confirmed) {
          return;
        }

        button.disabled = true;

        try {
          await requestJson(`/api/bookings/${button.dataset.bookingId}`, {
            method: "PATCH",
            body: JSON.stringify(
              button.dataset.bookingAction === "client_completed"
                ? { action: button.dataset.bookingAction }
                : { status: button.dataset.bookingAction }
            )
          });

          setBoxMessage(
            messageBox,
            button.dataset.bookingAction === "client_completed"
              ? "Potvrzení dokončení bylo odesláno barberovi."
              : "Rezervace byla upravena."
          );
          await loadMarketData();
        } catch (error) {
          setBoxMessage(messageBox, error.message, true);
        }
      });
      container.addEventListener("submit", async (event) => {
        const reviewForm = event.target.closest("[data-booking-review-form]");

        if (!reviewForm) {
          return;
        }

        event.preventDefault();

        const ratingInput = reviewForm.querySelector("[data-booking-review-rating]");
        const commentInput = reviewForm.querySelector("textarea[name='comment']");
        const submitButton = reviewForm.querySelector("button[type='submit']");
        const rating = Number(ratingInput?.value || 0);
        const comment = String(commentInput?.value || "").trim();

        if (!rating || rating < 1 || rating > 5) {
          setBoxMessage(messageBox, "Vyber hodnocení 1 až 5 hvězd.", true);
          return;
        }

        const providerUserId = Number(reviewForm.dataset.providerUserId);
        const bookingId = Number(reviewForm.dataset.bookingId);

        submitButton.disabled = true;
        const previousText = submitButton.textContent;
        submitButton.textContent = "Odesílám...";

        try {
          await requestJson("/api/reviews", {
            method: "POST",
            body: JSON.stringify({
              providerUserId,
              bookingId,
              rating,
              comment
            })
          });

          setBoxMessage(messageBox, "Hodnocení bylo odesláno.");
          await loadMarketData();
        } catch (error) {
          setBoxMessage(messageBox, error.message, true);
        } finally {
          submitButton.disabled = false;
          submitButton.textContent = previousText;
        }
      });
    }

    bindClientBookingInteractions(clientBookingsList);
    bindClientBookingInteractions(overviewMyBookingsPreview);

    if (conversationsList) {
      conversationsList.addEventListener("click", async (event) => {
        const button = event.target.closest("[data-conversation-id]");

        if (!button) {
          return;
        }

        try {
          await openConversation(Number(button.dataset.conversationId));
        } catch (error) {
          setBoxMessage(messageBox, error.message, true);
        }
      });
    }

    if (conversationForm) {
      conversationForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        if (!Number.isInteger(Number(currentConversationId))) {
          setBoxMessage(messageBox, "Nejdřív otevři konverzaci.", true);
          return;
        }

        const body = String(conversationInput?.value || "").trim();

        if (!body && !currentConversationImage) {
          setBoxMessage(messageBox, "Napiš zprávu nebo přidej fotku.", true);
          return;
        }

        const submitBtn = conversationForm.querySelector("button[type='submit']");
        const previousText = submitBtn?.textContent || "";

        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.textContent = "Odesílám...";
        }

        try {
          await requestJson(`/api/conversations/${currentConversationId}/messages`, {
            method: "POST",
            body: JSON.stringify({
              body,
              imageDataUrl: currentConversationImage || ""
            })
          });
          if (conversationInput) {
            conversationInput.value = "";
          }
          resetConversationImagePicker();
          await openConversation(Number(currentConversationId));
          setBoxMessage(messageBox, "Zpráva byla odeslána.");
        } catch (error) {
          setBoxMessage(messageBox, error.message, true);
        } finally {
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = previousText;
          }
        }
      });
    }

    if (myItems) {
      myItems.addEventListener("click", async (event) => {
        const button = event.target.closest("[data-item-action]");

        if (!button) {
          return;
        }

        event.preventDefault();

        const itemId = Number(button.dataset.itemId);
        const itemType = button.dataset.itemType;
        const action = button.dataset.itemAction;

        if (!Number.isInteger(itemId) || !["request", "offer"].includes(itemType) || !["edit", "delete"].includes(action)) {
          return;
        }

        const market = await requestJson("/api/market");
        const sourceItems = itemType === "request" ? market.myRequests || [] : market.myOffers || [];
        const item = sourceItems.find((entry) => Number(entry.id) === itemId);

        if (!item) {
          setBoxMessage(messageBox, "Položku se nepodařilo najít.", true);
          return;
        }

        if (action === "edit") {
          clearBoxMessage(messageBox);
          populateMarketForm(item, itemType);
          return;
        }

        const confirmed = window.confirm(
          itemType === "request"
            ? "Opravdu chceš tuto poptávku smazat?"
            : "Opravdu chceš tuto nabídku smazat?"
        );

        if (!confirmed) {
          return;
        }

        button.disabled = true;

        try {
          await requestJson(`/${itemType === "request" ? "api/requests" : "api/offers"}/${itemId}`, {
            method: "DELETE"
          });
          if (editingItem && editingItem.id === itemId && editingItem.type === itemType) {
            resetMarketForm();
          }
          setBoxMessage(
            messageBox,
            itemType === "request" ? "Poptávka byla smazána." : "Nabídka byla smazána."
          );
          await loadMarketData();
        } catch (error) {
          setBoxMessage(messageBox, error.message, true);
        }
      });
    }
  }

  async function init() {
    await syncNavigation();
    await initDashboard();
  }

  init();
})();
