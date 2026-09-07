// Zóna se musí přibít dřív, než se sáhne na Date kdekoli v aplikaci.
const { APP_TIME_ZONE } = require("../config/timezone");
const { Pool } = require("pg");
const dotenv = require("dotenv");

dotenv.config();

const connectionString =
  process.env.DATABASE_URL || "postgres://postgres:postgres@localhost:5432/marketplace";

const pool = new Pool({
  connectionString,
  // Zónu vynucujeme na každém spojení, ne na serveru — aplikace se pak chová stejně
  // na lokálním Dockeru i na cizí hostované databázi. Řídí, jak Postgres vyloží
  // časový údaj bez zóny (např. "2026-09-14 09:00") a jak ho vrací zpátky.
  options: `-c timezone=${APP_TIME_ZONE}`
});

module.exports = {
  pool
};
