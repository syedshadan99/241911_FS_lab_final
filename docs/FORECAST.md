# Link reliability

Run `npm run build`, `npm run train`, `npm run evaluate`, then `node --test tests/forecast.test.cjs` at the repository root. The last two commands check the saved model against a fresh fit. Restart the API for new dives after retraining. See [the evaluation output](evidence/forecast.json) for full precision, including calibration by distance.

## How the forecast was chosen

The 1,920 archive entries come from 120 batches. All 16 readings in a batch stay together. Batches 1–75 supply 1,200 fitting rows. Batches 76–90 supply 240 development rows. The method with the lowest development mean squared probability error wins. Each method then gets a fresh fit on batches 1–90. The final 480 rows from 91–120 evaluate the fixed methods. Flipping all final labels in a test leaves the saved model unchanged.

Only noise, turbulence and link range are available to the predictors. Range is in hundreds of metres and describes a communications window. The earlier acoustic event uses a separate coordinate system. Neither actual receipt nor dive progress is a forecast input.

| Method | Development Brier | Final n | Observed | Mean forecast | Final Brier |
|---|---:|---:|---:|---:|---:|
| Fitting success rate | 0.239150 | 480 | 0.670833 | 0.647917 | 0.221341 |
| **Logistic regression** | **0.189505** | 480 | 0.670833 | 0.639889 | **0.163696** |
| Smoothed table | 0.195856 | 480 | 0.670833 | 0.658256 | 0.173241 |

The table partitions each scaled input into four equal intervals. Each cell adds eight observations at the global fitting rate. Empty cells use that rate. Logistic regression instead shares three additive log-odds slopes across all conditions. A rare combination still gets a smooth forecast using evidence from other links, but an interaction such as turbulence having a stronger effect at long range could make this estimate unreliable. Reconsider the model if additional grouped development data show a systematic interaction or persistent miscalibration. Only the relay operator determines a real outcome.

## Calibration

Each interval includes its lower endpoint. The final interval includes 1. Each entry below gives count / mean probability / observed success fraction. A dash marks an empty interval.

| Interval | Constant | Logistic | Table |
|---|---|---|---|
| [0, 0.2) | — | 31 / 0.127 / 0.129 | 17 / 0.187 / 0.118 |
| [0.2, 0.4) | — | 75 / 0.301 / 0.400 | 37 / 0.335 / 0.297 |
| [0.4, 0.6) | — | 89 / 0.504 / 0.528 | 123 / 0.527 / 0.496 |
| [0.6, 0.8) | 480 / 0.648 / 0.671 | 113 / 0.712 / 0.761 | 157 / 0.699 / 0.720 |
| [0.8, 1] | — | 172 / 0.903 / 0.901 | 146 / 0.862 / 0.925 |

The predeclared boundary in `doc/PROJECT_CONTEXT.md` puts links through 13 units in the short group. Brier is the mean of (forecast − receipt)². Lower scores indicate smaller squared errors.

| Group | n | Observed | Logistic mean | Logistic Brier | Constant Brier | Table Brier |
|---|---:|---:|---:|---:|---:|---:|
| Short, ≤13 | 252 | 0.7738 | 0.7479 | 0.1370 | 0.1909 | 0.1427 |
| Long, >13 | 228 | 0.5570 | 0.5205 | 0.1932 | 0.2550 | 0.2070 |

Logistic forecasts understate average success by 2.6 percentage points on short links and 3.6 on long ones. Long links have higher error, but outcomes closer to a 50/50 split can be intrinsically less predictable. Only 30 batches contribute, and readings in one batch may be dependent. These descriptive differences cannot establish that distance causes a calibration failure.

## Reproduction and service check

Version `logit-260244f05e99` uses the starter's 160 passes in archive order, zero initial weights and a step of 0.025 per example. No random seed is needed. `data/model.json` contains the hash of JSON-serialised fitting and development rows, coefficients, feature order, divisors, method comparison and version. Its `brier` is explicitly labelled as the development selection score. The complete archive hash and final scores are in the evaluation output.

For Janus W1 use noise 15, turbulence 10 and range 6. With the stored intercept and three slopes, compute `z = w[0] + w[1] * 15/100 + w[2] * 10/100 + w[3] * 6/25`. The independent probability `1/(1+exp(-z))` is **0.9728336171103893**. Compare the evaluation's `example.p` with `windows[0].p` from an authenticated `GET /api/mission` in Janus. The original service used range/20 and gave 0.968260353320747. Training and serving now share the feature transform. The test recomputes the equation independently for both manifests and all 480 final rows. Absolute tolerance 1e-12 allows floating-point operation ordering while easily detecting the original scale mismatch.
