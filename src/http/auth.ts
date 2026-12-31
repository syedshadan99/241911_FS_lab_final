import {
  Controller,
  Post,
  Body,
  Injectable,
  ExecutionContext,
  UnauthorizedException,
  BadRequestException,
} from "@nestjs/common";
import { randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import { hashSync, compare } from "bcryptjs";
import { roles, Login } from "./dto";
const shared = process.env.JWT_SECRET;
if (process.env.DATABASE_URL && (!shared || shared.length < 32))
  throw Error("Set a shared signing key");
const secret = shared || randomBytes(48).toString("hex");
const auth = { issuer: "nereid", audience: "console" };
const credentials = new Map(
  roles.map((role) => {
    const pass = process.env[role.toUpperCase() + "_PASSWORD"];
    if (
      (process.env.DATABASE_URL && !pass) ||
      (pass && (pass.length < 8 || Buffer.byteLength(pass) > 72))
    )
      throw Error("Configure role passwords (8 characters to 72 bytes)");
    return [role, hashSync(pass || role + "-local", 10)];
  }),
);
export function validateId(id: string) {
  if (typeof id !== "string" || !/^[a-z0-9-]{1,40}$/.test(id))
    throw new BadRequestException("Invalid dive");
  return id;
}
@Controller()
export class Auth {
  @Post("login") async login(@Body() input: Login) {
    if (
      Buffer.byteLength(input.password) > 72 ||
      !(await compare(input.password, credentials.get(input.name)!))
    )
      throw new UnauthorizedException("Incorrect credentials");
    return {
      role: input.name,
      token: jwt.sign({}, secret, {
        ...auth,
        subject: input.name,
        expiresIn: "45m",
      }),
    };
  }
}
@Injectable()
export class Session {
  canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest();
    try {
      const token = /^Bearer ([^ ]+)$/.exec(
        req.headers.authorization || "",
      )?.[1];
      if (!token) throw Error();
      const payload = jwt.verify(token, secret, {
        ...auth,
        algorithms: ["HS256"],
      });
      if (
        typeof payload === "string" ||
        !payload.sub ||
        !roles.includes(payload.sub)
      )
        throw Error();
      req.actor = payload.sub;
    } catch (e) {
      throw new UnauthorizedException(
        e instanceof jwt.TokenExpiredError
          ? "Session expired. Sign in again."
          : "Sign in required",
      );
    }
    if (req.params.id !== undefined) validateId(req.params.id);
    return true;
  }
}
