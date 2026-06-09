const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");

function loadEnv() {
  const envPath = path.join(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) return {};
  return Object.fromEntries(
    fs
      .readFileSync(envPath, "utf8")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("#"))
      .map((line) => {
        const separator = line.indexOf("=");
        return [line.slice(0, separator), line.slice(separator + 1)];
      }),
  );
}

async function main() {
  const migrationPath = process.argv[2];
  if (!migrationPath) throw new Error("Usage: node scripts/apply-migration.js <sql-file>");

  const env = loadEnv();
  const sql = fs.readFileSync(path.resolve(migrationPath), "utf8");
  const connection = await mysql.createConnection({
    host: env.MYSQL_HOST || "localhost",
    port: Number(env.MYSQL_PORT || 3306),
    user: env.MYSQL_USER || "root",
    password: env.MYSQL_PASSWORD || "",
    database: env.MYSQL_DATABASE || "stitch_atelier",
    multipleStatements: true,
  });

  await connection.query(sql);
  await connection.end();
  console.log(`Applied ${migrationPath}`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
