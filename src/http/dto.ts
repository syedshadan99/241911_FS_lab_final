import {
  IsString,
  IsInt,
  IsIn,
  Length,
  Matches,
  Min,
  ValidateIf,
  IsObject,
  IsArray,
  ArrayUnique,
} from "class-validator";
import { BadRequestException, ForbiddenException } from "@nestjs/common";
export const roles = ["pilot", "relay", "scientist"];
export class Login {
  @IsIn(roles) name!: string;
  @IsString() @Length(8, 120) password!: string;
}
const present = (_: unknown, v: unknown) => v !== undefined;
export class Command {
  @Matches(/^[A-Za-z0-9_-]{1,80}$/) key!: string;
  @IsInt() @Min(0) version!: number;
  @IsIn(["launch", "send", "wait", "resolve", "publish"]) action!: string;
  @ValidateIf(present) @IsString() packet?: string;
  @ValidateIf(present) @IsIn(["received", "lost"]) outcome?: string;
}
export function authorize(c: Command, actor: string) {
  if (
    (c.action === "send") !== (c.packet !== undefined) ||
    c.packet === "" ||
    (c.action === "resolve") !== (c.outcome !== undefined)
  )
    throw new BadRequestException("Invalid fields for " + c.action);
  const role =
    c.action === "resolve"
      ? "relay"
      : c.action === "publish"
        ? "scientist"
        : "pilot";
  if (role !== actor)
    throw new ForbiddenException("Requires the " + role + " console");
}
export class Preview {
  @ValidateIf(present) @IsInt() @Min(0) at?: number;
  @ValidateIf(present) @IsIn(["constant", "selected"]) forecast?: string;
  @ValidateIf(present) @IsObject() probabilities?: Record<string, number>;
  @ValidateIf(present) @IsObject() bonuses?: Record<string, number>;
  @ValidateIf(present)
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  removeWindows?: string[];
}
