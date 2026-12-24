/**
 * The blog posts. They are written by the TaskHub team (no named authors), and every claim about TaskHub in them
 * is checked against the code: prices and limits come from `src/lib/constants.ts` and `src/lib/trust.ts`,
 * the leaderboard and badges from `src/lib/gamification/`. The bodies are English only; the blog page's own text
 * (headings, labels, dates) is translated. `src/blog/posts.test.ts` guards the numbers.
 */
export type BlogTag = "Workers" | "Guides" | "Buyers" | "Finance" | "Community";

export interface BlogPost {
  slug: string;
  title: string;
  excerpt: string;
  date: string;
  tag: BlogTag;
  gradient: string;
  gradientAccent: string;
  body: string[];
  tips?: string[];
}

export const posts: BlogPost[] = [
  {
    slug: "micro-task-economy-2026",
    title: "What to Check Before You Start Micro-Tasks",
    excerpt:
      "Small paid tasks suit short, flexible work. Here is what to check on any micro-task platform before you start, and how TaskHub handles each point.",
    date: "2026-07-18",
    tag: "Workers",
    gradient: "from-primary to-secondary",
    gradientAccent: "from-secondary to-accent",
    body: [
      "Small, well-defined jobs have existed for as long as markets have. A platform like TaskHub connects buyers who need a precise piece of work done with workers who can do it in a short time, in categories such as social media, writing and reviews, app testing, research and data entry.",
      "For workers, the appeal is flexibility: no fixed schedule, and you choose which tasks to take. Workers who do well tend to keep a routine and pick tasks that match what they can do well, rather than chasing the biggest reward.",
      "Three questions tell a trustworthy platform from a poor one. First: is the reward clear before you start? Second: what happens when work is rejected? Third: how do you get paid out, and how long does it take?",
      "On TaskHub the reward is shown on the task before you take it. A rejected submission does not take coins from your balance: the reward stays held while you accept the rejection or appeal it. Withdrawing needs an approved worker account, at least 200 coins, an email confirmation and an admin review, so it is not instant. The Help pages describe each step.",
    ],
    tips: [
      "Start with a focused niche you can finish carefully",
      "Read instructions twice before submitting",
      "Build a consistent daily schedule",
    ],
  },
  {
    slug: "how-to-maximize-taskhub-earnings",
    title: "How to Raise Your TaskHub Approval Rate and Level",
    excerpt:
      "Working more is not the same as working smarter. A practical guide to raising your approval rate and your level.",
    date: "2026-07-02",
    tag: "Guides",
    gradient: "from-secondary to-secondary",
    gradientAccent: "from-accent to-secondary",
    body: [
      "For a micro-task worker the approval rate matters most: it is worth up to 40 of the 100 points in your trust score, and your trust score sets your level. Higher levels have higher daily earning limits and higher withdrawal limits, and can take tasks that need a minimum level.",
      "The highest-leverage habit is reading the submission instructions until they are second nature. A common reason for rejection is proof that does not match what the buyer asked for. Give a screenshot where a screenshot is requested, quote where quoting is requested, and keep your proof short but complete.",
      "Second, take tasks at your own pace. A task you finish carefully in twenty minutes at a fair reward beats three tasks you rush in the same hour and get rejected. Know where you are fast and stay there.",
      "Third, be consistent. A small, regular block of time each day builds your balance more reliably than a rushed weekend. The minimum withdrawal is 200 coins at 20 coins per US dollar, so about 10 US dollars.",
    ],
    tips: [
      "Tie every proof piece directly to the task",
      "Check your trust score and its parts on your dashboard",
      "Check the withdrawal limits for your level before you request",
    ],
  },
  {
    slug: "buyers-guide-posting-tasks",
    title: "A Buyer's Guide to Posting Tasks People Actually Complete",
    excerpt:
      "The way you write a task decides how much you have to re-review. These patterns cut review time and raise quality.",
    date: "2026-06-21",
    tag: "Buyers",
    gradient: "from-accent to-secondary",
    gradientAccent: "from-primary to-accent",
    body: [
      "Every minute you spend making a task precise saves time you would spend re-reviewing weak submissions. Good buyers describe the output, not only the intention of the work.",
      "Start with the outcome, not the instruction. \"Test our app\" is far weaker than \"Create an account on an Android phone, list every step that was unclear, and attach a screenshot of the last page.\" The second version removes doubt and tells workers exactly what proof to give.",
      "Next, price for the time the task really takes. A task that needs real attention deserves a fair reward. The full cost (workers times reward) is held in escrow when you post, so check the numbers before you publish.",
      "Finally, decide promptly. Pending submissions are approved automatically after 72 hours, so review them before then. Quick, fair decisions also make workers more willing to take your next task.",
    ],
    tips: [
      "Define the visible output plus proof of it",
      "Price for the time your task really takes",
      "Review before the 72-hour automatic approval",
    ],
  },
  {
    slug: "coin-economy-explained",
    title: "The Coin Economy, Explained in Plain Language",
    excerpt:
      "Coins, buy rates and withdrawal rates: what the wallet represents, before you spend a single coin.",
    date: "2026-06-05",
    tag: "Finance",
    gradient: "from-secondary to-primary",
    gradientAccent: "from-secondary to-accent",
    body: [
      "Coins are TaskHub's balance. Buyers spend coins to fund tasks; workers earn coins for approved work and can withdraw them as money.",
      "Buyers buy coins at 10 coins for 1 US dollar (for example the Basic package is 150 coins for $10). Workers withdraw at 20 coins per US dollar, with a minimum of 200 coins.",
      "The two rates are different: a coin is worth more dollars when you buy it than when you withdraw it, so work out what a task really pays in dollars before you decide it is worth your time. When a buyer posts a task, the full reward for every slot is held in escrow and moves to the worker only when the submission is approved.",
      "As a buyer, fund tasks realistically and review fairly. As a worker, track what you earn for the time a task takes, not just how many submissions you send.",
    ],
  },
  {
    slug: "proof-submissions-that-get-approved",
    title: "Write Proof Submissions That Clear Review the First Time",
    excerpt:
      "Many rejected submissions are not bad work: the proof does not show the work. Here is how a buyer reads a submission, and how to pass.",
    date: "2026-05-14",
    tag: "Guides",
    gradient: "from-primary to-accent",
    gradientAccent: "from-secondary to-accent",
    body: [
      "The buyer asks one question: does the proof show the task was done as requested? If your submission describes your answer instead of showing it, the buyer has no evidence and may reject it.",
      "Think in three parts. Every submission should carry the concrete result, proof of it (a link or a screenshot), and one short line tying them together. \"Created the account on Android 14, the attached screenshot shows the last page\" is clear in seconds.",
      "Trim the noise. A long wall of text can hide the evidence you want the buyer to see. Put the decisive proof first, then any context that supports it.",
      "Then re-read: compare your submission with the buyer's instructions one last time before sending. That two-minute habit removes many avoidable rejections. If you are still rejected unfairly, you can appeal within 3 days.",
    ],
  },
  {
    slug: "badges-reputation-and-leaderboard",
    title: "Badges, Reputation and the Leaderboard: How It Works",
    excerpt:
      "The leaderboard and badges are built from plain things: approved work, a clean record and steady behaviour.",
    date: "2026-04-20",
    tag: "Community",
    gradient: "from-accent to-primary",
    gradientAccent: "from-primary to-secondary",
    body: [
      "Trust matters on a marketplace where people do not know each other. TaskHub shows it in three ways: a trust score and level, badges for milestones, and a weekly leaderboard.",
      "The weekly leaderboard ranks workers by the coins earned from approved submissions in the current week (Monday to Sunday, Dhaka time). Only workers at level Regular or above appear, and workers with an open or confirmed fraud flag are left out.",
      "Badges describe longer-run behaviour: First Task, 100 Approved, 30-Day Streak (an approved submission on 30 days in a row), Zero Disputes in 90 Days and Top 10 This Week. They show on your profile. A worker with a confirmed fraud flag earns no badges.",
      "Do the plain things well: read the task, submit work a buyer will approve and finish your verification, and your level and badges follow.",
    ],
  },
];

export function getPostBySlug(slug: string) {
  return posts.find((p) => p.slug === slug);
}

/** About how long a post takes to read, from its word count (200 words a minute), never under 1. */
export function readMinutes(post: BlogPost): number {
  const words = [...post.body, ...(post.tips ?? [])].join(" ").split(/\s+/).length;
  return Math.max(1, Math.ceil(words / 200));
}
