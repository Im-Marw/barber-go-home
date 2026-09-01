(function () {
  const {
    clearBoxMessage,
    createEmptyState,
    destroyRequestCarousels,
    escapeHtml,
    initAutocomplete,
    initRequestCarousels,
    initLocationAutocomplete,
    formatDateInput,
    renderMarketCard,
    renderOfferCarousel,
    renderRequestCarousel,
    requestJson,
    setBoxMessage,
    syncNavigation
  } = window.appShared;
  const fallbackPopularSearches = [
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
  ];
  let currentUser = null;
  const CZECH_REPUBLIC_BOUNDS = [
    [48.45, 12.05],
    [51.1, 18.95]
  ];
  const CZECH_REPUBLIC_CENTER = [49.8175, 15.473];
  const CZECH_REPUBLIC_MIN_ZOOM = 7;

  async function initSearch() {
    const form = document.getElementById("home-search-form");
    const queryInput = document.getElementById("home-search-query");
    const typeSelect = document.getElementById("home-search-type");
    const cityInput = document.getElementById("home-search-city");
    const userCityInput = document.getElementById("home-search-user-city");
    const distanceRangeSelect = document.getElementById("home-search-distance-range");
    const priceRangeSelect = document.getElementById("home-search-price-range");
    const ratingSelect = document.getElementById("home-search-rating");
    const barberTierSelect = document.getElementById("home-search-barber-tier");
    const clientTypeSelect = document.getElementById("home-search-client-type");
    const dateInput = document.getElementById("home-search-date");
    const timeInput = document.getElementById("home-search-time");
    const sortSelect = document.getElementById("home-search-sort");
    const useMyLocationButton = document.getElementById("use-my-location-button");
    const clearFiltersButton = document.getElementById("clear-filters-button");
    const filterChips = document.getElementById("active-filter-chips");
    const messageBox = document.getElementById("search-message");
    const resultsContainer = document.getElementById("home-results-list");
    const summary = document.getElementById("home-search-summary");
    const searchMapCard = document.getElementById("search-map-card");
    const searchMapSummary = document.getElementById("search-map-summary");
    const searchResultsMap = document.getElementById("search-results-map");
    const submitButton = form?.querySelector("button[type='submit']");
    const submitButtonLabel = submitButton?.querySelector("[data-search-submit-label]");
    const locationButtonLabel = useMyLocationButton?.querySelector("[data-location-label]");

    if (!form || !queryInput || !resultsContainer || !summary) {
      return;
    }

    initAutocomplete(
      queryInput,
      fallbackPopularSearches,
      "search-query-list"
    );

    async function loadPopularSearches() {
      try {
        const data = await requestJson("/api/popular-searches");
        const dbSearches = (data.searches || []).map((s) => s.query_text || s);
        const combined = [...new Set([...dbSearches, ...fallbackPopularSearches])];
        initAutocomplete(queryInput, combined, "search-query-list");
      } catch (_) {
        // keep fallback
      }
    }

    loadPopularSearches();
    initLocationAutocomplete(cityInput, "search-city-list");
    initLocationAutocomplete(userCityInput, "search-user-city-list");

    let datePickerInstance = null;

    if (dateInput && window.flatpickr) {
      datePickerInstance = window.flatpickr(dateInput, {
        altInput: true,
        altFormat: "j. n. Y",
        dateFormat: "Y-m-d",
        minDate: "today",
        locale: "cs"
      });
    }

    if (timeInput) {
      const timeOptions = [];

      for (let hour = 0; hour <= 23; hour += 1) {
        for (let minute = 0; minute < 60; minute += 5) {
          timeOptions.push(`${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`);
        }
      }

      initAutocomplete(timeInput, timeOptions, "search-time-list");
    }

    let locationCity = "";
    let preciseUserLatitude = "";
    let preciseUserLongitude = "";
    let searchTimer = null;
    let searchSequence = 0;
    let resultsMap = null;
    let resultsMapLayer = null;
    let resultsDistanceCircle = null;

    function setButtonLabel(button, labelNode, text) {
      if (labelNode) {
        labelNode.textContent = text;
        return;
      }

      if (button) {
        button.textContent = text;
      }
    }

    function getLeafletApi() {
      const leaflet = window.BarberLeaflet || window.L;
      return leaflet && typeof leaflet.map === "function" ? leaflet : null;
    }

    function getOfferCoordinates(item) {
      const latitude = Number(item.provider_latitude ?? item.latitude);
      const longitude = Number(item.provider_longitude ?? item.longitude);

      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
        return null;
      }

      return { latitude, longitude };
    }

    function ensureResultsMap() {
      const leaflet = getLeafletApi();

      if (!searchResultsMap || !leaflet) {
        return null;
      }

      if (resultsMap) {
        return resultsMap;
      }

      resultsMap = leaflet.map(searchResultsMap, {
        scrollWheelZoom: false,
        maxBounds: CZECH_REPUBLIC_BOUNDS,
        maxBoundsViscosity: 1,
        minZoom: CZECH_REPUBLIC_MIN_ZOOM
      }).setView(CZECH_REPUBLIC_CENTER, CZECH_REPUBLIC_MIN_ZOOM);

      leaflet.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      }).addTo(resultsMap);

      resultsMapLayer = leaflet.layerGroup().addTo(resultsMap);
      return resultsMap;
    }

    function getDistanceLabel(item) {
      if (!Number.isFinite(Number(item.distance_km))) {
        return "Vzdálenost není k dispozici";
      }

      const value = `${Number(item.distance_km).toLocaleString("cs-CZ", { maximumFractionDigits: 1 })} km`;
      return item.distance_source === "route" ? `Po trase autem ${value}` : `Vzdušnou čarou ${value}`;
    }

    function getMaxDistanceKm() {
      const value = Number(distanceRangeSelect?.value || 0);
      return Number.isFinite(value) && value > 0 ? value : null;
    }

    function renderResultsMap(items) {
      if (!searchMapCard || !searchMapSummary || !searchResultsMap) {
        return;
      }

      const leaflet = getLeafletApi();

      const offerItems = items.filter((item) => item.type === "offer");
      const mappedOffers = offerItems
        .map((item) => ({ item, coordinates: getOfferCoordinates(item) }))
        .filter((entry) => {
          if (!entry.coordinates) {
            return false;
          }

          const [southWest, northEast] = CZECH_REPUBLIC_BOUNDS;
          return entry.coordinates.latitude >= southWest[0]
            && entry.coordinates.latitude <= northEast[0]
            && entry.coordinates.longitude >= southWest[1]
            && entry.coordinates.longitude <= northEast[1];
        });

      if (!mappedOffers.length || !leaflet) {
        searchMapCard.classList.add("hidden");
        searchMapSummary.textContent = offerItems.length
          ? leaflet
            ? "Výsledky zatím nemají dost přesných souřadnic pro mapu."
            : "Mapová knihovna se nenačetla, ale výsledky hledání zůstávají funkční."
          : "Mapa se zobrazí, jakmile ve výsledcích budou nabídky se známou polohou.";
        return;
      }

      searchMapCard.classList.remove("hidden");

      const map = ensureResultsMap();
      if (!map || !resultsMapLayer) {
        return;
      }

      resultsMapLayer.clearLayers();

      const bounds = [];
      const userLatitude = Number(preciseUserLatitude);
      const userLongitude = Number(preciseUserLongitude);
      const maxDistanceKm = getMaxDistanceKm();

      if (Number.isFinite(userLatitude) && Number.isFinite(userLongitude)) {
        const userMarker = leaflet.circleMarker([userLatitude, userLongitude], {
          radius: 8,
          color: "#cc2936",
          weight: 2,
          fillColor: "#f4f4f4",
          fillOpacity: 0.95
        }).bindPopup("<strong>Tvoje poloha</strong>");

        userMarker.addTo(resultsMapLayer);
        bounds.push([userLatitude, userLongitude]);

        if (resultsDistanceCircle) {
          resultsDistanceCircle.remove();
          resultsDistanceCircle = null;
        }

        if (maxDistanceKm) {
          resultsDistanceCircle = leaflet.circle([userLatitude, userLongitude], {
            radius: maxDistanceKm * 1000,
            color: "#c9a84c",
            weight: 2,
            fillColor: "#c9a84c",
            fillOpacity: 0.08
          }).addTo(resultsMapLayer);
        }
      } else if (resultsDistanceCircle) {
        resultsDistanceCircle.remove();
        resultsDistanceCircle = null;
      }

      mappedOffers.forEach(({ item, coordinates }) => {
        const marker = leaflet.marker([coordinates.latitude, coordinates.longitude]);
        marker.bindPopup(`
          <div class="search-map-popup">
            <strong>${escapeHtml(item.title || "Nabídka")}</strong><br />
            ${escapeHtml(item.author_name || "Barber")}<br />
            ${escapeHtml(item.provider_city || item.city || "Město neuvedeno")}<br />
            ${escapeHtml(getDistanceLabel(item))}<br />
            <a href="/offers/${encodeURIComponent(item.id)}">Otevřít detail</a>
          </div>
        `);
        marker.addTo(resultsMapLayer);
        bounds.push([coordinates.latitude, coordinates.longitude]);
      });

      if (bounds.length === 1) {
        map.setView(bounds[0], Number.isFinite(userLatitude) ? 11 : 12);
      } else {
        map.fitBounds(bounds, {
          padding: [32, 32],
          maxZoom: 12
        });
      }

      map.setMaxBounds(CZECH_REPUBLIC_BOUNDS);
      if (map.getZoom() < CZECH_REPUBLIC_MIN_ZOOM) {
        map.setZoom(CZECH_REPUBLIC_MIN_ZOOM);
      }

      window.setTimeout(() => {
        map.invalidateSize();
      }, 0);

      searchMapSummary.textContent = Number.isFinite(userLatitude) && Number.isFinite(userLongitude)
        ? `Mapa ukazuje ${mappedOffers.length} nabídek se známou polohou včetně reálné vzdálenosti od tebe${maxDistanceKm ? ` a kruhu do ${maxDistanceKm} km` : ""}.`
        : `Mapa ukazuje ${mappedOffers.length} nabídek se známou polohou. Pro přesnější vzdálenost použij svoji polohu.`;
    }

    function buildAvailableDateFilter() {
      const dateValue = String(dateInput?.value || "").trim();
      const timeValue = String(timeInput?.value || "").trim();

      if (!dateValue) {
        return "";
      }

      if (!timeValue) {
        return `${dateValue}T00:00`;
      }

      if (!/^\d{2}:\d{2}$/.test(timeValue)) {
        return "";
      }

      const [hours, minutes] = timeValue.split(":").map(Number);

      if (!Number.isInteger(hours) || !Number.isInteger(minutes) || hours > 23 || minutes > 59) {
        return "";
      }

      return `${dateValue}T${timeValue}`;
    }

    function getAvailableDateLabel() {
      const dateValue = String(dateInput?.value || "").trim();
      const timeValue = String(timeInput?.value || "").trim();

      if (!dateValue) {
        return "";
      }

      return timeValue ? `${formatDateInput(dateValue)} ${timeValue}` : formatDateInput(dateValue);
    }

    function clearPreciseLocation() {
      locationCity = "";
      preciseUserLatitude = "";
      preciseUserLongitude = "";
    }

    function normalizePublicData(data) {
      const requests = data.requests.map((item) => ({ ...item, type: "request" }));
      const offers = data.offers.map((item) => ({ ...item, type: "offer" }));
      return [...requests, ...offers];
    }

    function getAddressCity(address = {}) {
      return (
        address.city ||
        address.town ||
        address.village ||
        address.municipality ||
        address.city_district ||
        address.suburb ||
        address.county ||
        ""
      );
    }

    async function reverseGeocodeCity(latitude, longitude) {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 4500);
      const params = new URLSearchParams({
        format: "jsonv2",
        lat: latitude,
        lon: longitude,
        zoom: "10",
        addressdetails: "1",
        "accept-language": "cs"
      });

      try {
        const response = await fetch(`https://nominatim.openstreetmap.org/reverse?${params.toString()}`, {
          headers: {
            Accept: "application/json"
          },
          signal: controller.signal
        });

        if (!response.ok) {
          return "";
        }

        const data = await response.json();
        return getAddressCity(data.address || "");
      } catch (error) {
        return "";
      } finally {
        window.clearTimeout(timeout);
      }
    }

    function getActiveFilters() {
      const filters = [
        { key: "query", label: "Hledání", value: queryInput.value.trim() },
        { key: "type", label: "Typ", value: typeSelect?.selectedOptions[0]?.textContent?.trim(), condition: typeSelect?.value !== "all" },
        { key: "city", label: "Město", value: cityInput?.value.trim() },
        { key: "userCity", label: "Tvoje město", value: userCityInput?.value.trim() },
        { key: "distance", label: "Vzdálenost", value: distanceRangeSelect?.selectedOptions[0]?.textContent?.trim(), condition: Boolean(distanceRangeSelect?.value) },
        { key: "price", label: "Cena", value: priceRangeSelect?.selectedOptions[0]?.textContent?.trim(), condition: Boolean(priceRangeSelect?.value) },
        { key: "rating", label: "Hodnocení", value: ratingSelect?.selectedOptions[0]?.textContent?.trim(), condition: Boolean(ratingSelect?.value) },
        { key: "barberTier", label: "Úroveň", value: barberTierSelect?.selectedOptions[0]?.textContent?.trim(), condition: Boolean(barberTierSelect?.value) },
        { key: "clientType", label: "Klient", value: clientTypeSelect?.selectedOptions[0]?.textContent?.trim(), condition: Boolean(clientTypeSelect?.value) },
        { key: "date", label: "Termín", value: getAvailableDateLabel() },
        { key: "sort", label: "Řazení", value: sortSelect?.selectedOptions[0]?.textContent?.trim(), condition: sortSelect?.value !== "recommended" }
      ];

      return filters
        .filter((filter) => (filter.condition ?? Boolean(filter.value)) && filter.value)
        .map((filter) => ({
          ...filter,
          text: `${filter.label}: ${filter.value}`
        }));
    }

    function renderFilterChips() {
      if (!filterChips) {
        return;
      }

      const activeFilters = getActiveFilters();
      filterChips.classList.toggle("is-empty", activeFilters.length === 0);
      filterChips.innerHTML = activeFilters.map((filter) => `
        <button type="button" class="filter-chip" data-filter-key="${escapeHtml(filter.key)}" aria-label="Odebrat filtr ${escapeHtml(filter.text)}">
          <span>${escapeHtml(filter.text)}</span>
          <img src="/images/advanced-search-assets/close_x.png" alt="" aria-hidden="true" />
        </button>
      `).join("");
    }

    function resetSearchFilters() {
      form.reset();
      datePickerInstance?.clear();

      if (timeInput) {
        timeInput.value = "";
      }

      clearPreciseLocation();
      clearBoxMessage(messageBox);
      renderFilterChips();
    }

    function clearSingleFilter(filterKey) {
      if (filterKey === "query" && queryInput) {
        queryInput.value = "";
      }

      if (filterKey === "type" && typeSelect) {
        typeSelect.value = "all";
      }

      if (filterKey === "city" && cityInput) {
        cityInput.value = "";
      }

      if (filterKey === "userCity" && userCityInput) {
        userCityInput.value = "";
        clearPreciseLocation();
      }

      if (filterKey === "distance" && distanceRangeSelect) {
        distanceRangeSelect.value = "";
      }

      if (filterKey === "price" && priceRangeSelect) {
        priceRangeSelect.value = "";
      }

      if (filterKey === "rating" && ratingSelect) {
        ratingSelect.value = "";
      }

      if (filterKey === "barberTier" && barberTierSelect) {
        barberTierSelect.value = "";
      }

      if (filterKey === "clientType" && clientTypeSelect) {
        clientTypeSelect.value = "";
      }

      if (filterKey === "date") {
        datePickerInstance?.clear();
        if (timeInput) {
          timeInput.value = "";
        }
      }

      if (filterKey === "sort" && sortSelect) {
        sortSelect.value = "recommended";
      }
    }

    function sortItems(items) {
      const sort = sortSelect?.value || "recommended";
      const withDate = (item) => new Date(item.created_at).getTime() || 0;
      const withPrice = (item) => (item.numeric_price === null || item.numeric_price === undefined ? Infinity : Number(item.numeric_price));
      const withRating = (item) => Number(item.average_rating || 0);
      const withCuts = (item) => Number(item.total_cuts || 0);
      const withTierScore = (item) => {
        if (item.is_king) {
          return 4;
        }

        if (item.barber_tier === "master") {
          return 3;
        }

        if (item.barber_tier === "senior") {
          return 2;
        }

        return 1;
      };
      const withRecommendation = (item) => Number(item.recommendation_score || 0);

      if (sort === "newest") {
        return items.sort((a, b) => withDate(b) - withDate(a));
      }

      if (sort === "price-low") {
        return items.sort((a, b) => withPrice(a) - withPrice(b));
      }

      if (sort === "rating") {
        return items.sort((a, b) => withRating(b) - withRating(a) || withDate(b) - withDate(a));
      }

      return items.sort((a, b) => {
        const typeScore = (item) => (item.type === "offer" ? 1 : 0);
        return typeScore(b) - typeScore(a)
          || withRecommendation(b) - withRecommendation(a)
          || withTierScore(b) - withTierScore(a)
          || withCuts(b) - withCuts(a)
          || withRating(b) - withRating(a)
          || withDate(b) - withDate(a);
      });
    }

    function renderResults(items, query, type) {
      renderFilterChips();

      if (!items.length) {
        summary.textContent = query
          ? `Pro hledaný výraz "${query}" jsme nic nenašli.`
          : "Zatím tu nejsou žádné veřejné položky.";
        destroyRequestCarousels(resultsContainer);
        resultsContainer.innerHTML = createEmptyState("Zkus upravit filtry nebo rozšířit hledané město.");
        renderResultsMap([]);
        return;
      }

      const label = type === "requests" ? "poptávky" : type === "offers" ? "nabídky" : "položky";
      summary.textContent = query
        ? `Nalezeno ${items.length} výsledků pro "${query}" v kategorii ${label}.`
        : `Právě zobrazujeme ${items.length} veřejných položek.`;

      const requestActionState = !currentUser || !currentUser.emailVerified
        ? "guest"
        : currentUser.role === "nabizejici"
          ? "provider"
          : null;
      const requests = items.filter((item) => item.type === "request");
      const offers = items.filter((item) => item.type === "offer");
      const requestMarkup = requests.length
        ? renderRequestCarousel(requests, { design: "advanced-search", requestActionState })
        : "";
      const offerOptions = {
        design: "advanced-search",
        showBookingForm: true,
        bookingState:
          !currentUser || !currentUser.emailVerified
            ? "guest"
            : currentUser.role === "poptavajici"
              ? "active"
              : "provider"
      };
      const offerMarkup = offers.length ? renderOfferCarousel(offers, offerOptions) : "";

      destroyRequestCarousels(resultsContainer);
      resultsContainer.innerHTML = [requestMarkup, offerMarkup].filter(Boolean).join("");
      initRequestCarousels(resultsContainer);
      try {
        renderResultsMap(items);
      } catch (_) {
        if (searchMapCard) {
          searchMapCard.classList.add("hidden");
        }
      }
    }

    async function runSearch(options = {}) {
      const query = queryInput.value.trim();
      const type = typeSelect ? typeSelect.value : "all";
      const params = new URLSearchParams();
      const previousButtonText = submitButtonLabel?.textContent || submitButton?.textContent || "";
      const [minPrice, maxPrice] = (priceRangeSelect?.value || "").split("-");
      const availableDateFilter = buildAvailableDateFilter();
      const searchId = ++searchSequence;
      const isPassive = options.passive === true;

      clearBoxMessage(messageBox);
      renderFilterChips();

      [
        ["query", query],
        ["city", cityInput?.value.trim()],
        ["userCity", userCityInput?.value.trim()],
        ["maxDistanceKm", distanceRangeSelect?.value],
        ["minPrice", minPrice],
        ["maxPrice", maxPrice],
        ["minRating", ratingSelect?.value],
        ["barberTier", barberTierSelect?.value],
        ["clientType", clientTypeSelect?.value],
        ["availableDate", availableDateFilter],
        ["userLatitude", preciseUserLatitude],
        ["userLongitude", preciseUserLongitude]
      ].forEach(([key, value]) => {
        if (value) {
          params.set(key, value);
        }
      });

      if (!isPassive && query.length >= 2) {
        // search tracking removed
      }

      if (submitButton && !isPassive) {
        submitButton.disabled = true;
        setButtonLabel(submitButton, submitButtonLabel, "Hledám...");
      }

      try {
        if (distanceRangeSelect?.value && (!preciseUserLatitude || !preciseUserLongitude)) {
          setBoxMessage(messageBox, "Pro filtr vzdálenosti nejdřív použij svoji polohu, aby šla vzdálenost spočítat přesně.", true);
        }

        const data = await requestJson(`/api/public-market?${params.toString()}`);
        if (searchId !== searchSequence) {
          return;
        }

        if (!isPassive && query.length >= 2) {
          loadPopularSearches();
        }

        let items = normalizePublicData(data);

        if (type === "requests") {
          items = items.filter((item) => item.type === "request");
        }

        if (type === "offers") {
          items = items.filter((item) => item.type === "offer");
        }

        renderResults(sortItems(items), query, type);
      } catch (error) {
        if (searchId !== searchSequence) {
          return;
        }

        summary.textContent = "Výsledky se nepodařilo načíst.";
        resultsContainer.innerHTML = createEmptyState(error.message);
        try {
          renderResultsMap([]);
        } catch (_) {
          // Map failure must never block text results or error state.
        }
      } finally {
        if (submitButton && !isPassive && searchId === searchSequence) {
          submitButton.disabled = false;
          setButtonLabel(submitButton, submitButtonLabel, previousButtonText);
        }
      }
    }

    function scheduleSearch() {
      window.clearTimeout(searchTimer);
      searchTimer = window.setTimeout(() => {
        runSearch({ passive: true });
      }, 300);
    }

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      window.clearTimeout(searchTimer);
      await runSearch();
    });

    if (userCityInput) {
      userCityInput.addEventListener("input", () => {
        if (locationCity && userCityInput.value.trim() !== locationCity) {
          clearPreciseLocation();
        }
      });
    }

    form.addEventListener("input", renderFilterChips);
    form.addEventListener("change", renderFilterChips);
    form.addEventListener("input", scheduleSearch);
    form.addEventListener("change", scheduleSearch);

    if (filterChips) {
      filterChips.addEventListener("click", async (event) => {
        const chip = event.target.closest("[data-filter-key]");

        if (!chip) {
          return;
        }

        clearSingleFilter(chip.dataset.filterKey || "");
        renderFilterChips();
        window.clearTimeout(searchTimer);
        await runSearch();
      });
    }

    if (clearFiltersButton) {
      clearFiltersButton.addEventListener("click", async () => {
        resetSearchFilters();
        window.clearTimeout(searchTimer);
        await runSearch();
      });
    }

    if (useMyLocationButton) {
      useMyLocationButton.addEventListener("click", () => {
        if (!navigator.geolocation) {
          setBoxMessage(messageBox, "Prohlížeč nepodporuje geolokaci.", true);
          return;
        }

        useMyLocationButton.disabled = true;
        setButtonLabel(useMyLocationButton, locationButtonLabel, "Zjišťuji polohu...");

        navigator.geolocation.getCurrentPosition(
          async (position) => {
            locationCity = await reverseGeocodeCity(
              position.coords.latitude.toFixed(6),
              position.coords.longitude.toFixed(6)
            );
            preciseUserLatitude = position.coords.latitude.toFixed(6);
            preciseUserLongitude = position.coords.longitude.toFixed(6);

            if (locationCity && userCityInput) {
              userCityInput.value = locationCity;
            }

            setBoxMessage(
              messageBox,
              locationCity
                ? `Poloha byla doplněna do vyhledávání: ${locationCity}.`
                : "Poloha byla doplněna do vyhledávání.",
              false
            );
            useMyLocationButton.disabled = false;
            setButtonLabel(useMyLocationButton, locationButtonLabel, "Použít moji polohu");
            await runSearch();
          },
          () => {
            useMyLocationButton.disabled = false;
            setButtonLabel(useMyLocationButton, locationButtonLabel, "Použít moji polohu");
            setBoxMessage(messageBox, "Polohu se nepodařilo získat.", true);
          }
        );
      });
    }

    renderFilterChips();
    await runSearch();
  }

  async function init() {
    await syncNavigation();
    try {
      const data = await requestJson("/api/me");
      currentUser = data.user;
    } catch (error) {
      currentUser = null;
    }
    await initSearch();
  }

  init();
})();
