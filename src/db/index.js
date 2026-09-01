const { Pool } = require("pg");
const dotenv = require("dotenv");

dotenv.config();

const connectionString =
  process.env.DATABASE_URL || "postgres://postgres:postgres@localhost:5432/marketplace";

const pool = new Pool({
  connectionString
});

module.exports = {
  pool
};
