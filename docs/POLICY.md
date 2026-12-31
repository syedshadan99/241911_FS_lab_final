# The first relay and the value of waiting

Run `npm run build`, then `node scripts/oracle.cjs` for independent verification and `node scripts/policy.cjs` for all comparisons. The latter reads the two manifests and rehearsals offline. No preview writes to a dive. Figures below use model `logit-260244f05e99` and the original manifests.

## Recommendation

Send **TX to Bell** at W1. Its 97.283% link costs one unit. Delivery opens three later Bell-to-Ice chances and leaves an expected 99.526 points with WAIT next. Loss leaves 86.651 points with M next. Both branches have 16 energy, zero points at Ice, and the same next window. Only one has TX at Bell. A cache based on surface holdings alone would merge two different choices.

| Opening | TX | WAIT | LOG | Greedy policy | Optimal gain | Chance of Trace |
|---|---:|---:|---:|---:|---:|---:|
| Janus | 99.177 | 92.071 | 90.876 | 71.745 | 27.432 | 96.833% |
| Mirror | 40.968 | 31.007 | 31.007 | 39.610 | 1.358 | 38.664% |

The alternative in Mirror is WAIT because it saves one energy at equal value. LOG does nothing to unlock Trace. Even a successful TX relay there leaves little slack. The three required transfers to Ice cost exactly the seven remaining units.

At R3 in Passage, send M despite the 50.369% link. Its expected 42.924 beats MAP at 31.952 and WAIT at 27.363. This is Moth's last opportunity. Success leaves a 64.982 continuation and loss leaves 20.538. Either way the remaining two units buy only one Bell send, so wait at R4 for the better R5 link. At Janus W5 in Drift, the same M send is worth 85.237 against WAIT at 89.946. Moth still has W8 and W10, and waiting keeps three energy. Rehearsal actions exercise the service even when they differ from advice.

## Evidence available before each decision

Compare both models at each identical pre-command Drift state. At launch the constant 0.647917 forecast also chooses TX, by just 0.248 over WAIT. The first disagreement is W4 at v7. Only B is at Ice. The constant model selects LOG at 81.523. The fitted model selects WAIT at 94.387, narrowly above LOG at 94.137. The fitted W4 probability is 23.658%. Sending LOG risks three energy for a 107.661 success continuation or 89.946 on loss. The v8 journal entry shows a pending send. The v9 loss was unknown at v7. Evaluate the decision by the 0.250 expected gap at v7, regardless of which receipt later arrived.

At W6 in Drift, B and M are at Ice. TX can finish Trace. ICE could set up Terrain if MAP arrives at W8. TX yields 96.770 expected points, ICE 93.997 and WAIT 80.067. In a separate calculation with the Trace bonus reduced from 38 to zero, ICE leads TX by 63.830 to 62.031. This changes the incentive without changing any published score.

## Replanning one future contact

Each row changes one input in a fresh copy. Points and Trace probability are measured from launch. Action changes compare all preceding **Drift states** at fixed holdings and energy, even where a revised policy might have followed another path.

| Preview | W1 action | Expected points | Change | Chance of Trace | Earlier actions changed |
|---|---|---:|---:|---:|---|
| Original | TX | 99.177 | 0 | 96.833% | None |
| W4 at 90% | WAIT | 106.701 | +7.525 | 98.808% | W1 |
| W4 perfect | WAIT | 109.043 | +9.866 | 98.145% | W1 |
| W8 outage | TX | 81.970 | −17.207 | 90.044% | W2, W5, W7 |
| Remove W8 | TX | 81.970 | −17.207 | 90.044% | W2, W5, W7 |

A reliable W4 direct send reduces the value of staging TX at Bell immediately. Removing W8 instead makes Bell valuable as a backup route for Moth. After W1 succeeds, W2 changes from WAIT to M, worth 82.300 versus WAIT at 80.540. WAIT can pass a zero-probability link for free, explaining the identical optimal values after removal. Greedy can still waste energy there. The fitted model maximizes points, so increasing reliability need not maximize the chance of Trace under the revised policy.

## Calculation and checks

Each window has its own memo. A 24-bit mask records all four sets of six packet flags and the next five bits hold energy. Under the assumed conditional independence, past outcomes influence future transfers only through those sets, energy and the contact index. At each state evaluate WAIT and every feasible send, including both paid successor states. Only terminal holdings earn points. Mix the two continuations with weights q and 1−q. Compute Trace probability by the same recursion on a terminal indicator following the selected policy. This is exact enumeration with shared subproblems, so there is no simulation sampling error. Correlated link failures would require additional state.

Within 0.000001 of the numerical maximum choose lower cost then ASCII identifier. The greedy comparison takes highest catalogue value then ASCII identifier and waits only if forced. It follows its own policy after each outcome. During transit, condition on the accepted packet without paying again.

The independent oracle uses arrays, explicit copied successors and direct catalogue sums. It visited all 3,086 Mirror tree nodes and 7,100 nodes across twelve synthetic trees from seed 241911. Each node agreed on legal actions, chosen packet, branch recommendations and costs. Numerical differences were at most 1e−9, allowing floating-point evaluation order well below the policy tie threshold. Separate tests exercise the near-tie boundary.

One local Windows run on Node 26.3 measured the following. Time covers one planning call. Memory is process peak resident bytes through that call, including runtime and earlier allocations. The last input appends fresh W11 and W12 copies of W6 and W10 with 24 starting energy. This exercises the size limits without claiming the slowest possible topology.

| Input | Distinct states including leaves | Time in ms | Peak bytes |
|---|---:|---:|---:|
| Janus | 49,962 | 64.99 | 83,382,272 |
| Mirror | 421 | 0.61 | 83,542,016 |
| 12 windows, 6 packets | 107,866 | 70.46 | 116,187,136 |
