const { test, expect } = require("@playwright/test");
const { readFileSync } = require("node:fs");
const name = () => "ui-" + Date.now();
const roleButton = (p, label) =>
  p.getByRole("button", { name: label, exact: true });
async function sign(p, role, id, tab = "network") {
  await p.goto("/#/dive/" + id + "/" + tab);
  await roleButton(p, role).click();
  await p
    .getByLabel("Password")
    .fill(process.env[role.toUpperCase() + "_PASSWORD"] || role + "-local");
  await p.getByLabel("Password").press("Enter");
  await expect(
    p.getByRole("heading", { name: "The Janus Trench" }),
  ).toBeVisible();
}
const version = (p, n) =>
  expect(p.locator(".status")).toHaveText("Live · v" + n);
const fits = async (p) =>
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);
async function snap(p, file) {
  if (process.env.CAPTURE)
    await p.screenshot({
      path: "docs/evidence/" + file + ".png",
      fullPage: true,
    });
}
test("three separate sessions publish Drift and trace a finding at desktop and phone widths", async ({
  browser,
  baseURL,
}) => {
  const id = process.env.HEARING_DIVE || name();
  const pages = {};
  for (const role of ["pilot", "relay", "scientist"]) {
    const context = await browser.newContext({
      baseURL,
      viewport:
        role === "relay"
          ? { width: 390, height: 844 }
          : { width: 1366, height: 900 },
    });
    pages[role] = await context.newPage();
    await sign(pages[role], role, id);
  }
  const { pilot, relay, scientist } = pages;
  try {
    let n = 0;
    for (const {
      action,
      packet,
      outcome,
    } of require("../../data/drift.json")) {
      const p =
        action === "resolve" ? relay : action === "publish" ? scientist : pilot;
      if (n > 2) await p.reload();
      await version(p, n);
      if (n === 1) {
        await expect(p.getByText("Send TX", { exact: true })).toBeVisible();
        await snap(p, "desk");
        await fits(p);
      }
      if (n === 2) {
        await expect(
          p.getByText("Pending receipt", { exact: true }),
        ).toBeVisible();
        await snap(p, "phone");
        await fits(p);
      }
      if (packet)
        await p
          .locator(".choices button")
          .filter({ hasText: new RegExp("^" + packet + "\\s") })
          .click();
      const label = {
        launch: "Launch dive",
        send: "Send " + packet,
        resolve: "Report " + outcome,
        wait: "Wait",
        publish: "Publish finding",
      }[action];
      await roleButton(p, label).click();
      await version(p, ++n);
    }
    await scientist.getByRole("link", { name: "Signal room" }).click();
    await expect(
      scientist.getByRole("heading", { name: "Delayed" }),
    ).toBeVisible();
    await expect(scientist.getByText("Pilot send v12")).toBeVisible();
    await snap(scientist, "published");
    await scientist
      .getByRole("combobox", { name: "Evidence" })
      .selectOption("M");
    await expect(
      scientist.getByRole("heading", { name: "Insufficient" }),
    ).toBeVisible();
    const download = scientist.waitForEvent("download");
    await roleButton(scientist, "Export evidence").click();
    const data = JSON.parse(readFileSync(await (await download).path()));
    expect([
      data.events.length,
      data.state.score.total,
      data.state.science.verdict,
    ]).toEqual([20, 107, "Delayed"]);
    await scientist.goto("/#/dive/" + id + "/signal?v=7");
    await expect(
      scientist.getByRole("heading", { name: "Insufficient" }),
    ).toBeVisible();
    await pilot.goto("/#/dive/" + id + "/signal?v=7");
    await expect(pilot.locator(".sig-verdict")).toHaveText(
      await scientist.locator(".sig-verdict").innerText(),
      { useInnerText: true },
    );
    await expect(pilot.locator(".stats")).toHaveText(
      await scientist.locator(".stats").innerText(),
      { useInnerText: true },
    );
    await expect(pilot.locator(".sig-pulses")).toHaveText(
      await scientist.locator(".sig-pulses").innerText(),
      { useInnerText: true },
    );
    console.log("Hearing", id, "v7 and v20", data.release);
  } finally {
    for (const p of Object.values(pages)) await p.context().close();
  }
});
test("keyboard launch, decision tree, preview, version link and live recovery", async ({
  page: p,
}) => {
  await sign(p, "pilot", name());
  const launch = roleButton(p, "Launch dive");
  await launch.focus();
  await p.keyboard.press("Enter");
  await version(p, 1);
  await roleButton(p, "Inspect WAIT").click();
  await expect(p.locator(".tree")).toContainText("Continue");
  await p.getByText("Compare a scenario").click();
  await p.locator(".sandbox select").last().selectOption("W4");
  await p.locator(".sandbox input").fill("1");
  await roleButton(p, "Preview").click();
  await expect(p.locator(".result")).toContainText("WAIT");
  await roleButton(p, "Wait").click();
  await version(p, 2);
  await p.getByRole("link", { name: "Black box" }).click();
  await p.getByRole("link", { name: /v1 · launch/ }).click();
  await p.getByRole("link", { name: "Contacts" }).click();
  await expect(p.locator(".historical")).toHaveText("Historical · v1");
  await expect(roleButton(p, "Wait")).toHaveCount(0);
  await p.getByText("Return to live").click();
  await version(p, 2);
});
test("lost send response survives reload and same-key retry", async ({
  page: p,
}) => {
  const id = name();
  await sign(p, "pilot", id);
  await roleButton(p, "Launch dive").click();
  await version(p, 1);
  const deliveries = [];
  await p.route("**/api/dive/" + id, async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    deliveries.push(route.request().postDataJSON());
    if (deliveries.length === 1) {
      const response = await route.fetch();
      await response.dispose();
      await route.abort("failed");
    } else await route.continue();
  });
  await p.locator(".choices button").first().click();
  await roleButton(p, "Send TX").click();
  await expect(roleButton(p, "Retry command")).toBeVisible();
  await p.reload();
  await roleButton(p, "Retry command").click();
  await expect(p.getByText("Accepted · send · v2")).toBeVisible();
  expect(deliveries.length).toBe(2);
  expect(deliveries[1]).toEqual(deliveries[0]);
  await version(p, 2);
  await expect(p.locator(".stats")).toContainText("16");
});
