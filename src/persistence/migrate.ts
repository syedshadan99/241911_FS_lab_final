import "reflect-metadata";
import { db, network } from "./database";
async function migrate() {
  if (!network) throw new Error("Set DATABASE_URL for PostgreSQL migration");
  await db.initialize();
  try {
    console.log(
      "Applied",
      (await db.runMigrations({ transaction: "all" })).map((m) => m.name),
    );
  } finally {
    await db.destroy();
  }
}
void migrate();
