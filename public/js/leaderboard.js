(function () {
  const { createEmptyState, escapeHtml, requestJson, syncNavigation } = window.appShared;
  const demoLeaderTemplates = [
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

  function createDemoLeader(rank, index) {
    const template = demoLeaderTemplates[index % demoLeaderTemplates.length];
    const isKing = rank === 1;
    const barberTier = template.total_cuts >= 500 ? "master" : template.total_cuts >= 100 ? "senior" : "barber";
    const tierLabels = {
      barber: "Barber",
      senior: "Senior Barber",
      master: "Master Barber"
    };

    return {
      ...template,
      user_id: `demo-${rank}`,
      profile_photo_url: null,
      bio: "Ukázkový profil pro náhled leaderboardu.",
      average_rating: 4.7,
      review_count: Math.max(3, 18 - index),
      travel_km: 20 + index * 5,
      leaderboard_rank: rank,
      barber_tier: barberTier,
      barber_tier_label: isKing ? "KING" : tierLabels[barberTier],
      is_king: isKing,
      is_demo: true
    };
  }

  function fillWithDemoLeaders(leaders, targetCount = 10) {
    const filled = leaders.slice(0, targetCount);
    while (filled.length < targetCount) {
      filled.push(createDemoLeader(filled.length + 1, filled.length));
    }

    return filled;
  }

  function formatNumber(value) {
    return Number(value || 0).toLocaleString("cs-CZ");
  }

  function formatCuts(value) {
    const count = Number(value || 0);
    const lastTwo = count % 100;
    const last = count % 10;
    const unit = count === 1 ? "střih" : last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14) ? "střihy" : "střihů";
    return `${formatNumber(count)} ${unit}`;
  }

  function formatRating(value) {
    const rating = Number(value || 0);
    return rating.toLocaleString("cs-CZ", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1
    });
  }

  function getTierInfo(item) {
    const totalCuts = Number(item.total_cuts || 0);
    const isKing = Boolean(item.is_king) || String(item.barber_tier_label || "").toUpperCase() === "KING";
    const tier = isKing
      ? "king"
      : item.barber_tier || (totalCuts >= 500 ? "master" : totalCuts >= 100 ? "senior" : "barber");
    const labels = {
      king: "KING",
      master: "Master Barber",
      senior: "Senior Barber",
      barber: "Barber"
    };

    return {
      tier,
      label: item.barber_tier_label || labels[tier] || labels.barber
    };
  }

  function renderTierBadge(item, extraClass = "") {
    const tier = getTierInfo(item);
    return `<span class="leaderboard-tier-badge leaderboard-tier-${escapeHtml(tier.tier)}${extraClass ? ` ${extraClass}` : ""}">${escapeHtml(tier.label)}</span>`;
  }

  function renderCity(city, className) {
    if (!city) {
      return "";
    }

    return `
      <span class="${className}">
        <img
          class="leaderboard-pin"
          src="/images/location_icon_transparent_final.png"
          alt=""
          aria-hidden="true"
        />
        ${escapeHtml(city)}
      </span>
    `;
  }

  function renderPodiumMeta(item) {
    return `
      <div class="leaderboard-podium-meta">
        ${renderTierBadge(item)}
        <span>${formatCuts(item.total_cuts)}</span>
        <span>${formatRating(item.average_rating || 0)} / 5</span>
      </div>
    `;
  }

  function getProviderHref(item, fallbackRank) {
    const rawId = item?.user_id ?? (item?.is_demo ? `demo-${fallbackRank}` : "");
    return `/providers/${encodeURIComponent(String(rawId))}`;
  }

  function renderPodiumCard(item, position) {
    const rank = Number(item.leaderboard_rank || position);
    const rankLabel = String(rank).padStart(2, "0");

    return `
      <a
        href="${getProviderHref(item, rank)}"
        class="leaderboard-podium-card leaderboard-podium-card-${position}"
        aria-label="#${escapeHtml(rankLabel)} ${escapeHtml(item.name)}"
      >
        <span class="leaderboard-rank-badge">#${escapeHtml(rankLabel)}</span>
        <div class="leaderboard-podium-card-copy">
          <span class="leaderboard-card-name">${escapeHtml(item.name)}</span>
          ${renderCity(item.city, "leaderboard-card-city")}
          ${renderPodiumMeta(item)}
        </div>
      </a>
    `;
  }

  function renderLeaderboardRow(item, index) {
    const rank = Number(item.leaderboard_rank || index + 4);
    const rankLabel = String(rank).padStart(2, "0");

    return `
      <a
        href="${getProviderHref(item, rank)}"
        class="leaderboard-row"
        aria-label="#${escapeHtml(rankLabel)} ${escapeHtml(item.name)}"
      >
        <div class="leaderboard-row-main">
          <span class="leaderboard-row-rank">#${escapeHtml(rankLabel)}</span>
          <span class="leaderboard-row-icon" aria-hidden="true">✂</span>
          <div class="leaderboard-row-copy">
            <span class="leaderboard-row-name">${escapeHtml(item.name)}</span>
            ${renderCity(item.city, "leaderboard-row-city")}
          </div>
        </div>
        ${renderTierBadge(item, "leaderboard-row-tier")}
      </a>
    `;
  }

  function renderLeaderboardPanel(leaders) {
    const podium = leaders.slice(0, 3);
    const rest = leaders.slice(3);

    return `
      <section class="leaderboard-panel" aria-label="Leaderboard barberů">
        <div class="leaderboard-spotlight" aria-hidden="true"></div>
        <div class="leaderboard-podium-stage">
          <div class="leaderboard-podium-grid">
            ${podium[0] ? `<div class="leaderboard-podium-slot leaderboard-podium-slot-center">${renderPodiumCard(podium[0], 1)}</div>` : ""}
            ${podium[1] ? `<div class="leaderboard-podium-slot leaderboard-podium-slot-left">${renderPodiumCard(podium[1], 2)}</div>` : ""}
            ${podium[2] ? `<div class="leaderboard-podium-slot leaderboard-podium-slot-right">${renderPodiumCard(podium[2], 3)}</div>` : ""}
          </div>
          <div class="leaderboard-podium-base" aria-hidden="true">
            <img
              class="leaderboard-pyramid-image"
              src="/images/leaderboard_pyramid_true_transparent.png"
              alt=""
            />
          </div>
        </div>
        ${
          rest.length
            ? `<section class="leaderboard-ranking" aria-label="Další pořadí">
                <div class="leaderboard-ranking-divider">
                  <span></span>
                  <strong>Další pořadí</strong>
                  <span></span>
                </div>
                <div class="leaderboard-ranking-list">
                  ${rest.map((item, index) => renderLeaderboardRow(item, index)).join("")}
                </div>
              </section>`
            : ""
        }
      </section>
    `;
  }

  function dismissCover() {
    document.body.style.opacity = "1";
  }

  async function initLeaderboard() {
    const list = document.getElementById("leaderboard-list");

    if (!list) {
      dismissCover();
      return;
    }

    try {
      const data = await requestJson("/api/leaderboard");
      const leaders = fillWithDemoLeaders(data.leaders || []);
      list.innerHTML = renderLeaderboardPanel(leaders);
      const kingCuts = document.getElementById("leaderboard-king-cuts");
      if (kingCuts && leaders[0]) {
        kingCuts.textContent = `${formatCuts(leaders[0].total_cuts)} celkem`;
      }
      dismissCover();
    } catch (error) {
      list.innerHTML = createEmptyState(error.message);
      dismissCover();
    }
  }

  async function init() {
    await syncNavigation();
    await initLeaderboard();
  }

  init();
})();
