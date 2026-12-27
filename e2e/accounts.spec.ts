import { expect, test } from "./fixtures";
import { db, mailTo, register, userDoc } from "./helpers";

/** One person making many accounts (roadmap 3.2): same device flags the group, the same inbox is refused. */
test("three accounts on one device are flagged, and the same Gmail inbox cannot register twice", async ({ request }) => {
  const device = `e2e-shared-${Date.now().toString(36)}-device`;
  const users = [await register(request, "worker", "dup", device), await register(request, "worker", "dup", device)];
  // Only this test's own accounts are counted, so repeated runs on one database stay independent.
  const flags = async () => {
    const ids = (await Promise.all(users.map((u) => userDoc(u.email)))).map((d) => d!._id);
    return (await db()).collection("fraud_flags").countDocuments({ type: "shared_device", userId: { $in: ids } });
  };
  expect(await flags()).toBe(0); // two accounts on one device alone are not flagged

  users.push(await register(request, "worker", "dup", device));
  await expect.poll(flags).toBe(3); // with the third one, each pair of the three is flagged once

  // Gmail ignores dots and +tags, so these are one inbox.
  const local = `e2e${Date.now().toString(36)}`;
  const first = await request.post("/api/v1/auth/register", { data: { name: "Gmail One", email: `${local}@gmail.com`, password: "E2e-pass-1234", confirmPassword: "E2e-pass-1234", role: "worker" }, headers: { "x-device-id": `${device}-gmail` } });
  expect(first.status()).toBe(201);
  const second = await request.post("/api/v1/auth/register", { data: { name: "Gmail Two", email: `${local.slice(0, 4)}.${local.slice(4)}+x@gmail.com`, password: "E2e-pass-1234", confirmPassword: "E2e-pass-1234", role: "worker" }, headers: { "x-device-id": `${device}-gmail` } });
  // The answer is the same as for a new address (it does not reveal who is registered), but no second account is made
  // and the inbox's owner is told by email.
  expect(second.status()).toBe(201);
  expect(await second.json()).toEqual(await first.json());
  expect(await (await db()).collection("users").countDocuments({ emailNormalized: `${local}@gmail.com` })).toBe(1);
  await mailTo(`${local.slice(0, 4)}.${local.slice(4)}+x@gmail.com`, "Someone tried to sign up");
});
