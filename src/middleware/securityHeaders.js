// Základní bezpečnostní hlavičky bez další závislosti — to, co by nastavil helmet.
// CSP tu schválně není: HTML stránky mají inline <script> a tahají flatpickr z jsdelivr
// a leaflet z unpkg, takže smysluplná policy je samostatná práce.
function createSecurityHeadersMiddleware({ isProduction = false } = {}) {
  return function securityHeaders(req, res, next) {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("X-DNS-Prefetch-Control", "off");
    // Geolokaci používá „Použít moji polohu" ve vyhledávání, zbytek nepotřebujeme.
    res.setHeader("Permissions-Policy", "geolocation=(self), camera=(), microphone=(), payment=()");

    // HSTS jen přes HTTPS — na lokálním http by prohlížeči zablokoval přístup.
    if (isProduction) {
      res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }

    return next();
  };
}

module.exports = {
  createSecurityHeadersMiddleware
};
