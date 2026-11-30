import { config } from "dotenv";
import { Pool } from "pg";

config({ path: [".env.local", ".env"], quiet: true });

async function main() {
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not set. Copy .env.example to .env.local or configure Supabase.",
    );
  }

  const pool = new Pool({ connectionString });

  try {
    await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");

    const { rows } = await pool.query<{
      database: string;
      user: string;
      version: string;
    }>(
      "SELECT current_database() AS database, current_user AS user, postgis_version() AS version;",
    );

    console.log(
      `PostGIS ${rows[0].version} enabled on ${rows[0].database} as ${rows[0].user}.`,
    );
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
