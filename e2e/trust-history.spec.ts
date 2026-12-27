import { expect, test } from "./fixtures";
import { approveWorker, db, register, signedIn, userDoc } from "./helpers";

/** The chart of the trust score on the worker's dashboard (roadmap 3.4). */
test("a worker sees how their score moved, reads a day with the keyboard, and gets the same as a table", async ({ browser, request }) => {
  const user = await register(request, "worker", "trust");
  await approveWorker(user.email);
  const w = await signedIn(browser, user);
  await w.page.goto("/worker/dashboard");
  const card = w.page.getByRole("region", { name: "Your level" });
  await expect(card.getByText("A chart of your score appears here from your second day.")).toBeVisible();

  const day = 86_400_000;
  const past = [20, 30, 45, 62].map((score, i) => ({ score, level: score >= 60 ? 2 : score >= 35 ? 1 : 0, at: new Date(Date.now() - (8 - i * 2) * day) }));
  const id = (await userDoc(user.email))!._id;
  await (await db()).collection("users").updateOne({ _id: id }, { $push: { trustHistory: { $each: past, $position: 0 } } as never });
  await w.page.reload();

  const chart = card.getByTestId("trust-history");
  const plot = chart.getByRole("img", { name: /Your score over time/ });
  await plot.focus();
  await w.page.keyboard.press("ArrowLeft"); // the newest day
  await w.page.keyboard.press("ArrowLeft");
  await expect(chart.getByRole("status")).toContainText("62 · Skilled");
  await plot.hover({ position: { x: 2, y: 40 } });
  await expect(chart.getByRole("status")).toContainText("20 · New");

  await chart.getByText("Show as a table").click();
  await expect(chart.getByRole("row")).toHaveCount(6); // the head, four earlier days and today
  await expect(chart.getByRole("row").last()).toContainText("20");
  await w.context.close();
});
