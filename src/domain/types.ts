export type Link = {
  id: string;
  sender: string;
  receiver: string;
  cost: number;
  noise: number;
  turbulence: number;
  range: number;
  p: number;
};
export type Packet = {
  id: string;
  source: string;
  value: number;
  peaks?: number[];
};
export type Mission = {
  name: string;
  energy: number;
  speed: number;
  clocks: Record<string, number[]>;
  nodes: Record<string, number[]>;
  grid: number[];
  delays: number[];
  tolerance: number;
  packets: Packet[];
  windows: Link[];
  sets: { id: string; requires: string[]; bonus: number }[];
  model: any;
  manifestId: string;
};
export type Position = {
  step: number;
  energy: number;
  copies: Record<string, string[]>;
};
export type State = Position & {
  version: number;
  phase: string;
  pending: string;
  receipts: { window: string; packet: string; result: string }[];
};
