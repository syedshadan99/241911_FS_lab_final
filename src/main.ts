import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { Module, ValidationPipe } from "@nestjs/common";
import { static as files } from "express";
import { db, network } from "./persistence/database";
import { connectCache } from "./persistence/cache";
import { Ledger } from "./store";
import { Session, Auth } from "./http/auth";
import { Public, Errors, trace } from "./http/telemetry";
import { ConsoleApi } from "./http/api";
@Module({
  controllers: [Public, Auth, ConsoleApi],
  providers: [Session, Ledger],
})
class App {}
async function main() {
  await db.initialize();
  if (network && (await db.showMigrations()))
    throw Error("Run npm run migrate before starting the network service");
  connectCache();
  const app = await NestFactory.create(App);
  app.use(trace);
  app.useGlobalFilters(new Errors());
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );
  app.use(files("public"));
  await app.listen(
    Number(process.env.PORT || 3000),
    process.env.HOST || "127.0.0.1",
  );
}
void main();
