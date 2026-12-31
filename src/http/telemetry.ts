import {
  Controller,
  Get,
  Header,
  Catch,
  ExceptionFilter,
  ArgumentsHost,
  HttpException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { STATUS_CODES } from "node:http";
import { Request, Response, NextFunction } from "express";
import { collectDefaultMetrics, register, Histogram } from "prom-client";
import { db } from "../persistence/database";
import { node, release } from "../config";
collectDefaultMetrics();
const latency = new Histogram({
  name: "nereid_http_seconds",
  help: "HTTP latency",
  labelNames: ["method", "status", "class"],
  buckets: [0.005, 0.02, 0.05, 0.1, 0.25, 0.5, 1, 2, 5],
});
export function trace(req: Request, res: Response, next: NextFunction) {
  const requestId = randomUUID(),
    stop = latency.startTimer();
  res.locals.requestId = requestId;
  res.set({
    "X-Request-Id": requestId,
    "X-Node": node,
    "X-Release": release,
    "Cache-Control": "no-store",
  });
  res.on("finish", () => {
    const status = res.statusCode;
    const method = ["GET", "POST", "HEAD", "OPTIONS"].includes(req.method)
      ? req.method
      : "OTHER";
    const seconds = stop({
      method,
      status: String(status),
      class: Math.floor(status / 100) + "xx",
    });
    console.log(
      JSON.stringify({
        time: new Date().toISOString(),
        requestId,
        node,
        release,
        method,
        path: req.path,
        status,
        seconds,
        ...res.locals.decision,
      }),
    );
  });
  next();
}
@Catch()
export class Errors implements ExceptionFilter {
  catch(error: any, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    const http = error instanceof HttpException;
    const unavailable =
      [
        "55P03",
        "ECONNREFUSED",
        "ECONNRESET",
        "ENOTFOUND",
        "57P01",
        "57P03",
        "EPIPE",
        "ETIMEDOUT",
      ].includes(error?.code) ||
      /connection terminated|connection timeout|timeout exceeded|connect ECONN/i.test(
        error?.message ?? "",
      );
    const status = http ? error.getStatus() : unavailable ? 503 : 500;
    const info = http ? error.getResponse() : undefined;
    const reason =
      typeof info === "string"
        ? info
        : (info as { message?: string | string[] } | undefined)?.message;
    const message =
      status === 503
        ? "Database unavailable or busy. Retry with the same key."
        : Array.isArray(reason)
          ? reason.join(", ")
          : reason || STATUS_CODES[status];
    const requestId = res.locals.requestId;
    if (status >= 500)
      console.error(
        JSON.stringify({
          node,
          requestId,
          status,
          code: error?.code,
          type: error?.name,
        }),
      );
    res.status(status).json({
      statusCode: status,
      error: STATUS_CODES[status],
      message,
      requestId,
    });
  }
}
@Controller()
export class Public {
  @Get("health") async health() {
    try {
      await db.query("SELECT 1");
    } catch {
      throw new ServiceUnavailableException();
    }
    return { ok: true, node, release };
  }
  @Get("metrics")
  @Header("Content-Type", "text/plain; version=0.0.4")
  metrics() {
    return register.metrics();
  }
}
