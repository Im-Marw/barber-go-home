(function () {
  const {
    clearBoxMessage,
    createEmptyState,
    escapeHtml,
    formatDateTime,
    renderRating,
    requestJson,
    setBoxMessage,
    syncNavigation
  } = window.appShared;

  function renderReviews(reviews) {
    if (!reviews.length) {
      return createEmptyState("Zatím nejsou žádné recenze.");
    }

    return reviews
      .map(
        (review) => `
          <article class="review-item">
            <h3>${renderRating(review.rating, 0)}</h3>
            <p>${escapeHtml(review.comment)}</p>
            <p class="card-meta">Autor: ${escapeHtml(review.author_name)}</p>
          </article>
        `
      )
      .join("");
  }

  function renderReviewForm(offer, currentUser, canReviewProvider) {
    if (!currentUser) {
      return `
        <article class="info-card">
          <h2>Přidat recenzi</h2>
          <p class="muted">Pro přidání recenze se nejdřív přihlas.</p>
          <a href="/login?next=${encodeURIComponent(window.location.pathname)}" class="button small-button">Přihlásit se</a>
        </article>
      `;
    }

    if (!currentUser.emailVerified) {
      return `
        <article class="info-card">
          <h2>Přidat recenzi</h2>
          <p class="muted">Nejdřív ověř svůj e-mail kódem z registrace.</p>
          <a href="/verify-email" class="button small-button">Ověřit e-mail</a>
        </article>
      `;
    }

    if (currentUser.id === offer.user_id) {
      return `
        <article class="info-card">
          <h2>Přidat recenzi</h2>
          <p class="muted">Svoji vlastní službu hodnotit nemůžeš.</p>
        </article>
      `;
    }

    if (!canReviewProvider) {
      return `
        <article class="info-card">
          <h2>Přidat recenzi</h2>
          <p class="muted">Recenzi přidáš jen u své vlastní rezervace a až po potvrzení dokončení od obou stran.</p>
        </article>
      `;
    }

    return `
      <article class="info-card">
        <h2>Přidat recenzi</h2>
        <p class="muted">Hodnocení přidáš jen přímo u své dokončené rezervace v přehledu nebo v kartě rezervace.</p>
      </article>
    `;
  }

  function renderFeaturedSlot(item, index) {
    const src = item.file_url || "";
    const label = item.media_type === "video" ? `Video nabídky ${index + 1}` : `Fotka nabídky ${index + 1}`;
    if (item.media_type === "video") {
      return `<video class="gallery-featured-media" controls controlslist="nodownload" playsinline preload="metadata" src="${escapeHtml(src)}" aria-label="${escapeHtml(label)}"></video>`;
    }
    return `<img class="gallery-featured-media" src="${escapeHtml(src)}" alt="${escapeHtml(label)}" loading="eager" />`;
  }

  function renderThumbSlot(item, index) {
    const src = item.file_url || "";
    if (item.media_type === "video") {
      return `<span class="gallery-strip-video-icon" aria-hidden="true">&#9654;</span><video class="gallery-strip-media" src="${escapeHtml(src)}" preload="none" muted></video>`;
    }
    return `<img class="gallery-strip-media" src="${escapeHtml(src)}" alt="" loading="lazy" />`;
  }

  function renderOfferMediaGallery(offer) {
    const media = Array.isArray(offer.media) ? offer.media : [];
    if (!media.length) return "";

    const hasMultiple = media.length > 1;
    const navHtml = hasMultiple ? `
      <button class="gallery-nav-btn gallery-nav-prev" data-gallery-nav="-1" aria-label="Předchozí">&#8249;</button>
      <button class="gallery-nav-btn gallery-nav-next" data-gallery-nav="1" aria-label="Další">&#8250;</button>
    ` : "";
    const counterHtml = hasMultiple ? `<span class="gallery-counter" data-gallery-counter>1 / ${media.length}</span>` : "";
    const expandHtml = `<button class="gallery-expand-btn ${media[0]?.media_type === "video" ? "hidden" : ""}" data-gallery-expand aria-label="Na celou obrazovku"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg></button>`;

    const thumbsHtml = hasMultiple ? `
      <div class="gallery-strip" role="list" aria-label="Všechna média">
        ${media.map((item, i) => `
          <button class="gallery-strip-thumb${i === 0 ? " is-active" : ""}" data-gallery-index="${i}" role="listitem" aria-label="${item.media_type === "video" ? "Video" : "Fotka"} ${i + 1}" aria-pressed="${i === 0 ? "true" : "false"}">
            ${renderThumbSlot(item, i)}
          </button>
        `).join("")}
      </div>
    ` : "";

    return `
      <div class="offer-detail-gallery-block" data-gallery-root>
        <div class="gallery-featured" data-gallery-featured>
          ${renderFeaturedSlot(media[0], 0)}
          <div class="gallery-overlay">
            ${navHtml}
            <div class="gallery-overlay-corner">
              ${counterHtml}
              ${expandHtml}
            </div>
          </div>
        </div>
        ${thumbsHtml}
      </div>
      <div class="gallery-lightbox" data-gallery-lightbox role="dialog" aria-modal="true" aria-label="Prohlížeč médií">
        <button class="gallery-lightbox-close" data-gallery-lightbox-close aria-label="Zavřít">&#10005;</button>
        <button class="gallery-lightbox-nav gallery-lightbox-prev" data-lightbox-nav="-1" aria-label="Předchozí">&#8249;</button>
        <div class="gallery-lightbox-content" data-gallery-lightbox-content></div>
        <button class="gallery-lightbox-nav gallery-lightbox-next" data-lightbox-nav="1" aria-label="Další">&#8250;</button>
        <span class="gallery-lightbox-counter" data-lightbox-counter></span>
      </div>
    `;
  }

  function renderPortfolioHighlights(offer) {
    const categoryLabels = {
      haircut: "Střih",
      beard: "Vousy",
      combo: "Kombo",
      kids: "Dětský střih",
      styling: "Styling / event",
      travel: "Výjezd"
    };
    const clientTypeLabels = { male: "Muži", female: "Ženy", both: "Muži i ženy" };
    const stats = [
      ["Kategorie", offer.service_category ? categoryLabels[offer.service_category] || offer.service_category : "Neuvedeno"],
      ["Délka služby", offer.duration_minutes ? `${offer.duration_minutes} min` : "Dle domluvy"],
      ["Typ klienta", offer.client_type ? clientTypeLabels[offer.client_type] || offer.client_type : "Neuvedeno"],
      ["Dostupnost", offer.available_at ? formatDateTime(offer.available_at) : "Dle dohody"],
      ["Dojezd", offer.travel_km ? `${Number(offer.travel_km).toLocaleString("cs-CZ")} km` : "Neuvedeno"],
      ["Oblast", offer.service_area || offer.provider_city || offer.city || "Neuvedeno"]
    ];

    return `
      <section class="offer-detail-section">
        <h2>Portfolio služby</h2>
        <div class="portfolio-summary-grid">
          ${stats.map(([label, value]) => `
            <article class="portfolio-stat-card">
              <p class="portfolio-stat-label">${escapeHtml(label)}</p>
              <p class="portfolio-stat-value">${escapeHtml(value)}</p>
            </article>
          `).join("")}
        </div>
      </section>
    `;
  }

  function renderProviderOtherOffers(providerOffers = []) {
    if (!providerOffers.length) {
      return "";
    }

    const categoryLabels = {
      haircut: "Střih",
      beard: "Vousy",
      combo: "Kombo",
      kids: "Dětský střih",
      styling: "Styling / event",
      travel: "Výjezd"
    };

    const cards = providerOffers.map((item) => {
      const coverImage = Array.isArray(item.media) && item.media.length
        ? item.media.find((mediaItem) => mediaItem.media_type === "image")?.file_url || item.media[0].file_url || ""
        : item.profile_photo_url || "";
      const category = item.service_category ? categoryLabels[item.service_category] || item.service_category : "Služba";
      const duration = item.duration_minutes ? `${item.duration_minutes} min` : null;
      const price = item.price ? `${Number(item.price).toLocaleString("cs-CZ")} Kč` : "Cena na domluvě";
      const rating = Number(item.average_rating || 0) > 0
        ? renderRating(item.average_rating, item.review_count)
        : `<span class="muted">Novější služba</span>`;
      const availability = item.available_at ? formatDateTime(item.available_at) : "Termín dle domluvy";
      const description = String(item.price_details || item.description || "").trim();
      const teaser = description.length > 120 ? `${description.slice(0, 117).trim()}...` : description;

      return `
        <a href="/offers/${encodeURIComponent(item.id)}" class="related-offer-card">
          <div class="related-offer-media">
            ${coverImage
              ? `<img src="${escapeHtml(coverImage)}" alt="${escapeHtml(item.title || "Služba barbera")}" loading="lazy" />`
              : `<span class="related-offer-placeholder">${escapeHtml(String(item.author_name || "B").charAt(0).toUpperCase())}</span>`}
            <div class="related-offer-badges">
              <span class="meta-pill">${escapeHtml(category)}</span>
              ${duration ? `<span class="meta-pill">${escapeHtml(duration)}</span>` : ""}
            </div>
          </div>
          <div class="related-offer-body">
            <div class="related-offer-topline">
              <p class="related-offer-price">${escapeHtml(price)}</p>
              <span class="related-offer-arrow" aria-hidden="true">↗</span>
            </div>
            <h3>${escapeHtml(item.title || "Další služba")}</h3>
            <div class="related-offer-rating">${rating}</div>
            <p class="related-offer-meta">${escapeHtml(availability)}</p>
            ${teaser ? `<p class="related-offer-copy">${escapeHtml(teaser)}</p>` : ""}
          </div>
        </a>
      `;
    }).join("");

    return `
      <section class="offer-detail-section">
        <div class="offer-section-head">
          <div>
            <p class="eyebrow">Portfolio barbera</p>
            <h2>Další služby od tohoto barbera</h2>
          </div>
          <p class="muted">Podobné i rozšířené služby od stejného profilu, ať jde snadno porovnat styl, cenu i délku péče.</p>
        </div>
        <div class="offer-related-grid">
          ${cards}
        </div>
      </section>
    `;
  }

  function bindGallery(container) {
    const root = container.querySelector("[data-gallery-root]");
    if (!root) return;
    const featured = root.querySelector("[data-gallery-featured]");
    if (!featured) return;
    const lightbox = container.querySelector("[data-gallery-lightbox]");
    const offer = window.__offerDetailData;
    if (!offer) return;
    const media = Array.isArray(offer.media) ? offer.media : [];
    if (!media.length) return;

    let currentIndex = 0;

    function goTo(index) {
      index = ((index % media.length) + media.length) % media.length;
      const item = media[index];
      if (!item) return;
      currentIndex = index;

      const oldVideo = featured.querySelector("video");
      if (oldVideo) oldVideo.pause();

      const overlay = featured.querySelector(".gallery-overlay");
      const oldMedia = featured.querySelector(".gallery-featured-media");
      const tmp = document.createElement("div");
      tmp.innerHTML = renderFeaturedSlot(item, index);
      const newMedia = tmp.firstElementChild;
      newMedia.classList.add("gallery-media-enter");
      if (oldMedia) oldMedia.remove();
      featured.insertBefore(newMedia, overlay);
      requestAnimationFrame(() => newMedia.classList.remove("gallery-media-enter"));

      const counter = root.querySelector("[data-gallery-counter]");
      if (counter) counter.textContent = `${index + 1} / ${media.length}`;
      const expandButton = root.querySelector("[data-gallery-expand]");
      if (expandButton) {
        expandButton.classList.toggle("hidden", item.media_type === "video");
      }

      root.querySelectorAll(".gallery-strip-thumb").forEach((btn) => {
        const active = Number(btn.dataset.galleryIndex) === index;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", active ? "true" : "false");
      });
      const activeThumb = root.querySelector(`.gallery-strip-thumb[data-gallery-index="${index}"]`);
      if (activeThumb) activeThumb.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
    }

    function openLightbox(index) {
      if (!lightbox) return;
      const item = media[index];
      if (!item || item.media_type === "video") return;
      const content = lightbox.querySelector("[data-gallery-lightbox-content]");
      const counter = lightbox.querySelector("[data-lightbox-counter]");
      if (content) content.innerHTML = `<img class="gallery-lightbox-img" src="${escapeHtml(item.file_url || "")}" alt="Fotka nabídky ${index + 1}" />`;
      if (counter) counter.textContent = `${index + 1} / ${media.length}`;
      lightbox.classList.add("is-open");
      document.body.style.overflow = "hidden";
    }

    function closeLightbox() {
      if (!lightbox) return;
      lightbox.classList.remove("is-open");
      document.body.style.overflow = "";
    }

    root.addEventListener("click", (e) => {
      const navBtn = e.target.closest("[data-gallery-nav]");
      if (navBtn) { e.stopPropagation(); goTo(currentIndex + Number(navBtn.dataset.galleryNav)); return; }
      const thumbBtn = e.target.closest(".gallery-strip-thumb");
      if (thumbBtn) { goTo(Number(thumbBtn.dataset.galleryIndex)); return; }
      const expandBtn = e.target.closest("[data-gallery-expand]");
      if (expandBtn) { e.stopPropagation(); openLightbox(currentIndex); return; }
      const featuredImg = e.target.closest(".gallery-featured-media");
      if (featuredImg && featuredImg.tagName === "IMG") openLightbox(currentIndex);
    });

    if (lightbox) {
      lightbox.addEventListener("click", (e) => {
        if (e.target.closest("[data-gallery-lightbox-close]") || e.target === lightbox) { closeLightbox(); return; }
        const navBtn = e.target.closest("[data-lightbox-nav]");
        if (navBtn) {
          let next = currentIndex + Number(navBtn.dataset.lightboxNav);
          while (next >= 0 && next < media.length && media[next].media_type === "video") next += Number(navBtn.dataset.lightboxNav);
          if (next >= 0 && next < media.length) { goTo(next); openLightbox(next); }
        }
      });
    }

    document.addEventListener("keydown", (e) => {
      if (lightbox && lightbox.classList.contains("is-open")) {
        if (e.key === "Escape") { closeLightbox(); return; }
        if (e.key === "ArrowLeft") { e.preventDefault(); let n = currentIndex - 1; while (n >= 0 && media[n]?.media_type === "video") n--; if (n >= 0) { goTo(n); openLightbox(n); } }
        if (e.key === "ArrowRight") { e.preventDefault(); let n = currentIndex + 1; while (n < media.length && media[n]?.media_type === "video") n++; if (n < media.length) { goTo(n); openLightbox(n); } }
      } else {
        if (e.key === "ArrowLeft") goTo(currentIndex - 1);
        if (e.key === "ArrowRight") goTo(currentIndex + 1);
      }
    });
  }

  async function initOfferDetail() {
    const container = document.getElementById("offer-detail-content");
    const messageBox = document.getElementById("offer-detail-message");
    if (!container) {
      return;
    }

    const offerId = window.location.pathname.split("/").pop();
    let currentUser = null;

    try {
      const me = await requestJson("/api/me");
      currentUser = me.user;
    } catch (error) {
      currentUser = null;
    }

    async function loadOffer() {
      const data = await requestJson(`/api/offers/${offerId}?track=1`);
      const { offer, reviews, providerOffers = [], canReviewProvider, savedByCurrentUser } = data;

      const avatarUrl = offer.profile_photo_url || null;
      const authorName = offer.author_name || "Barber";
      const providerProfileHref = `/providers/${encodeURIComponent(offer.user_id)}`;
      const avatarMarkup = avatarUrl
        ? `<img class="offer-detail-avatar" src="${escapeHtml(avatarUrl)}" alt="${escapeHtml(authorName)}" loading="lazy" />`
        : `<span class="offer-detail-avatar offer-detail-avatar--placeholder">${escapeHtml(authorName.charAt(0).toUpperCase())}</span>`;
      const heroImageUrl = avatarUrl || offer.image_url || "";

      const price = offer.price ? `${Number(offer.price).toLocaleString("cs-CZ")} Kč` : null;
      const location = [offer.provider_city || offer.city, offer.region].filter(Boolean).join(", ");
      const travelKm = offer.travel_km ? `Dojezd ${Number(offer.travel_km).toLocaleString("cs-CZ")} km` : "";
      const serviceArea = offer.service_area ? `Oblast: ${offer.service_area}` : "";
      const availableAt = offer.available_at ? `Termín od ${formatDateTime(offer.available_at)}` : "";
      const cancellationPolicy = offer.cancellation_policy || "";
      const cuts = Number(offer.total_cuts || 0);
      const views = Number(offer.total_views || 0);
      const ratingHtml = offer.average_rating
        ? renderRating(offer.average_rating, offer.review_count)
        : `<span class="muted">Zatím bez hodnocení</span>`;

      const clientTypeLabels = { male: "Pro muže", female: "Pro ženy", both: "Pro oba" };
      const clientTypeLabel = offer.client_type ? clientTypeLabels[offer.client_type] || offer.client_type : null;
      const categoryLabels = {
        haircut: "Střih",
        beard: "Vousy",
        combo: "Kombo",
        kids: "Dětský střih",
        styling: "Styling / event",
        travel: "Výjezd"
      };
      const categoryLabel = offer.service_category ? categoryLabels[offer.service_category] || offer.service_category : null;
      const durationLabel = offer.duration_minutes ? `${offer.duration_minutes} min` : null;

      const pills = [
        clientTypeLabel ? `<span class="meta-pill">${escapeHtml(clientTypeLabel)}</span>` : "",
        categoryLabel ? `<span class="meta-pill">${escapeHtml(categoryLabel)}</span>` : "",
        durationLabel ? `<span class="meta-pill">${escapeHtml(durationLabel)}</span>` : "",
        location ? `<span class="meta-pill">📍 ${escapeHtml(location)}</span>` : "",
        travelKm ? `<span class="meta-pill">${escapeHtml(travelKm)}</span>` : "",
        serviceArea ? `<span class="meta-pill">${escapeHtml(serviceArea)}</span>` : "",
        availableAt ? `<span class="meta-pill">${escapeHtml(availableAt)}</span>` : "",
      ].filter(Boolean).join("");

      const bookingHref = `/bookings/new?offerId=${encodeURIComponent(offer.id)}&providerUserId=${encodeURIComponent(offer.user_id)}`;
      let bookingAction = "";
      if (currentUser?.emailVerified && currentUser?.role === "poptavajici") {
        bookingAction = `<a href="${bookingHref}" class="button offer-detail-book-btn">Rezervovat</a>`;
      } else if (currentUser && !currentUser.emailVerified) {
        bookingAction = `<a href="/verify-email" class="button">Ověřit e-mail</a>`;
      } else if (currentUser) {
        bookingAction = `<p class="muted">Rezervaci může vytvořit jen Klient.</p>`;
      } else {
        bookingAction = `<a href="/login?next=${encodeURIComponent(bookingHref)}" class="button">Přihlásit a rezervovat</a>`;
      }

      const saveAction = currentUser?.role === "poptavajici"
        ? `
            <button
              type="button"
              class="button ghost offer-detail-save-btn"
              data-save-offer-button
              data-saved="${savedByCurrentUser ? "true" : "false"}"
            >
              ${savedByCurrentUser ? "Odebrat z uložených" : "Uložit nabídku"}
            </button>
          `
        : "";

      const description = String(offer.description || "").trim();

      container.innerHTML = `
        <a href="${providerProfileHref}" class="offer-detail-hero offer-detail-hero-link" aria-label="Otevřít profil ${escapeHtml(authorName)}">
          <div class="offer-detail-hero-body">
            <p class="eyebrow">Detail barber služby</p>
            <h1 class="offer-detail-hero-title">${escapeHtml(offer.title)}</h1>
            <div class="offer-detail-author">
              ${avatarMarkup}
              <div>
                <p class="offer-detail-author-name">${escapeHtml(authorName)}</p>
                <div class="rating-line">${ratingHtml}</div>
                <p class="offer-detail-author-link">Zobrazit profil barbera</p>
              </div>
            </div>
            <div class="card-meta-row">${pills}</div>
          </div>
          ${heroImageUrl ? `<img class="offer-detail-hero-img" src="${escapeHtml(heroImageUrl)}" alt="${escapeHtml(authorName)}" loading="lazy" />` : ""}
        </a>

        ${renderOfferMediaGallery(offer)}

        <div class="detail-layout">
          <div class="detail-main">
            ${description ? `
              <section class="offer-detail-section">
                <h2>O nabídce</h2>
                <p class="offer-detail-description">${escapeHtml(description)}</p>
              </section>
            ` : ""}

            ${offer.price_details ? `
              <section class="offer-detail-section">
                <h2>Ceník a detail služby</h2>
                <p class="offer-detail-description">${escapeHtml(offer.price_details)}</p>
              </section>
            ` : ""}

            ${renderPortfolioHighlights(offer)}

            ${renderProviderOtherOffers(providerOffers)}

            <section class="offer-detail-section">
              <h2>Recenze <span class="offer-detail-review-count">(${reviews.length})</span></h2>
              <div class="stack-list">${renderReviews(reviews)}</div>
            </section>
          </div>

          <aside class="detail-aside">
            <article class="offer-detail-sidebar-card">
              ${price ? `<p class="offer-detail-price">${escapeHtml(price)}</p>` : ""}
              ${bookingAction}
              ${saveAction}
              <div class="card-meta-row">
                ${offer.email_verified ? `<span class="meta-pill is-success">Ověřený e-mail</span>` : ""}
                ${offer.phone_verified_at ? `<span class="meta-pill is-success">Ověřený telefon</span>` : ""}
                ${offer.verification_status === "approved" ? `<span class="meta-pill is-success">Schválený barber</span>` : ""}
                ${offer.accepts_phone_contact ? `<span class="meta-pill">Telefon po rezervaci</span>` : ""}
                ${offer.accepts_email_contact ? `<span class="meta-pill">E-mail po rezervaci</span>` : ""}
              </div>
              ${cancellationPolicy ? `<p class="card-meta"><strong>Storno:</strong> ${escapeHtml(cancellationPolicy)}</p>` : ""}
              <div class="offer-detail-stats">
                <div class="offer-detail-stat">
                  <span class="offer-detail-stat-value">${escapeHtml(String(cuts))}</span>
                  <span class="offer-detail-stat-label">střihů</span>
                </div>
                <div class="offer-detail-stat">
                  <span class="offer-detail-stat-value">${escapeHtml(String(views))}</span>
                  <span class="offer-detail-stat-label">zobrazení</span>
                </div>
                <div class="offer-detail-stat">
                  <span class="offer-detail-stat-value">${escapeHtml(String(reviews.length))}</span>
                  <span class="offer-detail-stat-label">recenzí</span>
                </div>
              </div>
            </article>

            ${renderReviewForm(offer, currentUser, canReviewProvider)}
          </aside>
        </div>
      `;

      window.__offerDetailData = offer;
      bindGallery(container);

      const saveButton = container.querySelector("[data-save-offer-button]");
      if (saveButton) {
        saveButton.addEventListener("click", async () => {
          clearBoxMessage(messageBox);
          const isSaved = saveButton.dataset.saved === "true";
          saveButton.disabled = true;

          try {
            await requestJson(`/api/offers/${offer.id}/save`, {
              method: isSaved ? "DELETE" : "POST"
            });
            setBoxMessage(messageBox, isSaved ? "Nabídka byla odebrána z uložených." : "Nabídka byla uložená.");
            await loadOffer();
          } catch (error) {
            setBoxMessage(messageBox, error.message, true);
            saveButton.disabled = false;
          }
        });
      }
    }

    try {
      await loadOffer();
    } catch (error) {
      container.innerHTML = createEmptyState(error.message);
    }
  }

  async function init() {
    await syncNavigation();
    await initOfferDetail();
  }

  init();
})();
