(function () {
  const { clearBoxMessage, escapeHtml, formatDateTime, initAutocomplete, requestJson, setBoxMessage, syncNavigation } = window.appShared;

  async function initBookingPage() {
    const params = new URLSearchParams(window.location.search);
    const offerId = Number(params.get("offerId"));
    const providerUserId = Number(params.get("providerUserId"));
    const repeatBookingId = Number(params.get("repeatBookingId"));
    const messageBox = document.getElementById("booking-message");
    const repeatSummaryBox = document.getElementById("booking-repeat-summary");
    const summaryBox = document.getElementById("booking-offer-summary");
    const form = document.getElementById("booking-form");
    const bookingDateInput = document.getElementById("booking-date");
    const bookingTimeInput = document.getElementById("booking-time");
    const slotsBox = document.getElementById("booking-slots");
    const offerLink = document.getElementById("booking-offer-link");
    const noteInput = document.getElementById("booking-note");

    if (!summaryBox || !form || !bookingDateInput || !bookingTimeInput || !offerLink || !slotsBox || !noteInput) {
      return;
    }

    if (bookingDateInput && window.flatpickr) {
      window.flatpickr(bookingDateInput, {
        altInput: true,
        altFormat: "j. n. Y",
        dateFormat: "Y-m-d",
        minDate: "today",
        locale: "cs"
      });
    }

    const timeOptions = [];
    for (let hour = 0; hour <= 23; hour += 1) {
      for (let minute = 0; minute < 60; minute += 5) {
        timeOptions.push(`${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`);
      }
    }

    if (initAutocomplete) {
      initAutocomplete(bookingTimeInput, timeOptions, "booking-time-list");
    }

    function buildRequestedAtValue() {
      const dateValue = String(bookingDateInput.value || "").trim();
      const timeValue = String(bookingTimeInput.value || "").trim();

      if (!dateValue || !timeValue) {
        throw new Error("Vyplň datum i čas rezervace.");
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

    function renderSlots(slots = []) {
      if (!slots.length) {
        slotsBox.innerHTML = `<p class="muted">Pro vybraný rozsah zatím nejsou volné sloty. Můžeš zadat datum a čas ručně.</p>`;
        return;
      }

      slotsBox.innerHTML = slots.slice(0, 12).map((slot) => `
        <button
          type="button"
          class="button ghost small"
          data-booking-slot="${escapeHtml(slot.starts_at)}"
        >${escapeHtml(formatDateTime(slot.starts_at))}</button>
      `).join("");
    }

    async function loadSlots() {
      try {
        const dateValue = String(bookingDateInput.value || "").trim();
        const params = new URLSearchParams();
        if (dateValue) {
          params.set("fromDate", `${dateValue}T00:00`);
          params.set("days", "3");
        } else {
          params.set("days", "14");
        }

        const data = await requestJson(`/api/offers/${offerId}/slots?${params.toString()}`);
        const filtered = dateValue
          ? (data.slots || []).filter((slot) => String(slot.starts_at).slice(0, 10) === dateValue)
          : (data.slots || []);
        renderSlots(filtered);
      } catch (error) {
        slotsBox.innerHTML = `<p class="muted">${escapeHtml(error.message)}</p>`;
      }
    }

    if (!Number.isInteger(offerId) || !Number.isInteger(providerUserId)) {
      summaryBox.innerHTML = `<p class="muted">Rezervace nemá platnou nabídku.</p>`;
      return;
    }

    let currentUser = null;

    try {
      const me = await requestJson("/api/me");
      currentUser = me.user;
    } catch (error) {
      window.location.href = `/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
      return;
    }

    if (!currentUser.emailVerified) {
      window.location.href = "/verify-email";
      return;
    }

    if (currentUser.role !== "poptavajici") {
      summaryBox.innerHTML = `<p class="muted">Rezervaci může vytvořit jen Klient.</p>`;
      return;
    }

    let repeatContext = null;

    if (Number.isInteger(repeatBookingId)) {
      try {
        const repeatPayload = await requestJson(`/api/bookings/${repeatBookingId}/repeat-context`);
        repeatContext = repeatPayload.booking || null;
      } catch (error) {
        setBoxMessage(messageBox, error.message, true);
      }
    }

    try {
      const data = await requestJson(`/api/offers/${offerId}`);
      const offer = data.offer;

      if (!offer || offer.user_id !== providerUserId) {
        summaryBox.innerHTML = `<p class="muted">Vybraná nabídka nebyla nalezena.</p>`;
        return;
      }

      offerLink.href = `/offers/${offer.id}`;
      if (offer.available_at) {
        const availableAt = new Date(offer.available_at);
        if (!Number.isNaN(availableAt.getTime())) {
          const initialDate = String(offer.available_at).slice(0, 10);
          if (bookingDateInput._flatpickr) {
            bookingDateInput._flatpickr.setDate(initialDate, true, "Y-m-d");
          } else {
            bookingDateInput.value = initialDate;
          }
          bookingTimeInput.value = String(offer.available_at).slice(11, 16);
        }
      }

      if (repeatContext) {
        const matchesCurrentOffer = repeatContext.offer_id === offerId && repeatContext.provider_user_id === providerUserId;

        if (matchesCurrentOffer) {
          const previousRequestedAt = String(repeatContext.requested_at || "");
          const previousTime = /^\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}/.test(previousRequestedAt)
            ? previousRequestedAt.slice(11, 16)
            : "";

          if (previousTime) {
            bookingTimeInput.value = previousTime;
          }

          if (String(repeatContext.note || "").trim()) {
            noteInput.value = String(repeatContext.note || "");
          }

          if (repeatSummaryBox) {
            repeatSummaryBox.innerHTML = `
              <p class="eyebrow">Opakovaná rezervace</p>
              <h2>Navazuješ na minulou návštěvu</h2>
              <p class="compact-text">
                Poslední rezervace proběhla jako <strong>${escapeHtml(repeatContext.offer_title || offer.title || "služba")}</strong>
                ${previousRequestedAt ? `v termínu <strong>${escapeHtml(formatDateTime(previousRequestedAt))}</strong>` : ""}.
              </p>
              <div class="card-meta-row">
                ${previousTime ? `<span class="meta-pill">Předvyplněný čas ${escapeHtml(previousTime)}</span>` : ""}
                ${String(repeatContext.note || "").trim() ? `<span class="meta-pill">Převzali jsme i minulou poznámku</span>` : ""}
              </div>
            `;
            repeatSummaryBox.classList.remove("hidden");
          }
        } else {
          setBoxMessage(messageBox, "Původní rezervace patří k jiné nabídce, proto jsme ji pro nové objednání nepoužili.", true);
        }
      }

      await loadSlots();

      bookingDateInput.addEventListener("change", loadSlots);
      slotsBox.addEventListener("click", (event) => {
        const button = event.target.closest("[data-booking-slot]");
        if (!button) {
          return;
        }

        const slotValue = String(button.dataset.bookingSlot || "");
        if (!slotValue) {
          return;
        }

        const isoDate = slotValue.slice(0, 10);
        const isoTime = slotValue.slice(11, 16);
        if (bookingDateInput._flatpickr) {
          bookingDateInput._flatpickr.setDate(isoDate, true, "Y-m-d");
        } else {
          bookingDateInput.value = isoDate;
        }
        bookingTimeInput.value = isoTime;
      });

      summaryBox.innerHTML = `
        <div class="provider-head">
          ${offer.profile_photo_url
            ? `<img class="provider-avatar" src="${escapeHtml(offer.profile_photo_url)}" alt="Profilová fotka" />`
            : `<div class="provider-avatar placeholder-avatar">${escapeHtml(String(offer.author_name || "?").trim().charAt(0).toUpperCase())}</div>`}
          <div>
            <p class="provider-name">${escapeHtml(offer.author_name || "Barber")}</p>
            <p class="muted compact-text">${escapeHtml(offer.provider_city || offer.city || "")}</p>
          </div>
        </div>
        <h2>${escapeHtml(offer.title)}</h2>
        <p>${escapeHtml(offer.description)}</p>
        <div class="card-meta-row">
          ${offer.price ? `<span class="card-meta">Cena: ${escapeHtml(offer.price)}</span>` : ""}
          ${offer.available_at ? `<span class="card-meta">Dostupné od: ${escapeHtml(formatDateTime(offer.available_at))}</span>` : ""}
        </div>
      `;

      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        clearBoxMessage(messageBox);
        const submitButton = form.querySelector("button[type='submit']");
        const previousText = submitButton?.textContent || "";

        if (submitButton) {
          submitButton.disabled = true;
          submitButton.textContent = "Odesílám...";
        }

        const formData = new FormData(form);

        try {
          const requestedAt = buildRequestedAtValue();
          const confirmed = window.confirm(
            `Opravdu chceš odeslat rezervaci na ${formatDateTime(requestedAt)}?`
          );

          if (!confirmed) {
            return;
          }

          const data = await requestJson("/api/bookings", {
            method: "POST",
            body: JSON.stringify({
              offerId,
              providerUserId,
              requestedAt,
              note: formData.get("note")
            })
          });

          if (data.checkoutUrl) {
            window.location.href = data.checkoutUrl;
            return;
          }

          window.location.href = "/profil?booking=created";
        } catch (error) {
          setBoxMessage(messageBox, error.message, true);
        } finally {
          if (submitButton) {
            submitButton.disabled = false;
            submitButton.textContent = previousText;
          }
        }
      });

      form.classList.remove("hidden");
    } catch (error) {
      summaryBox.innerHTML = `<p class="muted">${escapeHtml(error.message)}</p>`;
    }
  }

  async function init() {
    await syncNavigation();
    await initBookingPage();
  }

  init();
})();
