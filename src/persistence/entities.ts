import {
  Column,
  Entity,
  PrimaryColumn,
  Index,
  PrimaryGeneratedColumn,
} from "typeorm";
import type { Mission, State } from "../domain/types";
import type { Command } from "../http/dto";
@Entity()
export class Dive {
  @PrimaryColumn() id!: string;
  @Column("simple-json") state!: State;
  @Column("simple-json") manifest!: Mission;
  @Column("simple-json") opening!: State;
  @Column() version!: number;
  @Column() generation!: string;
}
@Entity()
@Index(["dive", "version"], { unique: true })
@Index(["dive", "key"], { unique: true })
export class Decision {
  @PrimaryGeneratedColumn() seq!: number;
  @Column() dive!: string;
  @Column() version!: number;
  @Column() actor!: string;
  @Column() key!: string;
  @Column("simple-json") command!: Command;
  @Column("simple-json") snapshot!: State;
  @Column() at!: string;
  @Column() manifestId!: string;
  @Column() modelId!: string;
  @Column() requestId!: string;
  @Column() release!: string;
  @Column("simple-json", { select: false }) response!: ReturnType<
    typeof import("../dive").view
  >;
}
