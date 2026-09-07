// Aplikace je jednozónová — všechny časy zadané uživatelem i zobrazené zpátky jsou
// pražské. Zóna se musí přibít dřív, než kdokoli sáhne na Date, jinak by se výsledek
// lišil podle nastavení stroje, na kterém server běží.
const APP_TIME_ZONE = "Europe/Prague";

function applyAppTimeZone() {
  if (process.env.TZ !== APP_TIME_ZONE) {
    process.env.TZ = APP_TIME_ZONE;
  }

  return APP_TIME_ZONE;
}

applyAppTimeZone();

module.exports = {
  APP_TIME_ZONE,
  applyAppTimeZone
};
