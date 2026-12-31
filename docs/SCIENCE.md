# What reached Ice

Run `node scripts/science.cjs` to enumerate the two supplied recordings independently, assuming all three packets reached Ice. With six peaks at each receiver and three emissions, each of 100 point–delay candidates has 20 × 20 possible ordered assignments. After building, run `node --test tests/acoustics.test.cjs` to check the service calculation against all 40,000 assignments per site. The comparison requires identical locations, delays and peak numbers. Residuals and RMS must agree within 0.000000001 ms to allow for floating-point arithmetic.

## The apparent reversal

Each recorder runs at a constant rate between its two anchors. Convert a local reading `r` to mission milliseconds with `20000 × (r − a) / (b − a)`. Kite's 11,820 ms becomes 10,000.000 ms using anchors 1,800 and 21,840. Bell's 8,154 ms becomes 11,488.465 ms using −3,300 and 16,640. Bell peak 2 thus arrived 1,488.465 ms **after** the first emission. It survives the Janus fit with a +0.142 ms residual. Only the displayed numbers are rounded.

## Findings from the supplied rehearsals

In the Drift sequence, pilot sends B at v6 and relay confirms it at v7. Ice has only B. **Insufficient** permits reporting Bell's peaks but no joint path or delay. M remains at Moth and can reach Ice in W5. TX is at Kite and Bell after the W1 relay. Direct opportunities include W4 from Kite and W6 from Bell.

M arrives via W5 at v11 and TX via W6 at v13. The W6 copy came through the W1 send at v2 and receipt at v3. From v13 through publication, **Delayed** is the only supported class. Omitting TX in a preview leaves Bell and Moth readings without emission times. The verdict becomes Insufficient and the measured publication is unchanged.

Passage delivers TX, B and M by v9. Both zero and positive delay fit Mirror Basin. The verdict remains **Ambiguous** at publication, even though the zero-delay fit ranks first.

| Site | Point in metres | Delay in ms | Bell peaks | Moth peaks | RMS in ms |
|---|---|---:|---|---|---:|
| Janus | (900, 600) | 320 | 2, 3, 5 | 2, 3, 5 | 1.928001 |
| Mirror | (300, 900) | 0 | 1, 3, 5 | 1, 2, 5 | 0.313836 |
| Mirror | (600, 600) | 480 | 2, 4, 6 | 3, 4, 6 | 0.390968 |

Peak indices start at one. A residual is corrected observation minus predicted arrival, in milliseconds.

| Site and delay | Bell residuals | Moth residuals |
|---|---|---|
| Janus 320 | +0.142, +2.149, −0.361 | −0.268, +3.915, −1.463 |
| Mirror 0 | +0.461, −0.541, −0.042 | +0.040, +0.239, −0.158 |
| Mirror 480 | +0.465, −0.537, −0.038 | +0.183, −0.614, −0.016 |

Janus has a single feasible grid point. Mirror spans x from 300 to 600 m and y from 600 to 900 m, with only the two listed pairs admissible. These are grid bounds. Off-grid positions, clock drift beyond the assumed linear model, and sound-speed errors could change them.

## Why the calculation works

For each shared point and delay, predicted time equals the corrected emission plus the delay plus the path from Kite to the point and on to the receiver divided by sound speed, converted to milliseconds. Each absolute residual must be at most 12 ms for these manifests. With all three recordings but no surviving candidate, the result is **Unresolved**. Zero-delay survivors alone give **Reflection**.

The sum of squared errors separates by receiver once the point and delay are fixed. Each receiver independently keeps the least costly ordered assignment for the first zero, one, two or three emissions while scanning peaks. Updating longer assignments first prevents peak reuse. Equal costs prefer earlier peak numbers. This assumption would need review if future data included cross-recorder matching constraints. Candidates rank by RMS across six residuals, then delay, x and y.

The starter rounded Bell's corrected time to 11,488 ms and called Mirror Reflection despite two survivors. At the baseline tag, build and run `node -e "process.env.SCENARIO='mirror';const o=require('./dist/ocean');console.log(o.calibrate('Bell',8154),o.reconstruct(['TX','B','M']))"`. The release keeps full precision and classifies the whole admissible set. Regression cases also show why one 13 ms miss excludes a candidate with five perfect matches, and why one peak cannot be counted three times.

## Predictions and limits

For Janus, define the closest rejected candidate as the one needing the smallest increase in per-peak tolerance, with delay, x and y as tie breakers. At (1,200, 900) m and zero delay, even its best worst-case match needs 112.037 ms. Bell peak 5 at 12,587.763 ms misses the predicted 12,699.800 ms by −112.037 ms.

For Mirror, a new synchronized receiver at (300, 900) m maximizes arrival separation among unoccupied grid sites. The two explanations predict the following mission times.

| Delay | Pulse 1 in ms | Pulse 2 in ms | Pulse 3 in ms |
|---:|---:|---:|---:|
| 0 ms | 10,632.456 | 11,032.655 | 11,732.256 |
| 480 ms | 11,328.528 | 11,728.728 | 12,428.329 |

The predicted 696.073 ms difference for each pulse exceeds two 12 ms tolerance bands. This site coincides with one proposed reflection point. A field team would need to check access and whether the receiver disturbed that path. These predictions supply no extra evidence for either verdict.

A positive delay cannot establish life or intelligence. A shared processing latency in the receiving instruments could mimic a pause. Repeat the experiment with a calibrated, independently timed receiver and a known direct pulse to measure latency. A comparable delay on the direct pulse would support the instrumental explanation.
