import type { Page } from "@playwright/test";
import sharp from "sharp";
import { expect, test } from "./fixtures";
import { approveWorker, createTask, db, register, signedIn, unique, userDoc } from "./helpers";
import { dhakaDateKey } from "../src/lib/dhaka-day";

/** A photo as a phone writes it: lying on its side, with the camera and the place it was taken in the hidden data. */
const photo = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: "#336699" } })
    .withExif({ IFD0: { Make: "PhoneMaker" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "23/1 48/1 0/1" } })
    .withMetadata({ orientation: 6 })
    .jpeg()
    .toBuffer();

const chosen = (buffer: Buffer, name = "Home of Rahim.jpg", mimeType = "image/jpeg") => ({ name, mimeType, buffer });

/** What the fake picture host of `run.ts` keeps under this address. */
async function stored(url: string): Promise<{ type: string; bytes: Buffer }> {
  const res = await fetch(`${process.env.E2E_PICTURES_URL}/_picture?url=${encodeURIComponent(url)}`);
  expect(res.status, `nothing is stored under ${url}`).toBe(200);
  return { type: res.headers.get("content-type")!, bytes: Buffer.from(await res.arrayBuffer()) };
}

/** The addresses of the fake host do not exist on the internet, so the browser gets the pictures through the test. */
async function showPictures(page: Page): Promise<void> {
  await page.route("https://pictures.e2e.test/**", async (route) => {
    const picture = await stored(route.request().url());
    await route.fulfill({ contentType: picture.type, body: picture.bytes });
  });
}

const picturesOf = (page: Page) => page.locator('img[src^="https://pictures.e2e.test/"]');

test("a photo alone is enough as proof, and it no longer tells where it was taken", async ({ browser, request }) => {
  const buyer = await register(request, "buyer");
  const worker = await register(request, "worker");
  await approveWorker(worker.email);
  const b = await signedIn(browser, buyer);
  const task = await createTask(b.page, { title: unique("Photo proof") });

  const w = await signedIn(browser, worker);
  const elsewhere: string[] = [];
  w.page.on("request", (r) => {
    if (r.method() === "POST" && new URL(r.url()).pathname.includes("upload")) elsewhere.push(new URL(r.url()).pathname);
  });
  // The upload is held back, to see what the form does meanwhile.
  let letGo = () => {};
  const held = new Promise<void>((resolve) => (letGo = resolve));
  await w.page.route("**/api/v1/uploads/imgbb", async (route) => {
    await held;
    await route.continue();
  });

  await w.page.goto(`/worker/tasks/${task._id}`);
  await w.page.getByLabel("Submission Details").fill("Done. The photo shows the finished work.");
  await w.page.locator("#submission-proof-image").setInputFiles(chosen(await photo(600, 300)));
  await expect(w.page.getByAltText("Proof preview")).toBeVisible();
  await expect(w.page.getByRole("button", { name: "Waiting for the picture…" })).toBeDisabled();
  letGo();
  await expect(w.page.getByText("Picture uploaded")).toBeVisible();
  await w.page.getByRole("button", { name: "Submit Work" }).click();
  await w.page.waitForURL(/\/worker\/submissions/);
  expect(elsewhere, "the browser sends pictures to our own server only").toEqual(["/api/v1/uploads/imgbb"]);

  const submission = await (await db()).collection("submissions").findOne({ taskTitle: task.title });
  expect(submission?.proofLinks).toEqual([]);
  expect(submission?.proofImageUrl).not.toContain("Rahim");
  const { bytes } = await stored(submission?.proofImageUrl);
  const { width, height, exif, orientation } = await sharp(bytes).metadata();
  expect({ width, height, exif, orientation }).toEqual({ width: 300, height: 600, exif: undefined, orientation: undefined });
  expect(bytes.includes("PhoneMaker")).toBe(false);

  await showPictures(b.page);
  await b.page.goto("/buyer/submissions");
  await b.page.getByRole("button", { name: "Review" }).first().click();
  await expect(picturesOf(b.page)).toHaveJSProperty("naturalWidth", 300);
  await w.context.close();
  await b.context.close();
});

test("a file that cannot be used is taken away again with the reason, and a removed picture is not sent", async ({ browser, request }) => {
  const buyer = await register(request, "buyer");
  const worker = await register(request, "worker");
  await approveWorker(worker.email);
  const b = await signedIn(browser, buyer);
  const task = await createTask(b.page, { title: unique("Wrong file") });
  await b.context.close();

  const { context, page } = await signedIn(browser, worker);
  await page.goto(`/worker/tasks/${task._id}`);
  await page.getByLabel("Submission Details").fill("Here is my work, please have a look.");
  const input = page.locator("#submission-proof-image");
  await input.setInputFiles(chosen(Buffer.from("just some text"), "proof.png", "image/png"));
  await expect(page.getByText("Only JPEG, PNG, GIF or WebP images are allowed.")).toBeVisible();
  await expect(page.getByAltText("Proof preview")).toHaveCount(0);
  await page.getByRole("button", { name: "Submit Work" }).click();
  await expect(page.getByText("Add a picture or a link as proof.")).toBeVisible();

  await input.setInputFiles(chosen(await photo(60, 30)));
  await expect(page.getByText("Picture uploaded")).toBeVisible();
  await expect(page.getByText("Add a picture or a link as proof.")).toHaveCount(0);
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await page.getByRole("button", { name: "Submit Work" }).click();
  await expect(page.getByText("Add a picture or a link as proof.")).toBeVisible();
  expect(await (await db()).collection("submissions").countDocuments({ taskTitle: task.title })).toBe(0);

  // A link instead of the picture is fine too.
  await page.getByLabel("Proof Links 1").fill("https://example.com/my-work");
  await page.getByRole("button", { name: "Submit Work" }).click();
  await page.waitForURL(/\/worker\/submissions/);
  await context.close();
});

test("a photo of 12 megapixels is made smaller in the browser and becomes the picture of a new task", async ({ browser, request }) => {
  const buyer = await register(request, "buyer");
  const { context, page } = await signedIn(browser, buyer);
  await page.goto("/buyer/tasks/new");
  await page.getByLabel("Start from a template").selectOption("platform:app-testing");
  const title = unique("Task with a picture");
  await page.getByLabel("Task Title").fill(title);
  await page.getByLabel(/Workers/).fill("1");
  await page.getByLabel(/Payout/).fill("5");
  const today = dhakaDateKey(new Date());
  await page.getByRole("button", { name: /^Open the calendar/ }).click();
  const day = new Date(`${today}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  await page.getByRole("gridcell", { name: new RegExp(`\\b${day}`) }).click();

  await page.locator("#new-task-image").setInputFiles(chosen(await photo(4000, 3000)));
  await expect(page.getByText("Picture uploaded")).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: /Post Task \(5 coins\)/ }).click();
  await page.locator(".swal2-confirm").click();
  await page.waitForURL(/\/buyer\/tasks\/[0-9a-f]{24}/, { timeout: 30_000 });

  const task = await (await db()).collection("tasks").findOne({ title });
  const { width, height } = await sharp((await stored(task?.imageUrl)).bytes).metadata();
  expect(width * height).toBeLessThanOrEqual(8_000_000);
  expect(height / width, "upright and in the same shape").toBeCloseTo(4 / 3, 2);
  await context.close();
});

test("a new profile photo and name show at the top of the page at once", async ({ browser, request }) => {
  for (const role of ["buyer", "worker"] as const) {
    const user = await register(request, role);
    const { context, page } = await signedIn(browser, user);
    await showPictures(page);
    await page.goto(`/${role}/profile`);
    await page.getByRole("button", { name: "Edit Profile" }).click();
    await page.locator('input[type="file"]').setInputFiles(chosen(await photo(2000, 1500)));
    const name = unique("New name");
    await page.getByLabel("Full Name").fill(name);
    await page.getByRole("button", { name: "Save Changes" }).click();
    await expect(page.getByRole("banner").locator('img[src^="https://pictures.e2e.test/"]')).toBeVisible({ timeout: 15_000 });

    const saved = await userDoc(user.email);
    expect(saved?.name).toBe(name);
    const { width, height } = await sharp((await stored(saved?.photoUrl)).bytes).metadata();
    expect(width * height, "a small round photo needs few pixels").toBeLessThanOrEqual(1_000_000);
    await context.close();
  }
});
