/**
 * Pure helpers for the scripted demo recording (`npm run demo:video`, scripts/demo-video.ts):
 * the scene list, the caption text and the ffmpeg concat list. No browser or file access here,
 * so a unit test can check them.
 */

export interface VideoScene {
  /** File-safe id, used in the scene file name. */
  id: string;
  title: string;
  /** What the viewer is about to see, one caption per step, in order. */
  captions: string[];
}

export const VIDEO_SIZE = { width: 1280, height: 720 } as const;

export const SCENES: VideoScene[] = [
  {
    id: "landing",
    title: "Landing page and Bangla",
    captions: [
      "TaskHub: buyers post small tasks, workers do them for coins",
      "The public landing page, signed out",
      "One click switches the whole interface to Bangla",
      "And back to English",
    ],
  },
  {
    id: "buyer-post",
    title: "Buyer posts a task",
    captions: [
      "The demo buyer signs in with the real login form",
      "Buyer dashboard: the coin balance before posting",
      "Filling in the real task form",
      "Choosing a category from the dropdown",
      "Picking a deadline, the devices, the number of workers and the reward",
      "Posting the task: the coins are held in escrow",
      "The task is live and the buyer's balance has dropped",
    ],
  },
  {
    id: "worker-submit",
    title: "Worker finds the task and submits proof",
    captions: [
      "A demo worker signs in",
      "The worker's task list: the new task is there",
      "Opening the task",
      "Writing the proof and adding a link",
      "Submitting the work: it now waits for the buyer",
    ],
  },
  {
    id: "buyer-approve",
    title: "Buyer approves, balances change",
    captions: [
      "Back as the buyer: the submission is waiting for review",
      "Reviewing the proof",
      "Approving: the reward moves to the worker, once",
      "The worker's balance went up by the reward",
    ],
  },
  {
    id: "admin",
    title: "Read-only admin",
    captions: [
      "The demo admin is read-only: it can look, not change",
      "Admin dashboard",
      "Support requests",
      "AI spend: what the AI features cost",
    ],
  },
  {
    id: "chat",
    title: "Chat with call buttons",
    captions: [
      "Back as the worker: chat with the buyer is one click from the task",
      "The chat opens, with the voice and video call buttons at the top",
      "The worker writes to the buyer",
      "The buyer answers from a second browser and the reply arrives live",
    ],
  },
];

/**
 * The on-screen caption: scene position and the step's sentence (the scene title is in the docs, not on screen). `detail` is a fact the script read from the
 * running app at that moment (for example a balance), appended so the numbers shown are the real ones.
 */
export function captionText(scene: VideoScene, step: number, detail?: string): string {
  const text = scene.captions[step];
  if (text === undefined) throw new Error(`Scene "${scene.id}" has no caption for step ${step}`);
  const index = SCENES.findIndex((s) => s.id === scene.id);
  return `${index + 1}/${SCENES.length}  ${text}${detail ? ` (${detail})` : ""}`;
}

/** Scene file name, ordered so a plain sort is the playing order. */
export function sceneFileName(index: number, scene: VideoScene): string {
  return `${String(index + 1).padStart(2, "0")}-${scene.id}.webm`;
}

/** The text file `ffmpeg -f concat` reads; quotes in a path are escaped the way ffmpeg expects. */
export function concatList(files: string[]): string {
  if (files.length === 0) throw new Error("No scene files to join");
  return files.map((f) => `file '${f.replace(/'/g, "'\\''")}'`).join("\n") + "\n";
}
