/** `npm run help:ingest`: chunk and embed content/help/*.md into help_chunks (the worker also does this at start). */
import mongoose from "mongoose";
import { ingestHelp } from "@/lib/help/ingest";

for (const file of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(file);
  } catch {
    // missing: fine
  }
}
async function main() {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is not set.");
  await mongoose.connect(process.env.MONGODB_URI);
  console.log(await ingestHelp());
  await mongoose.disconnect();
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
