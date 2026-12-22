import { connectDB } from "@/lib/db";
import { defaultEconomy, getEconomySettings } from "@/lib/app-settings";
import FaqClient from "./FaqClient";

// The limits come from the admin's saved settings; a minute of staleness is fine for a public page.
export const revalidate = 60;

export default async function FaqPage() {
  let economy = defaultEconomy();
  try {
    await connectDB();
    economy = await getEconomySettings();
  } catch {
    // No database (for example while building): the defaults are what the platform enforces without saved settings.
  }
  return <FaqClient limits={{ dailyWithdrawal: economy.withdrawalDailyLimit, weeklyWithdrawal: economy.withdrawalWeeklyLimit, earningCaps: economy.dailyEarningCaps }} />;
}
