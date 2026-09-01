(function () {
  const { clearBoxMessage, createEmptyState, escapeHtml, renderMarketCard, renderRating, requestJson, setBoxMessage, syncNavigation } =
    window.appShared;

  async function initProviderDetail() {
    const container = document.getElementById("provider-detail-content");
    const messageBox = document.getElementById("provider-detail-message");

    if (!container) {
      return;
    }

    const providerUserId = window.location.pathname.split("/").pop();
    let currentUser = null;

    try {
      const me = await requestJson("/api/me");
      currentUser = me.user;
    } catch (error) {
      currentUser = null;
    }

    try {
      const data = await requestJson(`/api/provider-details/${providerUserId}`);
      const provider = data.provider;
      const favoritedByCurrentUser = Boolean(data.favoritedByCurrentUser);
      const avatar = provider.profile_photo_url
        ? `<img class="provider-avatar provider-avatar-large" src="${escapeHtml(provider.profile_photo_url)}" alt="Profilová fotka" />`
        : `<div class="provider-avatar provider-avatar-large placeholder-avatar">${escapeHtml(provider.name.charAt(0).toUpperCase())}</div>`;
      const bookingState = !currentUser || !currentUser.emailVerified
        ? "guest"
        : currentUser.role === "poptavajici"
          ? "active"
          : "provider";
      const favoriteAction = currentUser?.role === "poptavajici" && !provider.is_demo
        ? `
            <button
              type="button"
              class="button ghost"
              data-favorite-provider-button
              data-favorited="${favoritedByCurrentUser ? "true" : "false"}"
            >
              ${favoritedByCurrentUser ? "Odebrat z oblíbených" : "Přidat do oblíbených"}
            </button>
          `
        : "";

      container.innerHTML = `
        <div class="detail-layout">
          <div class="detail-main">
            <div class="provider-head provider-head-large">
              ${avatar}
              <div>
                <p class="eyebrow">Barber</p>
                <h1 class="detail-title">${escapeHtml(provider.name)}</h1>
                <p class="lead">${escapeHtml(provider.bio || "Barber zatím nemá vyplněné bio.")}</p>
                ${renderRating(provider.average_rating || 0, provider.review_count || 0)}
              </div>
            </div>

            <section class="detail-section">
              <h2>Nabídky služeb a portfolio</h2>
              <div class="stack-list">
                ${
                  provider.offers.length
                    ? provider.offers
                        .map((offer) =>
                          renderMarketCard(
                            { ...offer, author_name: provider.name, profile_photo_url: provider.profile_photo_url },
                            "offer",
                            {
                              showBookingForm: true,
                              bookingState
                            }
                          )
                        )
                        .join("")
                    : createEmptyState("Barber zatím nemá žádné nabídky.")
                }
              </div>
            </section>
          </div>

          <aside class="detail-aside">
            <article class="info-card">
              <h2>Kontakt a lokalita</h2>
              ${favoriteAction}
              <div class="card-meta-row">
                <span class="meta-pill">Město: ${escapeHtml(provider.city || "-")}</span>
                <span class="meta-pill">Dojezd: ${escapeHtml(provider.travel_km || "-")} km</span>
                <span class="meta-pill">Oblast: ${escapeHtml(provider.service_area || "-")}</span>
                ${provider.email_verified ? `<span class="meta-pill is-success">Ověřený e-mail</span>` : ""}
                ${provider.phone_verified_at ? `<span class="meta-pill is-success">Ověřený telefon</span>` : ""}
                ${provider.verification_status === "approved" ? `<span class="meta-pill is-success">Schválený barber</span>` : ""}
                ${provider.accepts_phone_contact ? `<span class="meta-pill">Telefon po rezervaci</span>` : ""}
                ${provider.accepts_email_contact ? `<span class="meta-pill">E-mail po rezervaci</span>` : ""}
              </div>
              ${provider.cancellation_policy ? `<p class="card-meta"><strong>Storno:</strong> ${escapeHtml(provider.cancellation_policy)}</p>` : ""}
              <p class="card-meta">Kontakt řeš přes rezervaci nebo detail konkrétní barber služby.</p>
            </article>

            <section class="detail-section">
              <h2>Recenze</h2>
              <div class="stack-list">
                ${
                  provider.reviews.length
                    ? provider.reviews
                        .map(
                          (review) => `
                            <article class="review-item">
                              <h3>${renderRating(review.rating, 0)}</h3>
                              <p>${escapeHtml(review.comment)}</p>
                              <p class="card-meta">Autor: ${escapeHtml(review.author_name)}</p>
                            </article>
                          `
                        )
                        .join("")
                    : createEmptyState("Zatím nejsou žádné recenze.")
                }
              </div>
            </section>
          </aside>
        </div>
      `;

      const favoriteButton = container.querySelector("[data-favorite-provider-button]");
      if (favoriteButton) {
        favoriteButton.addEventListener("click", async () => {
          clearBoxMessage(messageBox);
          const isFavorited = favoriteButton.dataset.favorited === "true";
          favoriteButton.disabled = true;

          try {
            await requestJson(`/api/providers/${provider.user_id}/favorite`, {
              method: isFavorited ? "DELETE" : "POST"
            });
            setBoxMessage(messageBox, isFavorited ? "Barber byl odebraný z oblíbených." : "Barber byl přidaný do oblíbených.");
            await initProviderDetail();
          } catch (error) {
            setBoxMessage(messageBox, error.message, true);
            favoriteButton.disabled = false;
          }
        });
      }
    } catch (error) {
      container.innerHTML = createEmptyState(error.message);
    }
  }

  async function init() {
    await syncNavigation();
    await initProviderDetail();
  }

  init();
})();
