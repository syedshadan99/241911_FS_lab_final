import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  Req,
  Res,
  UseGuards,
  BadRequestException,
} from "@nestjs/common";
import { Request, Response } from "express";
import { Session, validateId } from "./auth";
import { Command, Preview } from "./dto";
import { Ledger } from "../store";
import { mission, advise, reconstruct } from "../ocean";
import { view } from "../dive";
import { release } from "../config";
import { comparePlans } from "./preview";
function at(v?: string) {
  if (v === undefined) return;
  if (
    typeof v !== "string" ||
    !/^\d+$/.test(v) ||
    !Number.isSafeInteger(Number(v))
  )
    throw new BadRequestException("Invalid version");
  return Number(v);
}
@Controller("api")
@UseGuards(Session)
export class ConsoleApi {
  constructor(private readonly ledger: Ledger) {}
  @Get("mission") async manifest(@Query("dive") id?: string) {
    return id === undefined
      ? mission
      : (await this.ledger.context(validateId(id))).manifest;
  }
  @Get("dive/:id") state(@Param("id") id: string, @Query("at") v?: string) {
    return this.ledger.read(id, at(v));
  }
  @Get("dive/:id/advice") async advice(
    @Param("id") id: string,
    @Query("at") v?: string,
  ) {
    const { state, manifest } = await this.ledger.context(id, at(v));
    return advise(state, manifest);
  }
  @Get("dive/:id/analysis") async analysis(
    @Param("id") id: string,
    @Query("at") v?: string,
    @Query("omit") omit?: string,
  ) {
    const { state, manifest } = await this.ledger.context(id, at(v));
    if (omit && !manifest.packets.some((p) => p.id === omit))
      throw new BadRequestException("Unknown packet");
    return reconstruct(
      state.copies.Ice.filter((p) => p !== omit),
      manifest,
    );
  }
  @Get("dive/:id/events") async events(
    @Param("id") id: string,
    @Query("at") v?: string,
  ) {
    const n = at(v);
    if (n !== undefined) await this.ledger.context(id, n);
    return this.ledger.events(id, n);
  }
  @Get("dive/:id/export") async export(
    @Param("id") id: string,
    @Query("at") v?: string,
  ) {
    const { manifest, state, opening } = await this.ledger.context(id, at(v));
    const events = await this.ledger.events(id, state.version);
    return {
      dive: id,
      release: events.at(-1)?.release ?? release,
      manifest,
      opening,
      events,
      state: view(state, manifest),
    };
  }
  @Post("dive/:id/preview") async preview(
    @Param("id") id: string,
    @Body() input: Preview,
  ) {
    const { manifest, state } = await this.ledger.context(id, input.at);
    return comparePlans(state, manifest, input);
  }
  @Post("dive/:id") async command(
    @Param("id") id: string,
    @Body() c: Command,
    @Req() req: Request & { actor: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const { response, replayed } = await this.ledger.apply(
      id,
      c,
      req.actor,
      res.locals.requestId,
    );
    res.locals.decision = {
      dive: id,
      version: response.version,
      action: c.action,
      actor: req.actor,
      replayed,
    };
    return response;
  }
}
