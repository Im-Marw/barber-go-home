// Integrační testy potřebují běžící Postgres. Bez něj padne celá sada na
// ECONNREFUSED a z výpisu není poznat proč — tenhle skript ho nastartuje
// a počká, než začne přijímat spojení.
const { execFileSync } = require("node:child_process");
const net = require("node:net");

const DEFAULT_URL = "postgres://postgres:postgres@localhost:5432/marketplace";
const READY_TIMEOUT_MS = 30_000;
const RETRY_DELAY_MS = 500;

function parseTarget() {
  try {
    const url = new URL(process.env.DATABASE_URL || DEFAULT_URL);
    return { host: url.hostname || "localhost", port: Number(url.port) || 5432 };
  } catch (_) {
    return { host: "localhost", port: 5432 };
  }
}

function canConnect({ host, port }) {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port });
    const finish = (result) => {
      socket.destroy();
      resolve(result);
    };

    socket.setTimeout(1000);
    socket.once("connect", () => finish(true));
    socket.once("error", () => finish(false));
    socket.once("timeout", () => finish(false));
  });
}

function startDatabaseContainer() {
  try {
    execFileSync("docker", ["compose", "up", "-d", "db"], { stdio: "ignore" });
    return true;
  } catch (_) {
    return false;
  }
}

async function main() {
  const target = parseTarget();

  if (await canConnect(target)) {
    return;
  }

  if (!startDatabaseContainer()) {
    console.error(
      `\nTesty potřebují Postgres na ${target.host}:${target.port}, ale nepodařilo se ho nastartovat.\n`
      + "Spusť ho ručně (`docker compose up -d db`), nebo nastav DATABASE_URL na jinou instanci.\n"
    );
    process.exit(1);
  }

  const deadline = Date.now() + READY_TIMEOUT_MS;

  while (Date.now() < deadline) {
    if (await canConnect(target)) {
      return;
    }

    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
  }

  console.error(
    `\nPostgres na ${target.host}:${target.port} nenaběhl do ${READY_TIMEOUT_MS / 1000} s.\n`
    + "Zkontroluj `docker compose logs db`.\n"
  );
  process.exit(1);
}

main();
