import { DataSource } from "typeorm";
import { Dive, Decision } from "./entities";
import { Starter1700000000001, Freeze1700000000002 } from "./migrations";
const url = process.env.DATABASE_URL;
const entities = [Dive, Decision];
export const db = new DataSource(
  url
    ? {
        type: "postgres",
        url,
        entities,
        synchronize: false,
        connectTimeoutMS: 3000,
        migrations: [Starter1700000000001, Freeze1700000000002],
      }
    : {
        type: "sqljs",
        location: process.env.DB_FILE || "nereid.sqlite",
        autoSave: true,
        entities,
        synchronize: true,
      },
);
export const network = !!url;
