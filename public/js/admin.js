(function () {
  const { clearBoxMessage, createEmptyState, escapeHtml, formatDateTime, requestJson, setBoxMessage, syncNavigation } =
    window.appShared;

  function getStatusLabel(status) {
    if (status === "approved") return "Schváleno";
    if (status === "rejected") return "Zamítnuto";
    if (status === "pending_review") return "Čeká na schválení";
    return "Neznámý stav";
  }

  function renderRequestCard(item) {
    const documentLink = item.verification_document_url
      ? `<a href="${escapeHtml(item.verification_document_url)}" class="button small ghost" target="_blank" rel="noopener noreferrer">Otevřít doklad</a>`
      : "";
    const introVideo = item.verification_intro_video_url
      ? `
        <div class="verification-admin-media">
          <p class="card-meta"><strong>Představovací video</strong></p>
          <video
            class="verification-admin-video"
            src="${escapeHtml(item.verification_intro_video_url)}"
            controls
            preload="metadata"
            playsinline
          ></video>
        </div>
      `
      : '<p class="card-meta"><strong>Představovací video:</strong> Barber video zatím nenahrál.</p>';

    return `
      <article class="market-item admin-review-card">
        <div class="market-card-header">
          <div class="provider-head-main">
            ${
              item.profile_photo_url
                ? `<img class="provider-avatar" src="${escapeHtml(item.profile_photo_url)}" alt="${escapeHtml(item.name)}" loading="lazy" />`
                : `<span class="provider-avatar placeholder-avatar" aria-hidden="true">${escapeHtml(item.name.charAt(0).toUpperCase())}</span>`
            }
            <div class="market-card-copy">
              <p class="provider-name">${escapeHtml(item.name)}</p>
              <p class="card-meta compact-text">${escapeHtml(item.email)}</p>
            </div>
          </div>
          <span class="meta-pill">${escapeHtml(getStatusLabel(item.verification_status))}</span>
        </div>
        <div class="card-body">
          <div class="card-meta-row">
            ${item.city ? `<span class="meta-pill">${escapeHtml(item.city)}</span>` : ""}
            ${item.phone ? `<span class="meta-pill">${escapeHtml(item.phone)}</span>` : ""}
            ${item.company_id_number ? `<span class="meta-pill">IČO ${escapeHtml(item.company_id_number)}</span>` : ""}
            <span class="meta-pill">Metoda: ${escapeHtml(item.verification_method || "-")}</span>
          </div>
          ${item.bio ? `<p class="market-description">${escapeHtml(item.bio)}</p>` : ""}
          ${introVideo}
          ${item.verification_note ? `<p class="card-meta"><strong>Poznámka:</strong> ${escapeHtml(item.verification_note)}</p>` : ""}
          ${item.verification_rejection_reason ? `<p class="card-meta"><strong>Důvod zamítnutí:</strong> ${escapeHtml(item.verification_rejection_reason)}</p>` : ""}
          <p class="card-meta">Odesláno: ${escapeHtml(item.verification_requested_at ? formatDateTime(item.verification_requested_at) : "-")}</p>
          ${item.verification_reviewed_at ? `<p class="card-meta">Vyřízeno: ${escapeHtml(formatDateTime(item.verification_reviewed_at))}</p>` : ""}
          <div class="card-meta-row">
            <a href="/providers/${encodeURIComponent(item.user_id)}" class="button small ghost" target="_blank" rel="noopener noreferrer">Veřejný profil</a>
            ${documentLink}
            ${
              item.verification_intro_video_url
                ? `<a href="${escapeHtml(item.verification_intro_video_url)}" class="button small ghost" target="_blank" rel="noopener noreferrer">Otevřít video</a>`
                : ""
            }
          </div>
          <div class="admin-review-actions">
            <textarea
              rows="3"
              class="admin-rejection-input"
              data-rejection-reason
              data-user-id="${escapeHtml(item.user_id)}"
              placeholder="Důvod zamítnutí nebo interní poznámka"
            >${escapeHtml(item.verification_rejection_reason || "")}</textarea>
            <div class="card-meta-row">
              <button type="button" class="button small" data-admin-action="approve" data-user-id="${escapeHtml(item.user_id)}">Schválit</button>
              <button type="button" class="button small ghost" data-admin-action="reject" data-user-id="${escapeHtml(item.user_id)}">Zamítnout</button>
            </div>
          </div>
        </div>
      </article>
    `;
  }

  function getPaymentStatusLabel(status) {
    if (status === "paid") return "Zaplaceno";
    if (status === "requires_payment") return "Čeká na platbu";
    if (status === "refunded") return "Refundováno";
    if (status === "failed") return "Platba selhala / vypršela";
    return status || "Bez platby";
  }

  function formatCzkFromCents(amountCents) {
    return `${(Number(amountCents || 0) / 100).toLocaleString("cs-CZ")} Kč`;
  }

  function getTimelineItemLabel(type) {
    const labels = {
      booking_created: "Rezervace vytvořena",
      payment_requested: "Vyžádána platba",
      wallet_debit: "Použit wallet",
      wallet_credit: "Vráceno do walletu",
      booking_paid: "Platba přijata",
      payment_failed: "Platba vypršela",
      booking_refunded: "Refund zpracován"
    };

    return labels[type] || "Událost";
  }

  function renderPaymentTimeline(timeline = []) {
    if (!timeline.length) {
      return `<p class="muted">Timeline zatím nemá žádné události.</p>`;
    }

    return `
      <div class="admin-payment-timeline">
        ${timeline.map((item) => `
          <article class="admin-timeline-item">
            <div class="card-meta-row">
              <span class="meta-pill">${escapeHtml(getTimelineItemLabel(item.type))}</span>
              <span class="meta-pill">${escapeHtml(formatDateTime(item.occurredAt))}</span>
              ${Number(item.amountCents || 0) > 0 ? `<span class="meta-pill">${escapeHtml(formatCzkFromCents(item.amountCents))}</span>` : ""}
            </div>
            ${item.description ? `<p class="card-meta compact-text">${escapeHtml(item.description)}</p>` : ""}
          </article>
        `).join("")}
      </div>
    `;
  }

  function renderPaymentDetail(item) {
    const detailRows = [
      ["Booking ID", item.id],
      ["Offer ID", item.offer_id],
      ["Provider ID", item.provider_user_id],
      ["Client ID", item.client_user_id],
      ["Klient e-mail", item.client_email || "-"],
      ["Barber e-mail", item.provider_email || "-"],
      ["Termín", item.requested_at ? formatDateTime(item.requested_at) : "-"],
      ["Vytvořeno", item.created_at ? formatDateTime(item.created_at) : "-"],
      ["Status rezervace", item.status || "-"],
      ["Payment status", getPaymentStatusLabel(item.payment_status)],
      ["Stripe session", item.stripe_checkout_session_id || "-"],
      ["Payment intent", item.stripe_payment_intent_id || "-"],
      ["Platba vyžádána", item.payment_required_at ? formatDateTime(item.payment_required_at) : "-"],
      ["Platba expiruje", item.payment_expires_at ? formatDateTime(item.payment_expires_at) : "-"],
      ["Paid at", item.paid_at ? formatDateTime(item.paid_at) : "-"],
      ["Refunded at", item.refunded_at ? formatDateTime(item.refunded_at) : "-"],
      ["Refund mode", item.refund_mode || "-"],
      ["Refund reason", item.refund_reason || "-"]
    ];

    return `
      <div class="admin-payment-detail-grid">
        ${detailRows.map(([label, value]) => `
          <div class="admin-payment-detail-item">
            <strong>${escapeHtml(String(label))}</strong>
            <span>${escapeHtml(String(value ?? "-"))}</span>
          </div>
        `).join("")}
      </div>
      ${item.note ? `<p class="card-meta compact-text"><strong>Poznámka rezervace:</strong> ${escapeHtml(item.note)}</p>` : ""}
    `;
  }

  function matchesPaymentFilter(item, filterKey) {
    if (!filterKey || filterKey === "all") {
      return true;
    }

    return String(item.payment_status || "") === filterKey;
  }

  function matchesPaymentSearch(item, query) {
    const normalizedQuery = String(query || "").trim().toLowerCase();

    if (!normalizedQuery) {
      return true;
    }

    const haystack = [
      item.offer_title,
      item.client_name,
      item.provider_name,
      item.client_email,
      item.provider_email,
      item.id,
      item.offer_id,
      item.stripe_payment_intent_id
    ]
      .map((value) => String(value || "").toLowerCase())
      .join(" ");

    return haystack.includes(normalizedQuery);
  }

  function renderPaymentCard(item) {
    const amount = Number(item.deposit_amount_cents || 0) / 100;
    const refundAmount = Number(item.refund_amount_cents || 0) / 100;
    const walletAppliedCents = Number(item.wallet_applied_cents || 0);
    const stripeRemainderCents = Math.max(0, Number(item.deposit_amount_cents || 0) - walletAppliedCents);

    return `
      <article class="market-item admin-review-card">
        <div class="market-card-header">
          <div class="market-card-copy">
            <p class="provider-name">${escapeHtml(item.offer_title || "Rezervace")}</p>
            <p class="card-meta compact-text">${escapeHtml(item.client_name || "-")} -> ${escapeHtml(item.provider_name || "-")}</p>
          </div>
          <span class="meta-pill">${escapeHtml(getPaymentStatusLabel(item.payment_status))}</span>
        </div>
        <div class="card-body">
          <div class="card-meta-row">
            <span class="meta-pill">Částka ${escapeHtml(amount.toLocaleString("cs-CZ"))} Kč</span>
            ${walletAppliedCents > 0 ? `<span class="meta-pill">Wallet ${escapeHtml(formatCzkFromCents(walletAppliedCents))}</span>` : ""}
            ${stripeRemainderCents > 0 && item.payment_status !== "failed" ? `<span class="meta-pill">Stripe ${escapeHtml(formatCzkFromCents(stripeRemainderCents))}</span>` : ""}
            ${item.payment_expires_at ? `<span class="meta-pill">Deadline ${escapeHtml(formatDateTime(item.payment_expires_at))}</span>` : ""}
            ${item.paid_at ? `<span class="meta-pill">Zaplaceno ${escapeHtml(formatDateTime(item.paid_at))}</span>` : ""}
            ${item.refunded_at ? `<span class="meta-pill">Refund ${escapeHtml(formatDateTime(item.refunded_at))}</span>` : ""}
            ${refundAmount > 0 ? `<span class="meta-pill">Vráceno ${escapeHtml(refundAmount.toLocaleString("cs-CZ"))} Kč</span>` : ""}
          </div>
          <div class="card-meta-row">
            <a href="/offers/${encodeURIComponent(item.offer_id)}" class="button small ghost" target="_blank" rel="noopener noreferrer">Detail nabídky</a>
            <button type="button" class="button small ghost" data-admin-payment-detail="${escapeHtml(item.id)}">Detail platby</button>
            <button type="button" class="button small ghost" data-admin-payment-timeline="${escapeHtml(item.id)}">Zobrazit timeline</button>
            ${
              item.payment_status === "paid"
                ? `
                  <button type="button" class="button small ghost" data-admin-refund-booking="${escapeHtml(item.id)}" data-admin-refund-mode="card">Refund na kartu</button>
                  <button type="button" class="button small ghost" data-admin-refund-booking="${escapeHtml(item.id)}" data-admin-refund-mode="wallet">Do walletu</button>
                `
                : ""
            }
          </div>
          <div class="admin-payment-detail-wrap hidden" data-admin-payment-detail-wrap="${escapeHtml(item.id)}">
            ${renderPaymentDetail(item)}
          </div>
          <div class="admin-payment-timeline-wrap hidden" data-admin-payment-timeline-wrap="${escapeHtml(item.id)}"></div>
        </div>
      </article>
    `;
  }

  async function initAdmin() {
    const list = document.getElementById("admin-verification-list");
    const summary = document.getElementById("admin-summary");
    const messageBox = document.getElementById("admin-message");
    const metricsGrid = document.getElementById("admin-metrics-grid");
    const paymentsList = document.getElementById("admin-payments-list");
    const paymentsSummary = document.getElementById("admin-payments-summary");
    const paymentsFilters = document.getElementById("admin-payments-filters");
    const paymentsSearch = document.getElementById("admin-payments-search");

    if (!list || !summary || !messageBox || !metricsGrid || !paymentsList || !paymentsSummary || !paymentsFilters || !paymentsSearch) {
      return;
    }

    let currentPayments = [];
    let paymentFilter = "all";
    let paymentSearch = "";

    async function loadMetrics() {
      const data = await requestJson("/api/admin/metrics");
      const metrics = data.metrics || {};
      const cards = [
        ["Uživatelé", metrics.total_users],
        ["Barbeři", metrics.total_providers],
        ["Schválení barbeři", metrics.approved_providers],
        ["Nabídky", metrics.total_offers],
        ["Rezervace", metrics.total_bookings],
        ["Dokončené rezervace", metrics.completed_bookings],
        ["Čeká na platbu", metrics.pending_payment_bookings],
        ["Zaplacené rezervace", metrics.paid_bookings],
        ["Refundy", metrics.refunded_bookings],
        ["Konverzace", metrics.total_conversations],
        ["Vyhledávání", metrics.total_searches],
        ["Objem plateb", `${Number(metrics.paid_volume_cents || 0) / 100} Kč`],
        ["Approval rate", `${metrics.provider_approval_pct || 0} %`],
        ["Booking / offer", `${metrics.booking_per_offer_pct || 0} %`],
        ["Completion rate", `${metrics.booking_completion_pct || 0} %`],
        ["Čekající schválení", metrics.pending_provider_reviews]
      ];

      metricsGrid.innerHTML = cards.map(([label, value]) => `
        <div class="kpi-item">
          <div class="kpi-value">${escapeHtml(String(value ?? 0))}</div>
          <div class="kpi-label">${escapeHtml(label)}</div>
        </div>
      `).join("");
    }

    async function loadRequests() {
      const data = await requestJson("/api/admin/provider-verifications");
      const requests = data.requests || [];
      const pendingCount = requests.filter((item) => item.verification_status === "pending_review").length;

      summary.textContent = pendingCount
        ? `Na schválení čeká ${pendingCount} barberů.`
        : "Momentálně nejsou žádné čekající žádosti.";

      list.innerHTML = requests.length
        ? requests.map(renderRequestCard).join("")
        : createEmptyState("Zatím tu nejsou žádné žádosti o ověření.");
    }

    function renderPayments() {
      const filteredPayments = currentPayments.filter((item) => (
        matchesPaymentFilter(item, paymentFilter) && matchesPaymentSearch(item, paymentSearch)
      ));
      const paidCount = currentPayments.filter((item) => item.payment_status === "paid").length;

      paymentsSummary.textContent = currentPayments.length
        ? `Celkem ${currentPayments.length} platebních záznamů, z toho ${paidCount} zaplacených. Ve filtru vidíš ${filteredPayments.length}.`
        : "Zatím tu nejsou žádné platební záznamy.";

      paymentsList.innerHTML = filteredPayments.length
        ? filteredPayments.map(renderPaymentCard).join("")
        : createEmptyState("V tomhle filtru teď nejsou žádné platby.");
    }

    async function loadPayments() {
      const data = await requestJson("/api/admin/payments");
      currentPayments = data.payments || [];
      renderPayments();
    }

    try {
      const me = await requestJson("/api/me");

      if (!me.user?.isAdmin) {
        window.location.href = "/dashboard";
        return;
      }

      await Promise.all([loadMetrics(), loadRequests(), loadPayments()]);
    } catch (error) {
      window.location.href = "/login?next=/admin";
      return;
    }

    list.addEventListener("click", async (event) => {
      const button = event.target.closest("[data-admin-action]");

      if (!button) {
        return;
      }

      const userId = button.dataset.userId;
      const action = button.dataset.adminAction;
      const rejectionInput = list.querySelector(`[data-rejection-reason][data-user-id="${userId}"]`);
      const rejectionReason = rejectionInput ? rejectionInput.value.trim() : "";

      clearBoxMessage(messageBox);
      button.disabled = true;

      try {
        await requestJson(`/api/admin/provider-verifications/${userId}`, {
          method: "PATCH",
          body: JSON.stringify({
            status: action === "approve" ? "approved" : "rejected",
            rejectionReason
          })
        });

        setBoxMessage(messageBox, action === "approve" ? "Barber byl schválen." : "Žádost byla zamítnuta.");
        await loadRequests();
      } catch (error) {
        setBoxMessage(messageBox, error.message, true);
      } finally {
        button.disabled = false;
      }
    });

    paymentsList.addEventListener("click", async (event) => {
      const detailButton = event.target.closest("[data-admin-payment-detail]");

      if (detailButton) {
        const bookingId = detailButton.dataset.adminPaymentDetail;
        const target = paymentsList.querySelector(`[data-admin-payment-detail-wrap="${bookingId}"]`);

        if (!target) {
          return;
        }

        const isHidden = target.classList.contains("hidden");
        target.classList.toggle("hidden", !isHidden);
        detailButton.textContent = isHidden ? "Skrýt detail" : "Detail platby";
        return;
      }

      const timelineButton = event.target.closest("[data-admin-payment-timeline]");

      if (timelineButton) {
        const bookingId = timelineButton.dataset.adminPaymentTimeline;
        const target = paymentsList.querySelector(`[data-admin-payment-timeline-wrap="${bookingId}"]`);

        if (!target) {
          return;
        }

        if (target.dataset.loaded === "true") {
          const isHidden = target.classList.contains("hidden");
          target.classList.toggle("hidden", !isHidden);
          timelineButton.textContent = isHidden ? "Skrýt timeline" : "Zobrazit timeline";
          return;
        }

        timelineButton.disabled = true;

        try {
          const data = await requestJson(`/api/admin/bookings/${bookingId}/timeline`);
          target.innerHTML = renderPaymentTimeline(data.timeline || []);
          target.dataset.loaded = "true";
          target.classList.remove("hidden");
          timelineButton.textContent = "Skrýt timeline";
        } catch (error) {
          setBoxMessage(messageBox, error.message, true);
        } finally {
          timelineButton.disabled = false;
        }
        return;
      }

      const refundButton = event.target.closest("[data-admin-refund-booking]");

      if (!refundButton) {
        return;
      }

      const refundReason = window.prompt("Zadej prosím důvod refundu:");
      if (!refundReason || !refundReason.trim()) {
        setBoxMessage(messageBox, "Refund vyžaduje důvod.", true);
        return;
      }

      const confirmed = window.confirm("Opravdu chceš provést refund této platby?");
      if (!confirmed) {
        return;
      }

      refundButton.disabled = true;

      try {
        await requestJson(`/api/admin/bookings/${refundButton.dataset.adminRefundBooking}/refund`, {
          method: "POST",
          body: JSON.stringify({
            mode: refundButton.dataset.adminRefundMode || "card",
            refundReason: refundReason.trim()
          })
        });
        setBoxMessage(
          messageBox,
          refundButton.dataset.adminRefundMode === "wallet"
            ? "Částka byla připsána do walletu klienta."
            : "Refund byl odeslán na kartu."
        );
        await Promise.all([loadMetrics(), loadPayments()]);
      } catch (error) {
        setBoxMessage(messageBox, error.message, true);
      } finally {
        refundButton.disabled = false;
      }
    });

    paymentsFilters.addEventListener("click", (event) => {
      const button = event.target.closest("[data-admin-payment-filter]");

      if (!button) {
        return;
      }

      paymentFilter = button.dataset.adminPaymentFilter || "all";
      paymentsFilters.querySelectorAll("[data-admin-payment-filter]").forEach((chip) => {
        chip.classList.toggle("is-active", chip === button);
      });
      renderPayments();
    });

    paymentsSearch.addEventListener("input", () => {
      paymentSearch = paymentsSearch.value || "";
      renderPayments();
    });
  }

  async function init() {
    await syncNavigation();
    await initAdmin();
  }

  init();
})();
