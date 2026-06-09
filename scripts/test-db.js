const dotenv = require("dotenv");
const mysql = require("mysql2/promise");

dotenv.config();

async function main() {
  const connection = await mysql.createConnection({
    host: process.env.MYSQL_HOST || "127.0.0.1",
    port: Number(process.env.MYSQL_PORT || 3306),
    user: process.env.MYSQL_USER || "root",
    password: process.env.MYSQL_PASSWORD || "",
    database: process.env.MYSQL_DATABASE || "stitch_atelier",
  });
  const [rows] = await connection.query("SELECT DATABASE() AS db, CURRENT_USER() AS user");
  console.log(`Connected to MySQL as ${rows[0].user}, database ${rows[0].db}`);
  await connection.end();
}

main().catch((error) => {
  console.error(error.message || error.code || error);
  if (error.code) console.error(`code=${error.code}`);
  if (error.errno) console.error(`errno=${error.errno}`);
  if (error.sqlState) console.error(`sqlState=${error.sqlState}`);
  process.exit(1);
});
