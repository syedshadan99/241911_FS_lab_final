type Readings = { noise: number; turbulence: number; range: number };
type Transform = { divisors: number[] };
type Forecast = Transform &
  (
    | { type: "constant"; constant: number }
    | { type: "logit"; w: number[] }
    | {
        type: "table";
        bins: number;
        table: Record<string, number>;
        constant: number;
      }
  );

export function features(s: Readings, { divisors }: Transform) {
  return [
    1,
    s.noise / divisors[0],
    s.turbulence / divisors[1],
    s.range / divisors[2],
  ];
}

export function cell(s: Readings, model: Transform & { bins: number }) {
  return features(s, model)
    .slice(1)
    .map((v) => Math.min(model.bins - 1, Math.floor(v * model.bins)))
    .join(",");
}

export function probability(s: Readings, model: Forecast): number {
  if (model.type === "constant") return model.constant;
  if (model.type === "table")
    return model.table[cell(s, model)] ?? model.constant;
  const z = features(s, model).reduce((sum, x, i) => sum + x * model.w[i], 0);
  return 1 / (1 + Math.exp(-z));
}
