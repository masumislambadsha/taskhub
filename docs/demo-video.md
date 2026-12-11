# Demo video

`docs/demo/taskhub-demo.mp4` is a scripted screen recording of TaskHub running on a local machine with the demo data. It is not a live deployment and it has no narration: on-screen captions explain each step. The GIF next to it (`taskhub-demo-preview.gif`) is the whole tour at 8x speed, for the README.

Re-record it with:

```bash
npm run demo:video
```

It needs Chromium for Playwright (`E2E_CHROMIUM=/path/to/chromium` to use another binary) and `ffmpeg` (`apt-get install -y ffmpeg`). The recording itself takes about 3 minutes on the machine used here; the production build comes on top of that, and `DEMO_VIDEO_SKIP_BUILD=1` skips it (reuses `.next` when it is a production build of the same commit).

## How it works

- `scripts/lib/local-stack.ts` starts the stack the same way `scripts/measure-stack.ts` and `scripts/demo-screenshots.ts` do: an in-memory MongoDB replica set whose name contains "demo", the shared `seedDemo` (the same seed as `npm run demo:seed`), `next build`, `next start` and the realtime server. No Redis is started. Nothing talks to a real database, payment, email or AI service. The passwords are throwaway values that exist only for the run.
- `scripts/demo-video.ts` drives the real UI with Playwright, one recorded browser context per scene (`recordVideo`, 1280x720). An injected overlay shows a caption bar and a red cursor ring that follows the mouse and grows on click; steps pause 1.3 to 3 seconds so the captions can be read.
- `src/lib/demo/video.ts` holds the pure parts (scene list, caption text, ffmpeg concat list) and `src/lib/demo/video.test.ts` tests them. CI runs that test; it does not run the recording.
- ffmpeg joins the scenes into one H.264 MP4 (25 fps, CRF 30, `yuv420p`, no audio) and makes the GIF (8x speed, 8 fps, 720 px wide, 96-colour palette). Raw scene files are written to `demo-video-out/` (git-ignored) and are never committed.

## What is real and what is not

Real: the login forms, the task form (title, description, instructions, the HeroUI category dropdown and calendar, workers and reward), the escrow hold, the worker's search and submit form, the buyer's review dialog and approval, the read-only admin pages, the chat and its call buttons. Every outcome shown is the app's own. The balances in the captions are read from the database at that moment, and the script fails if they are not what it expects (the buyer's balance must drop by exactly workers times reward; the worker's must rise after the approval).

Honest details:

- In scene 4 the same browser switches from the buyer's session to the worker's session cookie to show the worker's balance; the worker's session was created by the real login in scene 3.
- In scene 6 the recorded browser is the worker; the buyer's reply comes from a second browser that is not recorded (so the worker's call buttons are enabled because the buyer is online). The message goes through the real realtime server.
- The call buttons are shown and hovered, not pressed (a call needs a microphone and camera).
- The recording ticks both device boxes, as most buyers would. (Posting with neither ticked used to fail silently with `devices: expected array, received boolean`; that was found while making this video and is fixed, with a regression test, `e2e/task-form.spec.ts`.)
- Not in the video: the AI task writer, the AI proof check, a live realtime-reconnect demo and an admin dispute or withdrawal with two-factor sign-in (the roadmap's 4.5 table lists them). They are not done here.

## Scenes

Durations are measured with `ffprobe` on the scene files of the recording that produced the committed files; the final file is 179.16 s (sum of the scenes). A re-recording differs by a second or two.

| # | Scene | Length | Starts at | What it shows |
|---|---|---|---|---|
| 1 | Landing page and Bangla | 18.88 s | 0:00 | The signed-out landing page, one click to Bangla, and back |
| 2 | Buyer posts a task | 56.72 s | 0:18.9 | Real sign-in, balance, the task form, category dropdown, calendar, escrow confirmation, the new task in the list with the balance dropped |
| 3 | Worker finds the task and submits proof | 37.48 s | 1:15.6 | Worker sign-in, task search, the task page, proof form, the pending submission |
| 4 | Buyer approves, balances change | 21.40 s | 1:53.1 | The buyer's review list, the review dialog, Approve, then the worker's earnings page with the new balance |
| 5 | Read-only admin | 23.96 s | 2:14.5 | Demo admin sign-in with the read-only banner, dashboard, Support, AI spend |
| 6 | Chat with the call buttons | 20.72 s | 2:38.4 | The worker opens the chat from the task, sends a message, the buyer's reply arrives live, the voice and video buttons |

## Output files

| File | Format | Size (bytes) |
|---|---|---|
| `docs/demo/taskhub-demo.mp4` | H.264, 1280x720, 25 fps, 179.16 s | 2,673,969 |
| `docs/demo/taskhub-demo-preview.gif` | 720x405, 179 frames, 22.4 s | 4,285,790 |

## If it fails

The script exits with a non-zero code and prints `DEMO VIDEO FAILED in scene "<id>" at step <n>:` with the missing element or text, and saves `demo-video-out/failure.png`. `DEMO_VERBOSE=1` also prints the app's logs and the browser console.

## Cleanup

Everything the script starts runs in its own process group (the web server, the realtime server, the in-memory MongoDB) and is stopped by PID at the end, on an error and on Ctrl-C, together with the browser. It never uses `pkill`. If a run is killed hard (`kill -9`), look for `next-server`, `node server/index.js` and `mongod` processes whose working directory is this repository and stop those by PID.
