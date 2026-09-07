(function () {
  window.appShared = window.appShared || {};
  const themeStorageKey = "barberMarket.theme";
  const themes = {
    dark: {
      label: "Dark",
      button: "🌙",
      next: "light",
    },
    light: {
      label: "Light",
      button: "☀️",
      next: "dark",
    },
  };

  function getStoredTheme() {
    try {
      return window.localStorage.getItem(themeStorageKey) === "light"
        ? "light"
        : "dark";
    } catch (error) {
      return "dark";
    }
  }

  function applyTheme(theme) {
    const nextTheme = theme === "light" ? "light" : "dark";
    document.body.dataset.theme = nextTheme;
    document.documentElement.style.colorScheme = nextTheme;
    updateThemeToggle();

    try {
      window.localStorage.setItem(themeStorageKey, nextTheme);
    } catch (error) {
      // Theme still works for this session even when storage is unavailable.
    }
  }

  function updateThemeToggle() {
    const theme = document.body.dataset.theme === "light" ? "light" : "dark";
    const toggle = document.getElementById("theme-toggle");

    if (!toggle) {
      return;
    }

    toggle.textContent = themes[theme].button;
    toggle.setAttribute(
      "aria-label",
      `Přepnout na ${themes[themes[theme].next].label} režim`,
    );
    toggle.setAttribute("aria-pressed", theme === "light" ? "true" : "false");
  }

  function renderThemeToggle() {
    const theme = document.body.dataset.theme === "light" ? "light" : "dark";
    return `<button type="button" class="theme-toggle" id="theme-toggle" aria-pressed="${theme === "light" ? "true" : "false"}">${themes[theme].button}</button>`;
  }

  function bindThemeToggle() {
    const toggle = document.getElementById("theme-toggle");

    if (!toggle) {
      return;
    }

    updateThemeToggle();
    toggle.addEventListener("click", () => {
      const currentTheme =
        document.body.dataset.theme === "light" ? "light" : "dark";
      applyTheme(themes[currentTheme].next);
    });
  }

  function initTheme() {
    applyTheme(getStoredTheme());
  }

  function renderSiteBrand() {
    return `
      <span class="site-brand-mark" aria-hidden="true">
        <img src="/images/logo_icon_transparent.png" alt="" />
      </span>
      <span class="site-brand-copy">
        <span class="site-brand-line">Barber</span>
        <span class="site-brand-line site-brand-line-accent">Go Home</span>
      </span>
    `;
  }

  function normalizeTopbarBrand() {
    const brand = document.querySelector(".topbar .brand");

    if (!brand) {
      return;
    }

    brand.classList.add("site-brand");
    brand.setAttribute("aria-label", "Barber Go Home");
    brand.innerHTML = renderSiteBrand();
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  async function requestJson(url, options = {}) {
    const headers = new Headers(options.headers || {});

    if (
      options.body &&
      !(options.body instanceof FormData) &&
      !headers.has("Content-Type")
    ) {
      headers.set("Content-Type", "application/json");
    }

    if (!headers.has("Accept")) {
      headers.set("Accept", "application/json");
    }

    const response = await fetch(url, {
      credentials: "same-origin",
      ...options,
      headers,
    });
    const contentType = response.headers.get("content-type") || "";
    const data = contentType.includes("application/json")
      ? await response.json()
      : { message: await response.text() };

    if (!response.ok) {
      throw new Error(data.message || "Požadavek se nezdařil.");
    }

    return data;
  }

  function clearMessage() {
    const msg = document.getElementById("form-message");
    if (msg) {
      msg.textContent = "";
      msg.classList.add("hidden");
      msg.classList.remove("error", "success");
    }
  }

  function showMessage(message, type = "error") {
    let msg = document.getElementById("form-message");
    if (!msg) {
      msg = document.createElement("div");
      msg.id = "form-message";
      msg.className = "alert hidden";
      const form = document.querySelector("form");
      if (form) {
        form.parentNode.insertBefore(msg, form);
      } else {
        document.body.appendChild(msg);
      }
    }

    msg.textContent = message;
    msg.classList.remove("hidden");
    msg.classList.toggle("error", type === "error");
    msg.classList.toggle("success", type === "success");
  }

  function clearBoxMessage(box) {
    if (!box) {
      return;
    }

    box.textContent = "";
    box.classList.add("hidden");
    box.classList.remove("error", "success");
  }

  function setBoxMessage(box, message, isError = false) {
    if (!box) {
      return;
    }

    box.textContent = message;
    box.classList.remove("hidden");
    box.classList.toggle("error", isError);
    box.classList.toggle("success", !isError);
  }

  // Aplikace je jednozónová. Zónu uvádíme výslovně, aby uživatel s počítačem
  // nastaveným na jinou zemi viděl stejný čas jako barber.
  const APP_TIME_ZONE = "Europe/Prague";

  // Údaj s označením zóny ("...Z" nebo "+02:00") je konkrétní okamžik a musí se
  // převést. Údaj bez ní ("2026-09-14T09:00") je to, co uživatel právě napsal do
  // formuláře — ten se bere doslova.
  function hasTimeZoneDesignator(value) {
    return /(?:Z|[+-]\d{2}:?\d{2})$/.test(value);
  }

  function formatLocalDateLabel(datePart) {
    const safeDate = new Date(`${datePart}T12:00:00`);

    if (Number.isNaN(safeDate.getTime())) {
      return datePart;
    }

    return safeDate.toLocaleDateString("cs-CZ", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: APP_TIME_ZONE,
    });
  }

  function formatDateTime(dateStr) {
    if (!dateStr) {
      return "";
    }

    const normalizedValue = String(dateStr).trim();
    const naiveMatch = normalizedValue.match(
      /^(\d{4}-\d{2}-\d{2})[T\s](\d{2}:\d{2})/,
    );

    if (naiveMatch && !hasTimeZoneDesignator(normalizedValue)) {
      const [, datePart, timePart] = naiveMatch;
      return `${formatLocalDateLabel(datePart)} ${timePart}`;
    }

    const date = new Date(normalizedValue);
    if (Number.isNaN(date.getTime())) {
      return String(dateStr);
    }

    return date.toLocaleString("cs-CZ", {
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: APP_TIME_ZONE,
    });
  }

  function formatGoogleCalendarDate(dateValue) {
    const date = new Date(dateValue);
    const pad = (value) => String(value).padStart(2, "0");
    return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
  }

  function buildGoogleCalendarUrl(booking, mode) {
    const durationMinutes = Number(booking.duration_minutes || 60);
    const startsAt = new Date(booking.requested_at || booking.booking_date);
    const endsAt = new Date(startsAt.getTime() + durationMinutes * 60 * 1000);
    const counterpart =
      mode === "client" ? booking.provider_name : booking.client_name;
    const title =
      `${booking.offer_title || booking.title || "Rezervace"} - ${counterpart || ""}`.trim();
    const details = `Rezervace služby ${booking.offer_title || booking.title || "Rezervace"}`;
    const params = new URLSearchParams({
      action: "TEMPLATE",
      text: title,
      details,
      dates: `${formatGoogleCalendarDate(startsAt)}/${formatGoogleCalendarDate(endsAt)}`,
    });

    return `https://calendar.google.com/calendar/render?${params.toString()}`;
  }

  function formatRole(role) {
    const labels = {
      poptavajici: "Klient",
      nabizejici: "Barber",
    };

    return labels[role] || role || "uživatel";
  }

  function renderRating(rating, reviewCount) {
    const normalizedRating = Math.max(
      0,
      Math.min(5, Math.round(Number(rating) || 0)),
    );
    const stars = `${"★".repeat(normalizedRating)}${"☆".repeat(5 - normalizedRating)}`;

    if (!normalizedRating && !reviewCount) {
      return `<span class="rating-stars">Zatím bez hodnocení</span>`;
    }

    const countText = reviewCount
      ? ` (${Number(reviewCount).toLocaleString("cs-CZ")})`
      : "";
    return `<span class="rating-stars" aria-label="Hodnocení ${normalizedRating} z 5">${stars}${countText}</span>`;
  }

  function renderOfferIconRating(rating, reviewCount) {
    const normalizedRating = Math.max(
      0,
      Math.min(5, Math.round(Number(rating) || 0)),
    );
    const safeReviewCount = Number(reviewCount || 0);

    if (!normalizedRating && !safeReviewCount) {
      return `<span class="search-offer-rating search-offer-rating-empty">Zatím bez hodnocení</span>`;
    }

    const stars = Array.from(
      { length: 5 },
      (_, index) => `
      <img
        src="/images/offer-icons-true-png/star.png"
        alt=""
        aria-hidden="true"
        class="search-offer-rating-star${index < normalizedRating ? " is-filled" : " is-empty"}"
      />
    `,
    ).join("");

    return `
      <span class="search-offer-rating" aria-label="Hodnocení ${normalizedRating} z 5">
        <span class="search-offer-rating-stars">${stars}</span>
        <span class="search-offer-rating-count">(${safeReviewCount.toLocaleString("cs-CZ")})</span>
      </span>
    `;
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.addEventListener("load", () => resolve(reader.result));
      reader.addEventListener("error", () =>
        reject(new Error("Soubor se nepodařilo načíst.")),
      );
      reader.readAsDataURL(file);
    });
  }

  async function readProviderPhotoAsDataUrl(file) {
    if (!file) {
      throw new Error("Vyber profilovou fotku.");
    }

    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!allowedTypes.includes(file.type)) {
      throw new Error(
        "Profilová fotka musí být ve formátu JPG, PNG nebo WEBP.",
      );
    }

    if (file.size > 3 * 1024 * 1024) {
      throw new Error("Profilová fotka může mít maximálně 3 MB.");
    }

    return readFileAsDataUrl(file);
  }

  async function uploadProviderPhoto(file) {
    const imageDataUrl = await readProviderPhotoAsDataUrl(file);
    const data = await requestJson("/api/provider-photo-upload", {
      method: "POST",
      body: JSON.stringify({ imageDataUrl }),
    });

    return data.profile;
  }

  function createEmptyState(message) {
    return `<div class="empty-state"><p>${escapeHtml(message)}</p></div>`;
  }

  function renderMarketCard(item, type, options = {}) {
    const isOffer = type === "offer";
    const isRequest = type === "request";
    const title = isOffer
      ? item.title
      : item.title || item.short_note || "Poptávka";
    const detailLink = isOffer
      ? `/offers/${item.id}`
      : type === "request"
        ? `/requests/${item.id}`
        : null;
    const imageUrl = item.image_url || null;
    const avatarUrl = item.profile_photo_url || null;
    const authorName = item.author_name || "Uživatel Barber Go Home";
    const location = [item.provider_city || item.city, item.region]
      .filter(Boolean)
      .join(", ");
    const description = String(item.description || "").trim();
    const shortDescription =
      description.length > 180
        ? `${description.slice(0, 177).trim()}...`
        : description;
    const priceValue = isOffer ? item.price : item.budget;
    const priceLabel = isOffer ? "Cena" : "Rozpočet";
    const price = priceValue
      ? `${priceLabel}: ${Number(priceValue).toLocaleString("cs-CZ")} Kč`
      : null;
    const createdAt = item.created_at
      ? `Vloženo ${formatDateTime(item.created_at)}`
      : "";
    const serviceArea = item.service_area ? `Oblast: ${item.service_area}` : "";
    const travelKm = item.travel_km
      ? `Dojezd ${Number(item.travel_km).toLocaleString("cs-CZ")} km`
      : "";
    const availableAt = item.available_at
      ? `Termín od ${formatDateTime(item.available_at)}`
      : "";
    const distanceKm =
      item.distance_km !== null && item.distance_km !== undefined
        ? item.distance_source === "route"
          ? `Po trase ${Number(item.distance_km).toLocaleString("cs-CZ", { maximumFractionDigits: 1 })} km`
          : `Vzdušnou čarou ${Number(item.distance_km).toLocaleString("cs-CZ", { maximumFractionDigits: 1 })} km`
        : "";
    const rating = item.average_rating
      ? renderRating(item.average_rating, item.review_count)
      : "";
    const barberTierLabel = isOffer ? String(item.barber_tier_label || "") : "";
    const cutsLabel = isOffer
      ? `${Number(item.total_cuts || 0).toLocaleString("cs-CZ")} střihů`
      : "";
    const avatarMarkup = avatarUrl
      ? `<img class="provider-avatar" src="${escapeHtml(avatarUrl)}" alt="${escapeHtml(authorName)}" loading="lazy" />`
      : `<span class="provider-avatar placeholder-avatar" aria-hidden="true">${escapeHtml(authorName.charAt(0).toUpperCase())}</span>`;
    const clientTypeLabels = {
      male: "muž",
      female: "žena",
      both: "oba",
    };
    const metaPills = [
      item.total_views !== null && item.total_views !== undefined
        ? `<span class="meta-pill">👁 ${escapeHtml(Number(item.total_views).toLocaleString("cs-CZ"))}</span>`
        : "",
      price ? `<span class="meta-pill">${escapeHtml(price)}</span>` : "",
      item.client_type
        ? `<span class="meta-pill">Klient: ${escapeHtml(clientTypeLabels[item.client_type] || item.client_type)}</span>`
        : "",
      location ? `<span class="meta-pill">${escapeHtml(location)}</span>` : "",
      distanceKm
        ? `<span class="meta-pill">${escapeHtml(distanceKm)}</span>`
        : "",
      travelKm ? `<span class="meta-pill">${escapeHtml(travelKm)}</span>` : "",
      serviceArea
        ? `<span class="meta-pill">${escapeHtml(serviceArea)}</span>`
        : "",
      availableAt
        ? `<span class="meta-pill">${escapeHtml(availableAt)}</span>`
        : "",
    ]
      .filter(Boolean)
      .join("");
    const showBookingForm = options.showBookingForm && isOffer;
    const bookingState = options.bookingState || null;
    const bookingHref = isOffer
      ? `/bookings/new?offerId=${encodeURIComponent(item.id)}&providerUserId=${encodeURIComponent(item.user_id)}`
      : "";
    const requestActionState = options.requestActionState || null;
    const requestHref = isRequest
      ? `/requests/${encodeURIComponent(item.id)}`
      : "";
    const customActions =
      typeof options.customActions === "function"
        ? options.customActions(item, type)
        : options.customActions || "";

    let actions = "";
    if (showBookingForm && bookingState === "active") {
      actions = `
        <a href="${bookingHref}" class="button small" target="_blank" rel="noopener noreferrer">Otevřít rezervaci</a>`;
    } else if (bookingState === "guest") {
      actions = `<a href="/login?next=${encodeURIComponent(bookingHref)}" class="button small ghost">Přihlásit pro rezervaci</a>`;
    } else if (bookingState === "provider") {
      actions = `<span class="muted small">Vaše nabídka</span>`;
    } else if (isRequest && requestActionState === "provider") {
      actions = `<a href="${requestHref}" class="button small">Nabídnout na poptávku</a>`;
    } else if (isRequest && requestActionState === "guest") {
      actions = `<a href="/login?next=${encodeURIComponent(requestHref)}" class="button small ghost">Přihlásit pro nabídku</a>`;
    }

    const actionMarkup = [actions, customActions].filter(Boolean).join("");
    const expertiseBadges = isOffer
      ? `
          <div class="barber-rank-row">
            ${barberTierLabel ? `<span class="result-badge tier-badge${item.is_king ? " king-badge" : ""}">${escapeHtml(barberTierLabel)}</span>` : ""}
            ${cutsLabel ? `<span class="meta-pill">${escapeHtml(cutsLabel)}</span>` : ""}
          </div>
        `
      : "";
    const trustBadges = isOffer
      ? `
          <div class="card-meta-row trust-badge-row">
            ${item.email_verified ? `<span class="meta-pill is-success">Ověřený e-mail</span>` : ""}
            ${item.phone_verified_at ? `<span class="meta-pill is-success">Ověřený telefon</span>` : ""}
            ${item.verification_status === "approved" ? `<span class="meta-pill is-success">Schválený barber</span>` : ""}
          </div>
        `
      : "";

    return `
      <article
        class="market-item${detailLink ? " is-clickable" : ""}"
        ${detailLink ? `data-href="${detailLink}" role="link" tabindex="0" aria-label="${escapeHtml(title)}"` : ""}
      >
        ${imageUrl ? `<img class="card-image" src="${escapeHtml(imageUrl)}" alt="" loading="lazy" />` : ""}
        <div class="market-card-header">
          <div class="provider-head-main">
            ${avatarMarkup}
            <div class="market-card-copy">
              <p class="provider-name">${escapeHtml(authorName)}</p>
              ${createdAt ? `<p class="card-meta compact-text">${escapeHtml(createdAt)}</p>` : ""}
            </div>
          </div>
          ${isOffer ? `<span class="result-badge offer-badge">Nabídka</span>` : `<span class="result-badge request-badge">Poptávka</span>`}
        </div>
        <div class="card-body">
          <h3 class="card-title">${escapeHtml(title)}</h3>
          ${expertiseBadges}
          ${trustBadges}
          ${shortDescription ? `<p class="market-description">${escapeHtml(shortDescription)}</p>` : ""}
          <div class="card-meta-row">
            ${metaPills}
          </div>
          ${rating ? `<p class="rating-line">${rating}</p>` : ""}
          ${actionMarkup}
        </div>
      </article>`;
  }

  function renderRequestProfileCard(item, options = {}) {
    const isAdvancedSearchDesign = options.design === "advanced-search";
    const title = item.title || item.short_note || "Poptávka";
    const detailLink = `/requests/${item.id}`;
    const authorName = item.author_name || "Klient Barber Go Home";
    const avatarUrl = item.profile_photo_url || null;
    const visualUrl = avatarUrl || "/assets/barber-studio-hero.jpg";
    const visualAlt = avatarUrl ? authorName : "Barber studio";
    const description = String(item.description || "").trim();
    const shortDescription =
      description.length > 150
        ? `${description.slice(0, 147).trim()}...`
        : description;
    const rawBudget = String(item.budget || "").trim();
    const numericBudget = Number(rawBudget);
    const budget = rawBudget
      ? Number.isFinite(numericBudget)
        ? `${numericBudget.toLocaleString("cs-CZ")} Kč`
        : rawBudget
      : "Dle domluvy";
    const views = Number(item.total_views || 0).toLocaleString("cs-CZ");
    const createdAt = item.created_at ? formatDateTime(item.created_at) : "";
    const requestActionState = options.requestActionState || null;
    const customActions =
      typeof options.customActions === "function"
        ? options.customActions(item, "request")
        : options.customActions || "";

    let primaryAction = `<a href="${detailLink}" class="button request-profile-button${isAdvancedSearchDesign ? " search-offer-button search-offer-button-secondary" : ""}">Detail poptávky</a>`;
    let secondaryAction = "";

    if (requestActionState === "provider") {
      secondaryAction = `<a href="${detailLink}" class="button ghost request-profile-button${isAdvancedSearchDesign ? " search-offer-button search-offer-button-primary search-offer-button-icon" : ""}">${isAdvancedSearchDesign ? `<img src="/images/offer-icons-true-png/user.png" alt="" aria-hidden="true" />` : ""}<span>Nabídnout na poptávku</span></a>`;
    } else if (requestActionState === "guest") {
      secondaryAction = `<a href="/login?next=${encodeURIComponent(detailLink)}" class="button ghost request-profile-button${isAdvancedSearchDesign ? " search-offer-button search-offer-button-primary search-offer-button-icon" : ""}">${isAdvancedSearchDesign ? `<img src="/images/offer-icons-true-png/user.png" alt="" aria-hidden="true" />` : ""}<span>Přihlásit pro nabídku</span></a>`;
    }

    if (customActions) {
      primaryAction = "";
      secondaryAction = customActions;
    }

    return `
      <article
        class="market-item request-profile-card${isAdvancedSearchDesign ? " request-profile-card-search" : ""} is-clickable"
        data-href="${detailLink}"
        role="link"
        tabindex="0"
        aria-label="${escapeHtml(title)}"
      >
        <div class="request-profile-media request-profile-media-request">
          <img class="request-profile-photo" src="${escapeHtml(visualUrl)}" alt="${escapeHtml(visualAlt)}" loading="lazy" />
          <div class="request-profile-media-overlay">
            <span>Poptávka</span>
            <strong>${escapeHtml(budget)}</strong>
          </div>
        </div>
        <div class="request-profile-content">
          <div class="request-profile-copy${isAdvancedSearchDesign ? " search-request-copy" : ""}">
            <p class="result-badge request-badge">Poptávka</p>
            <p class="provider-name">${escapeHtml(authorName)}</p>
            <h3 class="card-title">${escapeHtml(title)}</h3>
            ${shortDescription ? `<p class="market-description">${escapeHtml(shortDescription)}</p>` : ""}
          </div>
          <div class="request-profile-stats${isAdvancedSearchDesign ? " search-request-stats" : ""}">
            <div${isAdvancedSearchDesign ? ` class="search-request-stat"` : ""}>
              ${isAdvancedSearchDesign ? `<img src="/images/offer-icons-true-png/views-eye-icon-transparent.png" alt="" aria-hidden="true" class="search-request-stat-icon" />` : ""}
              <div${isAdvancedSearchDesign ? ` class="search-request-stat-copy"` : ""}>
              <strong>${escapeHtml(views)}</strong>
              <span>Zobrazení</span>
              </div>
            </div>
            <div${isAdvancedSearchDesign ? ` class="search-request-stat"` : ""}>
              ${isAdvancedSearchDesign ? `<img src="/images/offer-icons-true-png/user.png" alt="" aria-hidden="true" class="search-request-stat-icon" />` : ""}
              <div${isAdvancedSearchDesign ? ` class="search-request-stat-copy"` : ""}>
              <strong>${escapeHtml(authorName)}</strong>
              <span>Klient</span>
              </div>
            </div>
            <div${isAdvancedSearchDesign ? ` class="search-request-stat"` : ""}>
              ${isAdvancedSearchDesign ? `<img src="/images/offer-icons-true-png/calendar.png" alt="" aria-hidden="true" class="search-request-stat-icon" />` : ""}
              <div${isAdvancedSearchDesign ? ` class="search-request-stat-copy"` : ""}>
              <strong>${escapeHtml(isAdvancedSearchDesign ? createdAt || "-" : createdAt ? createdAt.split(" ").slice(0, 2).join(" ") : "-")}</strong>
              <span>Vloženo</span>
              </div>
            </div>
          </div>
          <div class="request-profile-actions${isAdvancedSearchDesign ? " search-request-actions" : ""}">
            ${primaryAction}
            ${secondaryAction}
          </div>
        </div>
      </article>`;
  }

  function renderOfferProfileCard(item, options = {}) {
    const isAdvancedSearchDesign = options.design === "advanced-search";
    const title = item.title || "Nabídka";
    const detailLink = `/offers/${item.id}`;
    const authorName = item.author_name || "Barber Go Home";
    const avatarUrl = item.profile_photo_url || null;
    const visualUrl =
      item.image_url || avatarUrl || "/assets/barber-studio-hero.jpg";
    const visualAlt = item.image_url || avatarUrl ? title : "Barber studio";
    const description = String(item.description || "").trim();
    const shortDescription =
      description.length > 150
        ? `${description.slice(0, 147).trim()}...`
        : description;
    const rawPrice = String(item.price || "").trim();
    const numericPrice = Number(rawPrice);
    const price = rawPrice
      ? Number.isFinite(numericPrice)
        ? `${numericPrice.toLocaleString("cs-CZ")} Kč`
        : rawPrice
      : "Dle domluvy";
    const city = item.provider_city || item.city || "Dle domluvy";
    const availableAt = item.available_at
      ? formatDateTime(item.available_at)
      : "Dle domluvy";
    const categoryLabelMap = {
      haircut: "Střih",
      beard: "Vousy",
      combo: "Kombo",
      kids: "Dětský střih",
      styling: "Styling",
      travel: "Výjezd",
    };
    const serviceCategory =
      categoryLabelMap[item.service_category] || item.service_category || "";
    const durationLabel = item.duration_minutes
      ? `${Number(item.duration_minutes)} min`
      : "";
    const tierLabel = item.barber_tier_label || "Barber";
    const cuts = `${Number(item.total_cuts || 0).toLocaleString("cs-CZ")} střihů`;
    const views = Number(item.total_views || 0).toLocaleString("cs-CZ");
    const rating = item.average_rating
      ? renderRating(item.average_rating, item.review_count || 0)
      : "Bez hodnocení";
    const searchRating = renderOfferIconRating(
      item.average_rating,
      item.review_count || 0,
    );
    const customActions =
      typeof options.customActions === "function"
        ? options.customActions(item, "offer")
        : options.customActions || "";
    const bookingHref = `/bookings/new?offerId=${encodeURIComponent(item.id)}&providerUserId=${encodeURIComponent(item.user_id)}`;
    const bookingState = options.bookingState || null;

    let primaryAction = `<a href="${detailLink}" class="button request-profile-button${isAdvancedSearchDesign ? " search-offer-button search-offer-button-secondary" : ""}">Detail nabídky</a>`;
    let secondaryAction = "";

    if (options.showBookingForm && bookingState === "active") {
      secondaryAction = `<a href="${bookingHref}" class="button ghost request-profile-button${isAdvancedSearchDesign ? " search-offer-button search-offer-button-primary search-offer-button-icon" : ""}" target="_blank" rel="noopener noreferrer">${isAdvancedSearchDesign ? `<img src="/images/offer-icons-true-png/calendar.png" alt="" aria-hidden="true" />` : ""}<span>Otevřít rezervaci</span></a>`;
    } else if (bookingState === "guest") {
      secondaryAction = `<a href="/login?next=${encodeURIComponent(bookingHref)}" class="button ghost request-profile-button${isAdvancedSearchDesign ? " search-offer-button search-offer-button-primary search-offer-button-icon" : ""}">${isAdvancedSearchDesign ? `<img src="/images/offer-icons-true-png/user.png" alt="" aria-hidden="true" />` : ""}<span>Přihlásit pro rezervaci</span></a>`;
    } else if (bookingState === "provider") {
      secondaryAction = `<span class="muted small">Vaše nabídka</span>`;
    }

    if (customActions) {
      primaryAction = "";
      secondaryAction = customActions;
    }

    if (isAdvancedSearchDesign && !customActions) {
      primaryAction = `<a href="${detailLink}" class="button request-profile-button search-offer-button search-offer-button-secondary">Detail nabídky</a>`;
    }

    return `
      <article
        class="market-item request-profile-card offer-profile-card${isAdvancedSearchDesign ? " offer-profile-card-search" : ""} is-clickable"
        data-href="${detailLink}"
        role="link"
        tabindex="0"
        aria-label="${escapeHtml(title)}"
      >
        <div class="request-profile-media request-profile-media-offer">
          <img class="request-profile-photo" src="${escapeHtml(visualUrl)}" alt="${escapeHtml(visualAlt)}" loading="lazy" />
          <div class="request-profile-media-overlay">
            <span>Nabídka</span>
            <strong>${escapeHtml(price)}</strong>
          </div>
        </div>
        <div class="request-profile-content">
          <div class="request-profile-copy${isAdvancedSearchDesign ? " search-offer-copy" : ""}">
            <p class="result-badge offer-badge">Nabídka</p>
            <p class="provider-name">${escapeHtml(authorName)}</p>
            <h3 class="card-title">${escapeHtml(title)}</h3>
            <div class="barber-rank-row">
              <span class="result-badge tier-badge${item.is_king ? " king-badge" : ""}">${escapeHtml(tierLabel)}</span>
              <span class="meta-pill">${escapeHtml(cuts)}</span>
              ${serviceCategory ? `<span class="meta-pill">${escapeHtml(serviceCategory)}</span>` : ""}
              ${durationLabel ? `<span class="meta-pill">${escapeHtml(durationLabel)}</span>` : ""}
            </div>
            ${shortDescription ? `<p class="market-description">${escapeHtml(shortDescription)}</p>` : ""}
            ${item.price_details ? `<p class="card-meta compact-text">${escapeHtml(item.price_details)}</p>` : ""}
            <p class="rating-line${isAdvancedSearchDesign ? " search-offer-rating-line" : ""}">${isAdvancedSearchDesign ? searchRating : rating}</p>
          </div>
          <div class="request-profile-stats${isAdvancedSearchDesign ? " search-offer-stats" : ""}">
            <div${isAdvancedSearchDesign ? ` class="search-offer-stat"` : ""}>
              ${isAdvancedSearchDesign ? `<img src="/images/offer-icons-true-png/views-eye-icon-transparent.png" alt="" aria-hidden="true" class="search-offer-stat-icon" />` : ""}
              <div${isAdvancedSearchDesign ? ` class="search-offer-stat-copy"` : ""}>
                <strong>${escapeHtml(views)}</strong>
                <span>Zobrazení</span>
              </div>
            </div>
            <div${isAdvancedSearchDesign ? ` class="search-offer-stat"` : ""}>
              ${isAdvancedSearchDesign ? `<img src="/images/offer-icons-true-png/location_pin.png" alt="" aria-hidden="true" class="search-offer-stat-icon" />` : ""}
              <div${isAdvancedSearchDesign ? ` class="search-offer-stat-copy"` : ""}>
                <strong>${escapeHtml(city)}</strong>
                <span>Město</span>
              </div>
            </div>
            <div${isAdvancedSearchDesign ? ` class="search-offer-stat"` : ""}>
              ${isAdvancedSearchDesign ? `<img src="/images/offer-icons-true-png/calendar.png" alt="" aria-hidden="true" class="search-offer-stat-icon" />` : ""}
              <div${isAdvancedSearchDesign ? ` class="search-offer-stat-copy"` : ""}>
                <strong>${escapeHtml(availableAt)}</strong>
                <span>Termín</span>
              </div>
            </div>
          </div>
          <div class="request-profile-actions${isAdvancedSearchDesign ? " search-offer-actions" : ""}">
            ${primaryAction}
            ${secondaryAction}
          </div>
        </div>
      </article>`;
  }

  function renderRequestCarousel(items, options = {}) {
    const carouselId = `request-carousel-${Math.random().toString(36).slice(2)}`;
    const slides = items
      .map(
        (item, index) => `
          <div class="request-carousel-slide" data-carousel-slide="${index}" role="group" aria-label="Poptávka ${index + 1} z ${items.length}">
            ${renderRequestProfileCard(item, options)}
          </div>
        `,
      )
      .join("");

    const dots = items
      .map(
        (_, index) => `
          <button
            type="button"
            class="request-carousel-dot${index === 0 ? " is-active" : ""}"
            data-carousel-goto="${index}"
            aria-label="Zobrazit poptávku ${index + 1}"
          ></button>
        `,
      )
      .join("");

    return `
      <section class="request-carousel" id="${carouselId}" data-request-carousel data-slide-ms="6500" aria-roledescription="carousel">
        <div class="request-carousel-topline">
          <span class="request-carousel-label">Poptávky</span>
          <span class="request-carousel-count">1 / ${escapeHtml(String(items.length))}</span>
        </div>
        <div class="request-carousel-progress" aria-hidden="true">
          <span class="request-carousel-progress-fill"></span>
        </div>
        <div class="request-carousel-viewport">
          <div class="request-carousel-track">
            ${slides}
          </div>
        </div>
        ${
          items.length > 1
            ? `
              <div class="request-carousel-controls">
                <button type="button" class="button small ghost request-carousel-control" data-carousel-prev aria-label="Předchozí poptávka">‹</button>
                <div class="request-carousel-dots">${dots}</div>
                <button type="button" class="button small ghost request-carousel-control" data-carousel-next aria-label="Další poptávka">›</button>
              </div>
            `
            : ""
        }
      </section>
    `;
  }

  function renderOfferCarousel(items, options = {}) {
    const carouselId = `offer-carousel-${Math.random().toString(36).slice(2)}`;
    const slides = items
      .map(
        (item, index) => `
          <div class="request-carousel-slide" data-carousel-slide="${index}" role="group" aria-label="Nabídka ${index + 1} z ${items.length}">
            ${renderOfferProfileCard(item, options)}
          </div>
        `,
      )
      .join("");

    const dots = items
      .map(
        (_, index) => `
          <button
            type="button"
            class="request-carousel-dot${index === 0 ? " is-active" : ""}"
            data-carousel-goto="${index}"
            aria-label="Zobrazit nabídku ${index + 1}"
          ></button>
        `,
      )
      .join("");

    return `
      <section class="request-carousel offer-carousel" id="${carouselId}" data-request-carousel data-slide-ms="6500" aria-roledescription="carousel">
        <div class="request-carousel-topline">
          <span class="request-carousel-label">Nabídky</span>
          <span class="request-carousel-count">1 / ${escapeHtml(String(items.length))}</span>
        </div>
        <div class="request-carousel-progress" aria-hidden="true">
          <span class="request-carousel-progress-fill"></span>
        </div>
        <div class="request-carousel-viewport">
          <div class="request-carousel-track">
            ${slides}
          </div>
        </div>
        ${
          items.length > 1
            ? `
              <div class="request-carousel-controls">
                <button type="button" class="button small ghost request-carousel-control" data-carousel-prev aria-label="Předchozí nabídka">‹</button>
                <div class="request-carousel-dots">${dots}</div>
                <button type="button" class="button small ghost request-carousel-control" data-carousel-next aria-label="Další nabídka">›</button>
              </div>
            `
            : ""
        }
      </section>
    `;
  }

  function renderOfferList(items, options = {}) {
    return `
      <div class="stack-list offer-results-list">
        ${items.map((item) => renderOfferProfileCard(item, options)).join("")}
      </div>
    `;
  }

  function initRequestCarousels(root = document) {
    const carousels = root.querySelectorAll(
      "[data-request-carousel]:not([data-carousel-ready='1'])",
    );

    carousels.forEach((carousel) => {
      const track = carousel.querySelector(".request-carousel-track");
      const slides = Array.from(
        carousel.querySelectorAll(".request-carousel-slide"),
      );
      const count = carousel.querySelector(".request-carousel-count");
      const progressFill = carousel.querySelector(
        ".request-carousel-progress-fill",
      );
      const dots = Array.from(
        carousel.querySelectorAll("[data-carousel-goto]"),
      );
      const slideMs = Number(carousel.dataset.slideMs || 6500);

      if (!track || !slides.length) {
        return;
      }

      carousel.dataset.carouselReady = "1";
      let activeIndex = 0;
      let timer = null;
      let isPaused = false;
      let remainingMs = slideMs;
      let timerStartedAt = Date.now();
      let suppressProgressAdvance = false;

      function restartProgress() {
        if (!progressFill) {
          return;
        }

        progressFill.style.animation = "none";
        progressFill.style.setProperty(
          "--request-carousel-duration",
          `${slideMs}ms`,
        );
        progressFill.offsetHeight;
        progressFill.style.animation = "";
      }

      function showSlide(nextIndex) {
        activeIndex = (nextIndex + slides.length) % slides.length;
        track.style.transform = `translateX(-${activeIndex * 100}%)`;

        if (count) {
          count.textContent = `${activeIndex + 1} / ${slides.length}`;
        }

        dots.forEach((dot, index) => {
          dot.classList.toggle("is-active", index === activeIndex);
        });

        restartProgress();
      }

      function scheduleNext(delayMs = slideMs) {
        window.clearTimeout(timer);

        if (slides.length <= 1 || isPaused) {
          return;
        }

        remainingMs = delayMs;
        timerStartedAt = Date.now();
        timer = window.setTimeout(() => {
          showSlide(activeIndex + 1);
          scheduleNext();
        }, delayMs);
      }

      carousel._requestCarouselCleanup = () => {
        window.clearTimeout(timer);
      };

      function goTo(index) {
        showSlide(index);
        remainingMs = slideMs;
        scheduleNext(slideMs);
      }

      function advanceFromProgress() {
        if (slides.length <= 1 || isPaused || suppressProgressAdvance) {
          return;
        }

        suppressProgressAdvance = true;
        showSlide(activeIndex + 1);
        scheduleNext(slideMs);
        window.setTimeout(() => {
          suppressProgressAdvance = false;
        }, 80);
      }

      function pauseCarousel() {
        if (isPaused) {
          return;
        }

        isPaused = true;
        remainingMs = Math.max(
          250,
          remainingMs - (Date.now() - timerStartedAt),
        );
        window.clearTimeout(timer);

        if (progressFill) {
          progressFill.style.animationPlayState = "paused";
        }
      }

      function resumeCarousel() {
        if (!isPaused) {
          return;
        }

        isPaused = false;

        if (progressFill) {
          progressFill.style.animationPlayState = "running";
        }

        scheduleNext(remainingMs);
      }

      carousel
        .querySelector("[data-carousel-prev]")
        ?.addEventListener("click", () => goTo(activeIndex - 1));
      carousel
        .querySelector("[data-carousel-next]")
        ?.addEventListener("click", () => goTo(activeIndex + 1));
      dots.forEach((dot) => {
        dot.addEventListener("click", () =>
          goTo(Number(dot.dataset.carouselGoto || 0)),
        );
      });

      progressFill?.addEventListener("animationiteration", () => {
        advanceFromProgress();
      });

      carousel.addEventListener("mouseenter", () => {
        pauseCarousel();
      });

      carousel.addEventListener("mouseleave", () => {
        resumeCarousel();
      });

      carousel.addEventListener("focusin", () => {
        pauseCarousel();
      });

      carousel.addEventListener("focusout", () => {
        resumeCarousel();
      });

      showSlide(0);
      scheduleNext();
    });
  }

  function destroyRequestCarousels(root = document) {
    root.querySelectorAll("[data-request-carousel]").forEach((carousel) => {
      if (typeof carousel._requestCarouselCleanup === "function") {
        carousel._requestCarouselCleanup();
      }
    });
  }

  function getBookingStatusLabel(status) {
    if (status === "completed") return "Dokončeno";
    if (status === "confirmed") return "Potvrzeno";
    if (status === "cancelled") return "Zrušeno";
    return "Čeká na potvrzení";
  }

  function getBookingStatusIcon(status) {
    if (status === "completed") return "✓";
    if (status === "confirmed") return "●";
    if (status === "cancelled") return "×";
    return "…";
  }

  function getBookingStatusBadgeClass(status) {
    if (status === "completed") return "is-success";
    if (status === "confirmed") return "is-info";
    if (status === "cancelled") return "is-error";
    return "is-warning";
  }

  function getBookingPaymentStatusLabel(paymentStatus) {
    if (paymentStatus === "paid") return "Zaplaceno";
    if (paymentStatus === "requires_payment") return "Čeká na platbu klienta";
    if (paymentStatus === "failed") return "Platba vypršela / selhala";
    if (paymentStatus === "refunded") return "Platba vrácena";
    return "";
  }

  function getBookingPaymentIcon(paymentStatus) {
    if (paymentStatus === "paid") return "$";
    if (paymentStatus === "requires_payment") return "!";
    if (paymentStatus === "failed") return "×";
    if (paymentStatus === "refunded") return "↺";
    return "";
  }

  function getBookingPaymentBadgeClass(paymentStatus) {
    if (paymentStatus === "paid") return "is-success";
    if (paymentStatus === "requires_payment") return "is-warning";
    if (paymentStatus === "failed") return "is-error";
    if (paymentStatus === "refunded") return "is-info";
    return "";
  }

  function getBookingFlowHint(booking, mode) {
    const status = String(booking.status || "");
    const paymentStatus = String(booking.payment_status || "");
    const walletAppliedCents = Number(booking.wallet_applied_cents || 0);
    const remainingAmountCents = Math.max(
      0,
      Number(booking.deposit_amount_cents || 0) - walletAppliedCents,
    );

    if (status === "pending") {
      return mode === "provider"
        ? "Rezervace čeká na tvoje potvrzení termínu."
        : "Rezervace byla odeslána a čeká na potvrzení barberem.";
    }

    if (status === "confirmed" && paymentStatus === "requires_payment") {
      return mode === "provider"
        ? walletAppliedCents > 0
          ? "Termín je potvrzený. Část platby už kryje wallet klienta a čeká se na doplatek přes Stripe."
          : "Termín je potvrzený a čeká se na platbu klienta."
        : walletAppliedCents > 0
          ? `Barber potvrdil termín. Z walletu se použilo ${(walletAppliedCents / 100).toLocaleString("cs-CZ")} Kč a zbývá doplatit ${(remainingAmountCents / 100).toLocaleString("cs-CZ")} Kč ve Stripe.`
          : "Barber potvrdil termín. Dokonči teď platbu, aby rezervace zůstala aktivní.";
    }

    if (status === "confirmed" && paymentStatus === "paid") {
      return "Termín je potvrzený i zaplacený. Můžeš si dopsat detaily v chatu nebo si ho uložit do kalendáře.";
    }

    if (status === "completed") {
      return mode === "provider"
        ? "Služba je dokončená."
        : "Služba je dokončená. Pokud chceš, můžeš přidat hodnocení.";
    }

    if (paymentStatus === "failed") {
      return "Platební okno vypršelo nebo platba selhala. Pro nový termín založ novou rezervaci.";
    }

    if (paymentStatus === "refunded") {
      return "Tahle rezervace byla refundovaná.";
    }

    if (status === "cancelled") {
      return "Rezervace byla zrušená.";
    }

    return "";
  }

  function renderBookingActions(booking, mode) {
    if (mode === "client" && booking.payment_status === "requires_payment") {
      return `
        <div class="card-meta-row">
          <button
            type="button"
            class="button small"
            data-booking-payment-session="${escapeHtml(booking.id)}"
          >Dokončit platbu</button>
          <button
            type="button"
            class="button small ghost"
            data-booking-action="cancelled"
            data-booking-id="${escapeHtml(booking.id)}"
          >Zrušit rezervaci</button>
        </div>
      `;
    }

    if (mode === "provider") {
      if (booking.status === "pending") {
        return `
          <div class="card-meta-row">
            <button
              type="button"
              class="button small"
              data-booking-action="confirmed"
              data-booking-id="${escapeHtml(booking.id)}"
            >Potvrdit termín</button>
            <button
              type="button"
              class="button small ghost"
              data-booking-action="cancelled"
              data-booking-id="${escapeHtml(booking.id)}"
            >Odmítnout</button>
          </div>
        `;
      }

      if (booking.status === "confirmed") {
        return `
          <div class="card-meta-row">
            ${
              !booking.provider_completed_at
                ? `
                  <button
                    type="button"
                    class="button small"
                    data-booking-action="provider_completed"
                    data-booking-id="${escapeHtml(booking.id)}"
                  >Potvrdit ostříhání</button>
                `
                : `<span class="meta-pill">Barber potvrdil dokončení</span>`
            }
            ${
              !booking.provider_completed_at && !booking.client_completed_at
                ? `
                  <button
                    type="button"
                    class="button small ghost"
                    data-booking-action="cancelled"
                    data-booking-id="${escapeHtml(booking.id)}"
                  >Zrušit rezervaci</button>
                `
                : ""
            }
          </div>
        `;
      }
    }

    if (
      mode === "client" &&
      ["pending", "confirmed"].includes(booking.status)
    ) {
      return `
        <div class="card-meta-row">
          ${
            booking.status === "confirmed" && !booking.client_completed_at
              ? `
                <button
                  type="button"
                  class="button small"
                  data-booking-action="client_completed"
                  data-booking-id="${escapeHtml(booking.id)}"
                >Potvrdit ostříhání</button>
              `
              : ""
          }
          ${
            !booking.provider_completed_at && !booking.client_completed_at
              ? `
                <button
                  type="button"
                  class="button small ghost"
                  data-booking-action="cancelled"
                  data-booking-id="${escapeHtml(booking.id)}"
                >Zrušit rezervaci</button>
              `
              : ""
          }
        </div>
      `;
    }

    return "";
  }

  function renderRepeatBookingAction(booking, mode) {
    const canRepeatBooking =
      mode === "client" &&
      Number.isInteger(Number(booking.offer_id)) &&
      Number.isInteger(Number(booking.provider_user_id)) &&
      (["completed", "cancelled"].includes(String(booking.status || "")) ||
        ["failed", "refunded"].includes(String(booking.payment_status || "")));

    if (!canRepeatBooking) {
      return "";
    }

    const params = new URLSearchParams({
      offerId: String(booking.offer_id),
      providerUserId: String(booking.provider_user_id),
      repeatBookingId: String(booking.id),
    });

    return `
      <div class="card-meta-row">
        <a class="button small ghost" href="/bookings/new?${params.toString()}">Objednat znovu</a>
      </div>
    `;
  }

  function renderBookingCard(booking, mode) {
    const title = booking.offer_title || booking.title || "Rezervace";
    const counterpart =
      mode === "client" ? booking.provider_name : booking.client_name;
    const link = `/offers/${booking.offer_id}`;
    const requestedAt = formatDateTime(
      booking.requested_at || booking.booking_date,
    );
    const actions = renderBookingActions(booking, mode);
    const repeatAction = renderRepeatBookingAction(booking, mode);
    const isMutuallyCompleted = Boolean(
      booking.provider_completed_at && booking.client_completed_at,
    );
    const hasReviewByClient = Boolean(booking.has_review_by_client);
    const priceLabel = booking.offer_price ? `Cena ${booking.offer_price}` : "";
    const providerDoneLabel = booking.provider_completed_at
      ? "Barber potvrdil dokončení"
      : "";
    const clientDoneLabel = booking.client_completed_at
      ? "Klient potvrdil dokončení"
      : "";
    const creditsLabel =
      booking.credit_awarded_at && Number(booking.credited_amount || 0) > 0
        ? `Připsáno ${Number(booking.credited_amount).toLocaleString("cs-CZ")} kreditů`
        : "";
    const paymentLabel = getBookingPaymentStatusLabel(booking.payment_status);
    const paymentIcon = getBookingPaymentIcon(booking.payment_status);
    const flowHint = getBookingFlowHint(booking, mode);
    const paymentDueLabel =
      booking.payment_status === "requires_payment" &&
      booking.payment_expires_at
        ? `Uhradit do ${formatDateTime(booking.payment_expires_at)}`
        : "";
    const totalAmountCents = Number(booking.deposit_amount_cents || 0);
    const walletAppliedCents = Number(booking.wallet_applied_cents || 0);
    const remainingAmountCents = Math.max(
      0,
      totalAmountCents - walletAppliedCents,
    );
    const depositLabel =
      totalAmountCents > 0
        ? `Celkem ${(totalAmountCents / 100).toLocaleString("cs-CZ")} Kč`
        : "";
    const walletAppliedLabel =
      walletAppliedCents > 0
        ? `Wallet ${(walletAppliedCents / 100).toLocaleString("cs-CZ")} Kč`
        : "";
    const remainingPaymentLabel =
      booking.payment_status === "requires_payment" && remainingAmountCents > 0
        ? `Doplatek ${(remainingAmountCents / 100).toLocaleString("cs-CZ")} Kč`
        : "";
    const canOpenConversation = ["pending", "confirmed", "completed"].includes(
      String(booking.status || ""),
    );
    const messageButton = canOpenConversation
      ? `
        <div class="card-meta-row">
          <button
            type="button"
            class="button small ghost"
            data-open-conversation-booking="${escapeHtml(booking.id)}"
          >Otevřít chat</button>
        </div>
      `
      : "";
    const reviewButton =
      mode === "client" && isMutuallyCompleted
        ? hasReviewByClient
          ? `<div class="card-meta-row"><span class="meta-pill is-success">Hodnocení odesláno</span></div>`
          : `
          <form class="booking-review-inline" data-booking-review-form data-booking-id="${escapeHtml(booking.id)}" data-provider-user-id="${escapeHtml(booking.provider_user_id)}" data-offer-id="${escapeHtml(booking.offer_id)}">
            <label class="muted">Hodnocení rezervace</label>
            <div class="star-picker" role="radiogroup" aria-label="Hodnocení rezervace">
              ${[1, 2, 3, 4, 5]
                .map(
                  (n) =>
                    `<button type="button" class="star-pick" data-booking-review-star="${n}" aria-label="${n} hvězd">★</button>`,
                )
                .join("")}
            </div>
            <input type="hidden" name="rating" data-booking-review-rating />
            <textarea name="comment" rows="2" maxlength="800" placeholder="Krátký komentář k rezervaci (volitelné)"></textarea>
            <button type="submit" class="button small">Odeslat hodnocení</button>
          </form>
        `
        : "";
    const reviewHintForProvider =
      mode === "provider" && isMutuallyCompleted
        ? hasReviewByClient
          ? `<div class="card-meta-row"><span class="meta-pill is-success">Klient přidal hodnocení</span></div>`
          : `<div class="card-meta-row"><span class="meta-pill">Čeká se na hodnocení klienta</span></div>`
        : "";
    const reportIssueButton = ["pending", "confirmed", "completed"].includes(
      String(booking.status || ""),
    )
      ? `
        <div class="card-meta-row">
          <button
            type="button"
            class="button small ghost"
            data-report-booking-issue="${escapeHtml(booking.id)}"
          >Nahlásit problém</button>
        </div>
      `
      : "";
    const calendarActions = ["confirmed", "completed"].includes(
      String(booking.status || ""),
    )
      ? `
        <div class="card-meta-row">
          <a href="${buildGoogleCalendarUrl(booking, mode)}" class="button small ghost" target="_blank" rel="noopener noreferrer">Google Kalendář</a>
          <a href="/api/bookings/${encodeURIComponent(booking.id)}/calendar.ics" class="button small ghost">Stáhnout ICS</a>
        </div>
      `
      : "";

    return `
      <article class="card">
        <div class="card-body">
          <h3 class="card-title"><a href="${link}">${escapeHtml(title || "")}</a></h3>
          <p class="card-meta">${escapeHtml(counterpart || "")}</p>
          ${flowHint ? `<p class="card-meta compact-text">${escapeHtml(flowHint)}</p>` : ""}
          <div class="card-meta-row">
            <span class="meta-pill booking-state-pill ${escapeHtml(getBookingStatusBadgeClass(booking.status))}">
              <span aria-hidden="true">${escapeHtml(getBookingStatusIcon(booking.status))}</span>
              <span>${escapeHtml(getBookingStatusLabel(booking.status))}</span>
            </span>
            <span class="meta-pill">${escapeHtml(requestedAt)}</span>
            ${priceLabel ? `<span class="meta-pill">${escapeHtml(priceLabel)}</span>` : ""}
            ${paymentLabel ? `<span class="meta-pill booking-state-pill ${escapeHtml(getBookingPaymentBadgeClass(booking.payment_status))}"><span aria-hidden="true">${escapeHtml(paymentIcon)}</span><span>${escapeHtml(paymentLabel)}</span></span>` : ""}
            ${paymentDueLabel ? `<span class="meta-pill">${escapeHtml(paymentDueLabel)}</span>` : ""}
            ${depositLabel ? `<span class="meta-pill">${escapeHtml(depositLabel)}</span>` : ""}
            ${walletAppliedLabel ? `<span class="meta-pill">${escapeHtml(walletAppliedLabel)}</span>` : ""}
            ${remainingPaymentLabel ? `<span class="meta-pill">${escapeHtml(remainingPaymentLabel)}</span>` : ""}
            ${providerDoneLabel ? `<span class="meta-pill">${escapeHtml(providerDoneLabel)}</span>` : ""}
            ${clientDoneLabel ? `<span class="meta-pill">${escapeHtml(clientDoneLabel)}</span>` : ""}
            ${creditsLabel ? `<span class="meta-pill">${escapeHtml(creditsLabel)}</span>` : ""}
          </div>
          ${actions}
          ${repeatAction}
          ${calendarActions}
          ${messageButton}
          ${reportIssueButton}
          ${reviewButton}
          ${reviewHintForProvider}
        </div>
      </article>`;
  }

  function showToast(message, type) {
    const container =
      document.getElementById("toast-container") ||
      (() => {
        const el = document.createElement("div");
        el.id = "toast-container";
        el.className = "toast-container";
        document.body.appendChild(el);
        return el;
      })();

    const toast = document.createElement("div");
    toast.className = `toast ${type || ""}`;
    toast.textContent = message;
    container.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add("is-visible"));
    setTimeout(() => {
      toast.classList.remove("is-visible");
      setTimeout(() => toast.remove(), 300);
    }, 4000);
  }

  let navMessagesPollTimer = null;

  function renderAccountNavLink(accountHref, accountLabel, unreadCount = 0) {
    const count = Number(unreadCount || 0);
    const badge =
      count > 0
        ? `<span class="nav-message-badge" aria-label="${escapeHtml(String(count))} nepřečtených zpráv">${escapeHtml(count > 99 ? "99+" : String(count))}</span>`
        : "";

    return `
      <a href="${accountHref}" class="nav-account-link">
        <span>${accountLabel}</span>
        ${badge}
      </a>
    `;
  }

  async function getUnreadConversationCount() {
    try {
      const data = await requestJson("/api/conversations");
      return (data.conversations || []).reduce(
        (sum, item) => sum + Number(item.unread_count || 0),
        0,
      );
    } catch (_) {
      return 0;
    }
  }

  function stopNavMessagesPolling() {
    if (navMessagesPollTimer) {
      window.clearInterval(navMessagesPollTimer);
      navMessagesPollTimer = null;
    }
  }

  function startNavMessagesPolling(currentUser) {
    stopNavMessagesPolling();

    if (!currentUser?.emailVerified) {
      return;
    }

    navMessagesPollTimer = window.setInterval(async () => {
      if (document.hidden) {
        return;
      }

      const nav = document.querySelector(".nav-links");
      const accountLink = nav?.querySelector(".nav-account-link");

      if (!nav || !accountLink) {
        return;
      }

      const unreadCount = await getUnreadConversationCount();
      const badge = accountLink.querySelector(".nav-message-badge");

      if (unreadCount > 0) {
        if (badge) {
          badge.textContent = unreadCount > 99 ? "99+" : String(unreadCount);
          badge.setAttribute("aria-label", `${unreadCount} nepřečtených zpráv`);
        } else {
          accountLink.insertAdjacentHTML(
            "beforeend",
            `<span class="nav-message-badge" aria-label="${unreadCount} nepřečtených zpráv">${unreadCount > 99 ? "99+" : unreadCount}</span>`,
          );
        }
      } else if (badge) {
        badge.remove();
      }
    }, 12000);
  }

  async function syncNavigation() {
    const nav = document.querySelector(".nav-links");
    if (!nav) return;

    let currentUser = null;
    try {
      const data = await requestJson("/api/me");
      currentUser = data.user;
    } catch (error) {
      currentUser = null;
    }

    if (currentUser) {
      const accountHref = currentUser.emailVerified
        ? "/dashboard"
        : "/verify-email";
      const accountLabel = currentUser.emailVerified
        ? "Můj účet"
        : "Ověřit e-mail";
      const adminLink = currentUser.isAdmin ? `<a href="/admin">Admin</a>` : "";
      const unreadCount = currentUser.emailVerified
        ? await getUnreadConversationCount()
        : 0;
      nav.innerHTML = `
        <a href="/">Domů</a>
        <a href="/leaderboard">Leaderboard</a>
        <a href="/search">Pokročilé vyhledávání</a>
        ${adminLink}
        ${renderAccountNavLink(accountHref, accountLabel, unreadCount)}
        <button type="button" class="button ghost" id="nav-logout">Odhlásit</button>
        ${renderThemeToggle()}
      `;
      bindThemeToggle();
      startNavMessagesPolling(currentUser);
      const logoutBtn = document.getElementById("nav-logout");
      if (logoutBtn) {
        logoutBtn.addEventListener("click", async () => {
          try {
            stopNavMessagesPolling();
            await requestJson("/api/logout", { method: "POST" });
            window.location.href = "/";
          } catch (error) {
            showToast("Odhlášení se nezdařilo.", "error");
          }
        });
      }
    } else {
      nav.innerHTML = `
        <a href="/">Domů</a>
        <a href="/leaderboard">Leaderboard</a>
        <a href="/search">Pokročilé vyhledávání</a>
        <a href="/login">Přihlášení</a>
        <a href="/register" class="button secondary">Registrace</a>
        ${renderThemeToggle()}
      `;
      bindThemeToggle();
      stopNavMessagesPolling();
    }
  }

  function initIntroLoader() {
    const introLoaderStorageKey = "marketplace.introLoaderSeen";
    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (prefersReduced) return;

    try {
      if (window.localStorage.getItem(introLoaderStorageKey) === "1") {
        return;
      }
      window.localStorage.setItem(introLoaderStorageKey, "1");
    } catch (error) {
      // Ignore storage access problems and fall back to showing the loader.
    }

    const intro = document.createElement("div");
    intro.className = "intro-loader";
    intro.setAttribute("aria-hidden", "true");
    intro.innerHTML = `
      <div class="intro-loader-card">
        <div class="intro-loader-map" aria-hidden="true">
          <svg viewBox="0 0 1000 600" role="presentation" xmlns="http://www.w3.org/2000/svg">
            <!-- Boundary simplified from Natural Earth 1:10m data into 233 points for the loader. -->
            <path class="intro-loader-shape" d="M 412.1 76.3 L 435.5 76.2 L 437.4 55.1 L 432.6 48.0 L 438.4 42.1 L 452.6 50.5 L 457.5 44.0 L 461.0 51.1 L 468.8 51.2 L 474.6 56.4 L 472.7 67.6 L 477.0 77.1 L 484.3 82.0 L 486.3 93.9 L 498.0 88.6 L 525.2 98.0 L 530.9 103.1 L 545.6 100.8 L 553.2 115.0 L 565.9 112.2 L 570.0 114.3 L 573.7 123.4 L 571.4 130.1 L 577.2 129.1 L 585.6 121.0 L 597.7 125.8 L 605.4 118.0 L 618.9 121.6 L 631.7 137.7 L 627.5 139.5 L 627.0 147.4 L 621.8 153.5 L 613.0 153.5 L 602.6 162.3 L 601.0 171.8 L 605.4 172.6 L 609.5 180.6 L 620.6 179.5 L 624.3 190.3 L 633.4 194.7 L 646.6 213.7 L 650.9 227.5 L 663.7 237.9 L 669.2 237.5 L 685.0 218.1 L 703.7 212.5 L 704.4 208.6 L 711.8 211.4 L 708.1 197.4 L 699.8 190.2 L 691.6 171.3 L 695.2 166.2 L 727.7 178.0 L 735.3 177.7 L 738.5 186.5 L 755.7 191.5 L 753.2 192.5 L 756.2 202.7 L 762.5 200.0 L 767.5 206.8 L 773.6 201.5 L 795.4 202.2 L 802.8 191.6 L 806.0 191.9 L 809.6 196.4 L 807.6 204.2 L 811.4 211.6 L 801.6 220.7 L 789.9 223.1 L 789.2 226.8 L 795.8 235.1 L 809.3 237.5 L 807.6 240.5 L 813.6 252.2 L 823.9 263.1 L 850.1 257.0 L 846.1 247.7 L 858.2 253.9 L 859.1 259.9 L 880.5 268.9 L 885.5 277.0 L 895.9 271.9 L 911.2 279.4 L 921.8 277.2 L 922.8 286.8 L 926.5 288.8 L 922.8 298.8 L 929.7 318.0 L 944.7 327.5 L 952.9 327.5 L 959.0 360.9 L 950.9 362.1 L 945.3 367.3 L 932.2 363.8 L 918.5 367.0 L 915.7 375.7 L 902.4 387.3 L 898.4 386.4 L 898.1 396.4 L 867.6 414.1 L 861.7 425.9 L 856.0 458.7 L 847.5 464.6 L 834.1 466.5 L 829.2 482.7 L 817.9 485.4 L 808.6 497.6 L 782.5 508.2 L 771.4 501.9 L 760.7 506.8 L 745.2 498.7 L 732.6 498.3 L 725.2 503.7 L 713.2 522.2 L 702.3 552.2 L 697.6 546.6 L 692.5 528.0 L 682.5 530.1 L 665.6 524.8 L 661.3 515.5 L 644.5 509.7 L 633.1 512.0 L 622.6 526.2 L 585.4 523.0 L 557.0 503.9 L 558.3 502.0 L 551.2 499.9 L 549.2 495.6 L 530.5 498.6 L 499.1 480.3 L 475.2 471.5 L 470.3 479.1 L 457.2 481.9 L 456.6 470.1 L 438.4 466.6 L 435.0 467.3 L 433.1 474.6 L 429.7 518.7 L 410.8 515.9 L 407.4 526.9 L 397.6 537.7 L 393.8 558.1 L 388.2 552.6 L 384.2 553.0 L 382.7 548.6 L 374.5 551.3 L 364.2 544.0 L 357.1 556.0 L 346.2 561.8 L 307.5 552.9 L 302.8 544.8 L 306.3 538.9 L 300.8 532.0 L 276.9 518.0 L 264.5 496.7 L 252.7 491.2 L 248.8 480.0 L 236.2 475.0 L 231.6 481.8 L 224.1 477.1 L 218.2 470.1 L 216.6 460.5 L 206.7 448.9 L 190.3 443.7 L 166.0 406.4 L 150.3 397.0 L 146.5 400.6 L 135.8 398.5 L 129.2 386.1 L 117.6 378.0 L 114.8 361.0 L 109.3 358.4 L 104.4 342.9 L 98.3 337.8 L 97.6 327.2 L 87.1 320.8 L 82.2 311.8 L 91.6 304.1 L 92.9 293.2 L 95.7 294.0 L 101.3 277.6 L 93.0 272.1 L 91.4 261.7 L 63.6 248.1 L 54.4 232.7 L 53.9 219.0 L 40.9 206.3 L 45.2 199.2 L 40.4 191.0 L 50.4 191.8 L 54.3 200.8 L 62.7 203.4 L 61.3 208.0 L 70.9 223.6 L 75.8 203.0 L 99.4 175.5 L 124.1 174.2 L 130.4 166.5 L 141.2 164.0 L 159.6 172.2 L 165.6 166.0 L 167.3 153.5 L 187.8 152.6 L 197.6 134.7 L 207.6 136.0 L 216.1 124.9 L 226.9 131.5 L 237.2 117.8 L 236.1 111.7 L 241.7 108.4 L 279.5 104.8 L 285.9 100.8 L 287.3 92.8 L 296.5 88.2 L 306.7 88.1 L 327.9 78.6 L 333.5 71.9 L 349.1 71.7 L 353.9 63.2 L 345.2 59.6 L 341.8 56.3 L 343.3 52.8 L 334.4 50.1 L 341.0 38.7 L 356.0 43.7 L 364.8 42.3 L 367.5 38.6 L 380.0 51.6 L 376.8 65.0 L 387.5 63.2 L 385.3 79.0 L 402.2 86.4 L 410.0 82.0 Z" />
            <path class="intro-loader-route route-1" d="M 217.3 312.8 C 265 270 309 252 361.5 241.6" />
            <path class="intro-loader-route route-2" d="M 361.5 241.6 C 392 174 415 126 445.5 95.8" />
            <path class="intro-loader-route route-3" d="M 361.5 241.6 C 424 220 485 211 551.1 213.4" />
            <path class="intro-loader-route route-4" d="M 543.8 250.3 C 600 306 626 370 656.3 427.5" />
            <path class="intro-loader-route route-5" d="M 656.3 427.5 C 705 397 720 365 744.0 343.3" />
            <path class="intro-loader-route route-6" d="M 744.0 343.3 C 803 334 842 313 881.4 295.4" />
            <path class="intro-loader-route route-7" d="M 148.5 208.6 C 162 246 184 285 217.3 312.8" />
            <path class="intro-loader-route route-8" d="M 307.5 118.0 C 350 100 393 88 445.5 95.8" />
            <path class="intro-loader-route route-9" d="M 361.5 241.6 C 340 198 326 153 307.5 118.0" />
            <path class="intro-loader-route route-10" d="M 366.4 474.1 C 418 431 466 399 518.1 385.1 C 570 378 616 398 656.3 427.5" />
            <path class="intro-loader-route route-11" d="M 518.1 385.1 C 522 336 531 292 543.8 250.3" />
            <path class="intro-loader-route route-12" d="M 656.3 427.5 C 708 439 757 438 800.3 421.3 C 789 390 766 363 744.0 343.3" />
            <circle class="intro-loader-node node-1" cx="217.3" cy="312.8" r="15" data-city="Plzeň" />
            <circle class="intro-loader-node node-2" cx="361.5" cy="241.6" r="15" data-city="Praha" />
            <circle class="intro-loader-node node-3" cx="543.8" cy="250.3" r="15" data-city="Pardubice" />
            <circle class="intro-loader-node node-4" cx="551.1" cy="213.4" r="15" data-city="Hradec Králové" />
            <circle class="intro-loader-node node-5" cx="445.5" cy="95.8" r="15" data-city="Liberec" />
            <circle class="intro-loader-node node-6" cx="656.3" cy="427.5" r="15" data-city="Brno" />
            <circle class="intro-loader-node node-7" cx="744.0" cy="343.3" r="15" data-city="Olomouc" />
            <circle class="intro-loader-node node-8" cx="881.4" cy="295.4" r="15" data-city="Ostrava" />
            <circle class="intro-loader-node node-9" cx="148.5" cy="208.6" r="15" data-city="Karlovy Vary" />
            <circle class="intro-loader-node node-10" cx="307.5" cy="118.0" r="15" data-city="Ústí nad Labem" />
            <circle class="intro-loader-node node-11" cx="366.4" cy="474.1" r="15" data-city="České Budějovice" />
            <circle class="intro-loader-node node-12" cx="518.1" cy="385.1" r="15" data-city="Jihlava" />
            <circle class="intro-loader-node node-13" cx="800.3" cy="421.3" r="15" data-city="Zlín" />
          </svg>
        </div>
        <div class="intro-loader-copy">
          <p class="intro-loader-kicker">Barber Go Home po Česku</p>
          <h2>Propojujeme klienty a barber služby napříč ČR</h2>
          <p>Načítáme města, nabídky a dostupné termíny.</p>
          <div class="intro-loader-status">
            <span class="intro-loader-dot"></span>
            <span>Ladíme barber nabídky po ČR</span>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(intro);
    document.body.classList.add("has-intro-loader");

    // Calculate and set path lengths for route drawing animation
    const routes = intro.querySelectorAll(".intro-loader-route");
    routes.forEach((route) => {
      const length = route.getTotalLength();
      route.style.strokeDasharray = length;
      route.style.strokeDashoffset = length;
    });

    const startedAt = Date.now();

    const dismissIntro = () => {
      const elapsed = Date.now() - startedAt;
      const remaining = Math.max(0, 3200 - elapsed);

      window.setTimeout(() => {
        intro.classList.add("is-leaving");
        document.body.classList.remove("has-intro-loader");

        intro.addEventListener(
          "transitionend",
          () => {
            intro.remove();
          },
          { once: true },
        );
      }, remaining);
    };

    document.addEventListener("click", dismissIntro, { once: true });
    document.addEventListener("keydown", dismissIntro, { once: true });

    window.setTimeout(dismissIntro, 6000);
  }

  function initAutocomplete(inputEl, values, datalistId) {
    if (!inputEl) return;

    const suggestionValues = [
      ...new Set(
        (values || []).map((value) => String(value).trim()).filter(Boolean),
      ),
    ];

    function normalizeValue(value) {
      return value
        .toLocaleLowerCase("cs-CZ")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
    }

    function rankSuggestions(query) {
      const normalizedQuery = normalizeValue(query.trim());
      if (!normalizedQuery) {
        return suggestionValues;
      }

      const startsWith = [];
      const includes = [];

      suggestionValues.forEach((value) => {
        const normalizedValue = normalizeValue(value);
        if (normalizedValue.startsWith(normalizedQuery)) {
          startsWith.push(value);
        } else if (normalizedValue.includes(normalizedQuery)) {
          includes.push(value);
        }
      });

      return [...startsWith, ...includes];
    }

    if (inputEl._appAutocomplete) {
      inputEl._appAutocomplete.setValues(suggestionValues);
      return;
    }

    const dropdown = document.createElement("div");
    dropdown.id = datalistId || "autocomplete-list";
    dropdown.className = "autocomplete-menu hidden";
    dropdown.setAttribute("role", "listbox");
    document.body.appendChild(dropdown);

    inputEl.setAttribute("autocomplete", "off");
    inputEl.setAttribute("aria-expanded", "false");
    inputEl.setAttribute("aria-controls", dropdown.id);

    const state = {
      values: suggestionValues,
      activeIndex: -1,
    };

    function setValues(nextValues) {
      const updated = [
        ...new Set(
          (nextValues || [])
            .map((value) => String(value).trim())
            .filter(Boolean),
        ),
      ];
      suggestionValues.splice(0, suggestionValues.length, ...updated);
      state.values = suggestionValues;
      if (!dropdown.classList.contains("hidden")) {
        renderDropdown();
      }
    }

    function positionDropdown() {
      const rect = inputEl.getBoundingClientRect();
      dropdown.style.left = `${rect.left + window.scrollX}px`;
      dropdown.style.top = `${rect.bottom + window.scrollY + 6}px`;
      dropdown.style.width = `${rect.width}px`;
    }

    function closeDropdown() {
      state.activeIndex = -1;
      dropdown.classList.add("hidden");
      dropdown.innerHTML = "";
      inputEl.setAttribute("aria-expanded", "false");
    }

    function commitValue(value) {
      inputEl.value = value;
      closeDropdown();
      inputEl.dispatchEvent(new Event("input", { bubbles: true }));
      inputEl.dispatchEvent(new Event("change", { bubbles: true }));
    }

    function renderDropdown() {
      const items = rankSuggestions(inputEl.value);
      if (!items.length) {
        closeDropdown();
        return;
      }

      if (state.activeIndex >= items.length) {
        state.activeIndex = 0;
      }

      dropdown.innerHTML = items
        .map(
          (value, index) => `
          <button
            type="button"
            class="autocomplete-option${index === state.activeIndex ? " is-active" : ""}"
            data-value="${escapeHtml(value)}"
            role="option"
            aria-selected="${index === state.activeIndex ? "true" : "false"}"
          >${escapeHtml(value)}</button>
        `,
        )
        .join("");

      positionDropdown();
      dropdown.classList.remove("hidden");
      inputEl.setAttribute("aria-expanded", "true");

      const activeOption = dropdown.querySelector(
        ".autocomplete-option.is-active",
      );
      if (activeOption) {
        activeOption.scrollIntoView({ block: "nearest" });
      }
    }

    inputEl.addEventListener("focus", () => {
      state.activeIndex = -1;
      renderDropdown();
    });

    inputEl.addEventListener("input", () => {
      state.activeIndex = -1;
      renderDropdown();
    });

    inputEl.addEventListener("keydown", (event) => {
      const items = rankSuggestions(inputEl.value);
      if (!items.length) {
        return;
      }

      if (event.key === "ArrowDown") {
        event.preventDefault();
        state.activeIndex =
          (state.activeIndex + 1 + items.length) % items.length;
        renderDropdown();
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        state.activeIndex =
          (state.activeIndex - 1 + items.length) % items.length;
        renderDropdown();
      } else if (
        event.key === "Enter" &&
        !dropdown.classList.contains("hidden") &&
        state.activeIndex >= 0
      ) {
        event.preventDefault();
        commitValue(items[state.activeIndex]);
      } else if (event.key === "Escape") {
        closeDropdown();
      }
    });

    inputEl.addEventListener("blur", () => {
      window.setTimeout(closeDropdown, 120);
    });

    dropdown.addEventListener("mousedown", (event) => {
      event.preventDefault();
    });

    dropdown.addEventListener("click", (event) => {
      const option = event.target.closest(".autocomplete-option");
      if (!option) {
        return;
      }
      commitValue(option.dataset.value || "");
    });

    document.addEventListener("click", (event) => {
      if (event.target === inputEl || dropdown.contains(event.target)) {
        return;
      }
      closeDropdown();
    });

    window.addEventListener("resize", () => {
      if (!dropdown.classList.contains("hidden")) {
        positionDropdown();
      }
    });

    window.addEventListener(
      "scroll",
      () => {
        if (!dropdown.classList.contains("hidden")) {
          positionDropdown();
        }
      },
      true,
    );

    inputEl._appAutocomplete = { setValues };
  }

  function initLocationAutocomplete(inputEl, datalistId) {
    const cities = [
      "Praha",
      "Brno",
      "Ostrava",
      "Plzeň",
      "Liberec",
      "Olomouc",
      "České Budějovice",
      "Hradec Králové",
      "Pardubice",
      "Zlín",
      "Kladno",
      "Most",
      "Karviná",
      "Frýdek-Místek",
      "Opava",
      "Jihlava",
      "Ústí nad Labem",
      "Děčín",
      "Karlovy Vary",
      "Kroměříž",
      "Teplice",
      "Chomutov",
      "Příbram",
      "Jablonec nad Nisou",
      "Mladá Boleslav",
      "Prostějov",
      "Tábor",
      "Třebíč",
      "Cheb",
      "Litoměřice",
      "Písek",
      "Havlíčkův Brod",
    ];

    initAutocomplete(inputEl, cities, datalistId || "location-list");
  }

  function formatDateInput(dateStr) {
    if (!dateStr) return "";
    const date = new Date(dateStr);
    return date.toLocaleDateString("cs-CZ", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: APP_TIME_ZONE,
    });
  }

  function initFooterTemplate() {
    if (!document.body || document.querySelector(".site-footer")) {
      return;
    }

    const footer = document.createElement("footer");
    footer.className = "site-footer";
    footer.innerHTML = `
      <div class="site-footer-inner">
        <div class="footer-brand-block">
          <a href="/" class="brand footer-brand">Barber Go Home</a>
          <p class="footer-copy">Platforma, kde klient rychle najde svého barbera a barber získá nové rezervace bez zbytečného chaosu.</p>
          <p class="footer-meta">Rezervace, nabídky a poptávky na jednom místě.</p>
        </div>
        <nav class="footer-nav" aria-label="Footer navigace">
          <span class="footer-title">Navigace</span>
          <a href="/">Domů</a>
          <a href="/leaderboard">Leaderboard</a>
          <a href="/search">Vyhledávání</a>
          <a href="/dashboard">Můj účet</a>
        </nav>
        <div class="footer-socials" aria-label="Sociální sítě">
          <span class="footer-title">Komunita</span>
          <a href="https://instagram.com" target="_blank" rel="noopener noreferrer">Instagram</a>
          <a href="https://facebook.com" target="_blank" rel="noopener noreferrer">Facebook</a>
          <a href="https://tiktok.com" target="_blank" rel="noopener noreferrer">TikTok</a>
        </div>
        <div class="footer-legal">
          <span class="footer-title">Info</span>
          <a href="/terms">Smluvní podmínky</a>
          <a href="/register">Začít zdarma</a>
        </div>
      </div>
    `;

    document.body.appendChild(footer);
  }

  Object.assign(window.appShared, {
    escapeHtml,
    requestJson,
    clearBoxMessage,
    createEmptyState,
    formatDateTime,
    formatRole,
    getBookingPaymentBadgeClass,
    getBookingPaymentStatusLabel,
    renderMarketCard,
    renderOfferCarousel,
    renderOfferList,
    renderRequestCarousel,
    renderBookingCard,
    renderRating,
    showToast,
    showMessage,
    setBoxMessage,
    syncNavigation,
    initAutocomplete,
    destroyRequestCarousels,
    initIntroLoader,
    initRequestCarousels,
    initLocationAutocomplete,
    formatDateInput,
    applyTheme,
    clearMessage,
    readProviderPhotoAsDataUrl,
    uploadProviderPhoto,
  });

  initTheme();
  normalizeTopbarBrand();

  document.addEventListener("click", (event) => {
    const card = event.target.closest(".market-item[data-href]");
    if (!card) {
      return;
    }

    if (
      event.target.closest("a, button, input, select, textarea, label, form")
    ) {
      return;
    }

    window.location.href = card.dataset.href;
  });

  document.addEventListener("keydown", (event) => {
    const card = event.target.closest(".market-item[data-href]");
    if (!card) {
      return;
    }

    if (event.key !== "Enter" && event.key !== " ") {
      return;
    }

    event.preventDefault();
    window.location.href = card.dataset.href;
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      if (document.body.dataset.page === "home") {
        initIntroLoader();
      }
      initFooterTemplate();
      initTopbarScroll();
    });
  } else {
    if (document.body.dataset.page === "home") {
      initIntroLoader();
    }
    initFooterTemplate();
    initTopbarScroll();
  }

  function initTopbarScroll() {
    const topbar = document.querySelector(".topbar");
    if (!topbar) return;

    // Inject scroll shortcut buttons
    const shortcuts = document.createElement("div");
    shortcuts.className = "scroll-shortcuts";
    shortcuts.innerHTML = `
      <button class="scroll-shortcut" id="scroll-top-btn" aria-label="Nahoru" title="Nahoru">
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <path d="M9 13.5V4.5M9 4.5L4.5 9M9 4.5L13.5 9" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </button>
      <button class="scroll-shortcut" id="scroll-bottom-btn" aria-label="Dolů" title="Dolů">
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <path d="M9 4.5V13.5M9 13.5L4.5 9M9 13.5L13.5 9" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </button>
    `;
    document.body.appendChild(shortcuts);

    document.getElementById("scroll-top-btn").addEventListener("click", () => {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
    document
      .getElementById("scroll-bottom-btn")
      .addEventListener("click", () => {
        window.scrollTo({
          top: document.body.scrollHeight,
          behavior: "smooth",
        });
      });

    let lastY = window.scrollY;
    let ticking = false;

    window.addEventListener(
      "scroll",
      () => {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(() => {
          const currentY = window.scrollY;
          const atTop = currentY < 80;
          const atBottom =
            window.innerHeight + currentY >= document.body.scrollHeight - 40;

          // Show/hide whole group
          shortcuts.classList.toggle("is-visible", currentY > 80);

          // Hide up btn when at top, down btn when at bottom
          document
            .getElementById("scroll-top-btn")
            .classList.toggle("is-hidden", atTop);
          document
            .getElementById("scroll-bottom-btn")
            .classList.toggle("is-hidden", atBottom);

          // Hide topbar on scroll down
          if (currentY > lastY && currentY > 80) {
            topbar.classList.add("is-hidden");
          } else {
            topbar.classList.remove("is-hidden");
          }
          lastY = currentY;
          ticking = false;
        });
      },
      { passive: true },
    );
  }
})();
