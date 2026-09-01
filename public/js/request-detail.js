(function () {
  const {
    clearBoxMessage,
    createEmptyState,
    escapeHtml,
    formatDateTime,
    renderMarketCard,
    renderRating,
    requestJson,
    setBoxMessage,
    syncNavigation
  } = window.appShared;

  function renderResponses(responses, isOwner) {
    if (!responses.length) {
      return createEmptyState(
        isOwner ? "Zatím jsi na tuto poptávku nedostal žádnou nabídku." : "Na tuto poptávku jsi zatím nic neposlal."
      );
    }

    return responses
      .map(
        (response) => `
          <article class="card">
            <div class="card-body">
              <div class="provider-head-main">
                ${
                  response.profile_photo_url
                    ? `<img class="provider-avatar" src="${escapeHtml(response.profile_photo_url)}" alt="${escapeHtml(response.provider_name)}" />`
                    : `<span class="provider-avatar placeholder-avatar" aria-hidden="true">${escapeHtml(String(response.provider_name || "?").charAt(0).toUpperCase())}</span>`
                }
                <div class="market-card-copy">
                  <p class="provider-name">${escapeHtml(response.provider_name || "Barber")}</p>
                  <p class="card-meta compact-text">${escapeHtml(response.provider_city || "")}</p>
                </div>
              </div>
              <h3 class="card-title"><a href="/offers/${response.offer_id}">${escapeHtml(response.offer_title || "Nabídka")}</a></h3>
              ${response.message ? `<p class="market-description">${escapeHtml(response.message)}</p>` : ""}
              <div class="card-meta-row">
                ${response.offer_price ? `<span class="meta-pill">Cena: ${escapeHtml(response.offer_price)}</span>` : ""}
                ${response.available_at ? `<span class="meta-pill">Termín od ${escapeHtml(formatDateTime(response.available_at))}</span>` : ""}
                <span class="meta-pill">Posláno ${escapeHtml(formatDateTime(response.created_at))}</span>
              </div>
              ${response.average_rating ? `<p class="rating-line">${renderRating(response.average_rating, response.review_count || 0)}</p>` : ""}
              <div class="card-actions">
                <button type="button" class="button ghost" data-response-chat="${escapeHtml(response.id)}">
                  Napsat zprávu
                </button>
              </div>
            </div>
          </article>
        `
      )
      .join("");
  }

  function renderResponseForm(requestItem, offers) {
    return `
      <article class="info-card">
        <h2>Poslat nabídku</h2>
        <p class="muted">Vyber jednu ze svých nabídek a pošli krátkou zprávu k této poptávce.</p>
        ${
          offers.length
            ? `
              <form id="request-response-form" class="auth-form">
                <label for="response-offer-id">Moje nabídka</label>
                <select id="response-offer-id" name="offerId" required>
                  <option value="">Vyber nabídku</option>
                  ${offers
                    .map(
                      (offer) =>
                        `<option value="${escapeHtml(offer.id)}">${escapeHtml(offer.title)}${offer.price ? ` (${escapeHtml(offer.price)})` : ""}</option>`
                    )
                    .join("")}
                </select>

                <label for="response-message">Zpráva pro Klienta</label>
                <textarea
                  id="response-message"
                  name="message"
                  rows="4"
                  placeholder="Např. mám volný termín ve středu odpoledne a tahle služba sedí přesně na tvoji poptávku."
                ></textarea>

                <button type="submit" class="button">Poslat nabídku</button>
              </form>
            `
            : `
              <p class="muted">Nejdřív si vytvoř vlastní nabídku v profilu a potom ji odsud můžeš poslat na tuto poptávku.</p>
              <a href="/dashboard" class="button ghost">Přejít do profilu</a>
            `
        }
      </article>
    `;
  }

  async function initRequestDetail() {
    const container = document.getElementById("request-detail-content");
    const messageBox = document.getElementById("request-detail-message");

    if (!container) {
      return;
    }

    const requestId = window.location.pathname.split("/").pop();
    let currentUser = null;

    try {
      const me = await requestJson("/api/me");
      currentUser = me.user;
    } catch (_) {
      currentUser = null;
    }

    async function loadRequestDetail() {
      const data = await requestJson(`/api/requests/${requestId}?track=1`);
      const requestItem = data.request;
      const responses = data.responses || [];
      const isOwner = currentUser?.id === requestItem.user_id;
      const isProvider = currentUser?.emailVerified && currentUser?.role === "nabizejici";
      let providerOffers = [];

      if (isProvider) {
        try {
          const marketData = await requestJson("/api/market");
          providerOffers = marketData.myOffers || [];
        } catch (_) {
          providerOffers = [];
        }
      }

      container.innerHTML = `
        <div class="detail-layout">
          <div class="detail-main">
            <p class="eyebrow">Detail poptávky</p>
            <h1 class="detail-title">${escapeHtml(requestItem.title)}</h1>
            ${renderMarketCard(requestItem, "request")}
            ${
              isOwner || (isProvider && responses.length)
                ? `
                  <section class="detail-section">
                    <h2>${isOwner ? "Došlé nabídky" : "Moje odpovědi"}</h2>
                    <div class="stack-list">${renderResponses(responses, isOwner)}</div>
                  </section>
                `
                : ""
            }
          </div>

          <aside class="detail-aside">
            <article class="info-card">
              <h2>Aktivita</h2>
              <div class="card-meta-row">
                <span class="meta-pill">👁 ${escapeHtml(Number(requestItem.total_views || 0).toLocaleString("cs-CZ"))}</span>
                <span class="meta-pill">${escapeHtml(requestItem.created_at ? `Vloženo ${new Date(requestItem.created_at).toLocaleDateString("cs-CZ")}` : "")}</span>
              </div>
            </article>
            ${
              isProvider
                ? renderResponseForm(requestItem, providerOffers)
                : currentUser && !currentUser.emailVerified
                  ? `
                    <article class="info-card">
                      <h2>Poslat nabídku</h2>
                      <p class="muted">Nejdřív ověř svůj e-mail kódem z registrace.</p>
                      <a href="/verify-email" class="button">Ověřit e-mail</a>
                    </article>
                  `
                : !currentUser
                  ? `
                    <article class="info-card">
                      <h2>Poslat nabídku</h2>
                      <p class="muted">Pro odpověď na poptávku se přihlas jako Barber.</p>
                      <a href="/login?next=${encodeURIComponent(window.location.pathname)}" class="button">Přihlásit se</a>
                    </article>
                  `
                  : ""
            }
          </aside>
        </div>
      `;

      // Chat k odpovědi drží komunikaci uvnitř aplikace, bez zveřejňování kontaktů.
      document.querySelectorAll("[data-response-chat]").forEach((button) => {
        button.addEventListener("click", async () => {
          button.disabled = true;

          try {
            const { conversation } = await requestJson("/api/conversations", {
              method: "POST",
              body: JSON.stringify({ responseId: Number(button.dataset.responseChat) })
            });

            window.location.href = `/profil?tab=zpravy&conversation=${conversation.id}`;
          } catch (error) {
            setBoxMessage(messageBox, error.message, true);
            button.disabled = false;
          }
        });
      });

      const responseForm = document.getElementById("request-response-form");
      if (responseForm) {
        responseForm.addEventListener("submit", async (event) => {
          event.preventDefault();
          clearBoxMessage(messageBox);

          const submitButton = responseForm.querySelector("button[type='submit']");
          const previousText = submitButton?.textContent || "";

          if (submitButton) {
            submitButton.disabled = true;
            submitButton.textContent = "Odesílám...";
          }

          const formData = new FormData(responseForm);

          try {
            const selectedOffer = providerOffers.find(
              (offer) => Number(offer.id) === Number(formData.get("offerId"))
            );
            const confirmed = window.confirm(
              `Opravdu chceš poslat nabídku${selectedOffer?.title ? ` "${selectedOffer.title}"` : ""} na tuto poptávku?`
            );

            if (!confirmed) {
              return;
            }

            await requestJson(`/api/requests/${requestId}/respond`, {
              method: "POST",
              body: JSON.stringify({
                offerId: Number(formData.get("offerId")),
                message: formData.get("message")
              })
            });

            setBoxMessage(messageBox, "Nabídka byla odeslána na tuto poptávku.");
            await loadRequestDetail();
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
    }

    try {
      await loadRequestDetail();
    } catch (error) {
      container.innerHTML = createEmptyState(error.message);
    }
  }

  async function init() {
    await syncNavigation();
    await initRequestDetail();
  }

  init();
})();
