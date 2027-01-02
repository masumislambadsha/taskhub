// Content of the Terms of Service page, per language.
// The Bangla version was reviewed and approved by the project owner, a native Bangla speaker, on 23 December 2026;
// two sentences of section 06 were corrected on 24 December 2026 to say what the product does, and wait for their review.
// It has had no lawyer's review; the English text is the source of truth, and the Bangla page says so at the top.
import type { Locale } from "@/i18n/config";
import { TRANSLATION_NOTE } from "./translation-note";

export type LegalSection = { icon: string; number: string; title: string; content: string };
export type TermsContent = {
  /** Only on a translated page. */
  translationNote?: string;
  legal: string;
  titleTop: string;
  titleBottom: string;
  intro: string;
  lastUpdated: string;
  summaryTitle: string;
  summary: string;
  ctaTitle: string;
  ctaBody: string;
  contactSupport: string;
  privacyPolicy: string;
  sections: LegalSection[];
  highlights: { icon: string; label: string; sub: string }[];
};

const EN_SECTIONS = [
  {
    icon: "handshake",
    number: "01",
    title: "Acceptance of Terms",
    content:
      "By accessing or using TaskHub, you confirm that you are at least 18 years old and agree to be legally bound by these Terms of Service. If you are using TaskHub on behalf of an organization, you represent that you have the authority to bind that organization to these terms. If you do not agree, please discontinue use immediately.",
  },
  {
    icon: "storefront",
    number: "02",
    title: "Platform Description",
    content:
      "TaskHub is a micro-task marketplace that bridges the gap between buyers who need small digital jobs done and workers who want to earn real money on their own schedule. Buyers post tasks funded by coins; workers complete those tasks and earn coins redeemable for cash. TaskHub acts solely as an intermediary and is not a party to any agreement between buyers and workers.",
  },
  {
    icon: "toll",
    number: "03",
    title: "Coin Economy",
    content:
      "Buyers purchase coins at a rate of 10 coins per $1 USD. Workers withdraw coins at a rate of 20 coins per $1 USD, with a minimum withdrawal of 200 coins. The spread between purchase and withdrawal rates constitutes TaskHub's platform fee. All coin purchases are non-refundable. Coins have no cash value outside the platform and cannot be transferred between accounts.",
  },
  {
    icon: "manage_accounts",
    number: "04",
    title: "User Responsibilities",
    content:
      "You are solely responsible for maintaining the confidentiality of your login credentials and for all activity that occurs under your account. Workers must submit original, honest, and high-quality work that fully satisfies the task requirements. Buyers must provide clear, lawful task instructions and review submissions in good faith within the allotted timeframe.",
  },
  {
    icon: "gpp_bad",
    number: "05",
    title: "Prohibited Activities",
    content:
      "The following are strictly forbidden: submitting fake, plagiarized, or AI-generated work where not permitted; creating multiple accounts to game the system; harassing or threatening other users; posting tasks that involve illegal content, hate speech, or privacy violations; attempting to circumvent the platform's payment system; and any form of fraud or misrepresentation. Violations may result in immediate account suspension and forfeiture of coins. To help enforce these rules, posted tasks and the proofs workers submit may be checked by an AI service, which can flag them for review by our admin team; a flag is never a final decision on its own, and we send the service only what the check needs (never email addresses or phone numbers).",
  },
  {
    icon: "payments",
    number: "06",
    title: "Payments & Disputes",
    content:
      "Coins are held in escrow from the moment a buyer posts a task. They are released to a worker when the buyer approves the work, or when our admin team decides for the worker. If a buyer does not respond within 3 days of submission, the coins are automatically released. Disputes must be raised within 3 days of a rejection. TaskHub's admin team will review disputed submissions and issue a final, binding decision.",
  },
  {
    icon: "block",
    number: "07",
    title: "Termination",
    content:
      "TaskHub reserves the right to suspend or permanently terminate any account that violates these terms, engages in fraudulent activity, or poses a risk to the platform or its users — without prior notice. Upon termination, any remaining coins may be forfeited. Users may request account deletion at any time by contacting support; pending withdrawals will be processed before closure.",
  },
  {
    icon: "shield",
    number: "08",
    title: "Limitation of Liability",
    content:
      "TaskHub provides the platform on an 'as-is' basis. We are not liable for any indirect, incidental, special, or consequential damages, including loss of earnings, data, or business opportunities. Our total aggregate liability to any user shall not exceed the total amount of coins purchased or earned by that user in the 12 months preceding the claim.",
  },
  {
    icon: "edit_document",
    number: "09",
    title: "Changes to Terms",
    content:
      "We may revise these Terms at any time. When we do, we will update the 'Last updated' date at the top of this page and, for material changes, notify users via email or an in-app banner. Your continued use of TaskHub after changes are posted constitutes your acceptance of the revised Terms.",
  },
  {
    icon: "support_agent",
    number: "10",
    title: "Contact & Governing Law",
    content:
      "These Terms are governed by applicable law. For any questions, disputes, or legal notices, please reach out through our Support Hub. We aim to respond to all legal inquiries within 5 business days.",
  },
];

const EN_HIGHLIGHTS = [
  { icon: "toll", label: "10 coins / $1", sub: "Buyer purchase rate" },
  { icon: "savings", label: "20 coins / $1", sub: "Worker withdrawal rate" },
  { icon: "timer", label: "3-day auto-release", sub: "Unanswered submissions" },
  { icon: "verified_user", label: "18+ only", sub: "Age requirement" },
];

const en: TermsContent = {
  legal: "Legal",
  titleTop: "Terms of",
  titleBottom: "Service",
  intro:
    "These terms govern your use of TaskHub. Please read them carefully — they explain your rights, responsibilities, and how our coin economy works.",
  lastUpdated: "Last updated: December 24, 2026",
  summaryTitle: "Plain-language summary",
  summary:
    "TaskHub connects buyers and workers through a coin-based economy. Buyers fund tasks; workers complete them and earn coins they can cash out. We charge a spread between buy and sell rates as our fee. Play fair, submit real work, and everyone wins.",
  ctaTitle: "Questions about these terms?",
  ctaBody:
    "Our support team is happy to clarify anything. You can also review our Privacy Policy to understand how we handle your data.",
  contactSupport: "Contact Support",
  privacyPolicy: "Privacy Policy",
  sections: EN_SECTIONS,
  highlights: EN_HIGHLIGHTS,
};

const bn: TermsContent = {
  translationNote: TRANSLATION_NOTE,
  legal: "আইনি",
  titleTop: "সেবার",
  titleBottom: "শর্তাবলি",
  intro:
    "এই শর্তাবলি টাস্কহাবে আপনার ব্যবহার নিয়ন্ত্রণ করে। অনুগ্রহ করে মনোযোগ দিয়ে পড়ুন — এখানে আপনার অধিকার, দায়িত্ব এবং আমাদের কয়েন ব্যবস্থা কীভাবে কাজ করে তা ব্যাখ্যা করা হয়েছে।",
  lastUpdated: "সর্বশেষ হালনাগাদ: ২৪ ডিসেম্বর, ২০২৬",
  summaryTitle: "সহজ ভাষায় সারকথা",
  summary:
    "টাস্কহাব কয়েনভিত্তিক ব্যবস্থার মাধ্যমে ক্রেতা ও কর্মীকে যুক্ত করে। ক্রেতা টাস্কের জন্য অর্থ দেন; কর্মী কাজ সম্পন্ন করে কয়েন আয় করেন, যা নগদে তুলে নেওয়া যায়। কয়েন কেনা ও বিক্রির হারের পার্থক্যই আমাদের ফি। সৎভাবে কাজ করুন, আসল কাজ জমা দিন — তাতে সবার লাভ।",
  ctaTitle: "এই শর্তাবলি নিয়ে প্রশ্ন আছে?",
  ctaBody:
    "আমাদের সাপোর্ট টিম যেকোনো বিষয় পরিষ্কার করে দিতে প্রস্তুত। আপনার তথ্য আমরা কীভাবে সামলাই তা জানতে গোপনীয়তা নীতিও দেখতে পারেন।",
  contactSupport: "সাপোর্টে যোগাযোগ করুন",
  privacyPolicy: "গোপনীয়তা নীতি",
  sections: [
    {
      icon: "handshake",
      number: "০১",
      title: "শর্তাবলি গ্রহণ",
      content:
        "টাস্কহাব ব্যবহার করে আপনি নিশ্চিত করছেন যে আপনার বয়স অন্তত ১৮ বছর এবং এই সেবার শর্তাবলি দ্বারা আইনত আবদ্ধ হতে সম্মত। আপনি কোনো প্রতিষ্ঠানের পক্ষে টাস্কহাব ব্যবহার করলে, সেই প্রতিষ্ঠানকে এই শর্তে আবদ্ধ করার ক্ষমতা আপনার আছে বলে ধরা হবে। সম্মত না হলে অনুগ্রহ করে অবিলম্বে ব্যবহার বন্ধ করুন।",
    },
    {
      icon: "storefront",
      number: "০২",
      title: "প্ল্যাটফর্মের বিবরণ",
      content:
        "টাস্কহাব একটি মাইক্রো-টাস্ক মার্কেটপ্লেস, যেখানে ছোট ডিজিটাল কাজ করাতে চান এমন ক্রেতা এবং নিজের সময়মতো আয় করতে চান এমন কর্মী একত্র হন। ক্রেতারা কয়েন দিয়ে টাস্ক পোস্ট করেন; কর্মীরা সেই টাস্ক সম্পন্ন করে কয়েন আয় করেন, যা নগদে রূপান্তর করা যায়। টাস্কহাব কেবল মধ্যস্থতাকারী; ক্রেতা ও কর্মীর মধ্যকার কোনো চুক্তির পক্ষ নয়।",
    },
    {
      icon: "toll",
      number: "০৩",
      title: "কয়েন ব্যবস্থা",
      content:
        "ক্রেতারা প্রতি ১ মার্কিন ডলারে ১০ কয়েন হারে কয়েন কেনেন। কর্মীরা প্রতি ১ মার্কিন ডলারে ২০ কয়েন হারে কয়েন তোলেন, ন্যূনতম উত্তোলন ২০০ কয়েন। কেনা ও তোলার হারের পার্থক্যই টাস্কহাবের প্ল্যাটফর্ম ফি। কয়েন কেনা ফেরতযোগ্য নয়। প্ল্যাটফর্মের বাইরে কয়েনের কোনো নগদ মূল্য নেই এবং এক অ্যাকাউন্ট থেকে অন্য অ্যাকাউন্টে কয়েন স্থানান্তর করা যায় না।",
    },
    {
      icon: "manage_accounts",
      number: "০৪",
      title: "ব্যবহারকারীর দায়িত্ব",
      content:
        "আপনার লগইন তথ্যের গোপনীয়তা রক্ষা এবং আপনার অ্যাকাউন্টে ঘটা সব কার্যকলাপের দায় সম্পূর্ণ আপনার। কর্মীদের অবশ্যই মৌলিক, সৎ ও মানসম্পন্ন কাজ জমা দিতে হবে, যা টাস্কের চাহিদা পুরোপুরি পূরণ করে। ক্রেতাদের স্পষ্ট ও বৈধ নির্দেশনা দিতে হবে এবং নির্ধারিত সময়ের মধ্যে সরল বিশ্বাসে জমা দেওয়া কাজ পর্যালোচনা করতে হবে।",
    },
    {
      icon: "gpp_bad",
      number: "০৫",
      title: "নিষিদ্ধ কার্যকলাপ",
      content:
        "নিম্নলিখিত কাজ কঠোরভাবে নিষিদ্ধ: ভুয়া, নকল বা (যেখানে অনুমোদিত নয়) এআই-তৈরি কাজ জমা দেওয়া; ব্যবস্থার অপব্যবহারের জন্য একাধিক অ্যাকাউন্ট খোলা; অন্য ব্যবহারকারীকে হয়রানি বা হুমকি দেওয়া; অবৈধ কনটেন্ট, ঘৃণাত্মক বক্তব্য বা গোপনীয়তা লঙ্ঘনের টাস্ক পোস্ট করা; প্ল্যাটফর্মের পেমেন্ট ব্যবস্থা এড়িয়ে যাওয়ার চেষ্টা; এবং যেকোনো ধরনের প্রতারণা বা অসত্য উপস্থাপন। লঙ্ঘনে তাৎক্ষণিক অ্যাকাউন্ট স্থগিত এবং কয়েন বাজেয়াপ্ত হতে পারে। এই নিয়ম কার্যকর করতে পোস্ট করা টাস্ক এবং কর্মীদের জমা দেওয়া প্রমাণ একটি এআই সেবা দিয়ে যাচাই করা হতে পারে, যা পর্যালোচনার জন্য আমাদের অ্যাডমিন টিমের কাছে সেগুলো চিহ্নিত করতে পারে; চিহ্নিত করা কখনোই এককভাবে চূড়ান্ত সিদ্ধান্ত নয়, এবং যাচাইয়ের জন্য যতটুকু দরকার কেবল ততটুকুই আমরা ওই সেবাকে পাঠাই (কখনো ইমেইল ঠিকানা বা ফোন নম্বর নয়)।",
    },
    {
      icon: "payments",
      number: "০৬",
      title: "পেমেন্ট ও বিরোধ",
      content:
        "ক্রেতা টাস্ক পোস্ট করার সঙ্গে সঙ্গেই কয়েন এসক্রোতে (জামানত হিসেবে) রাখা হয়। ক্রেতা কাজ অনুমোদন করলে, অথবা আমাদের অ্যাডমিন টিম কর্মীর পক্ষে সিদ্ধান্ত দিলে তা কর্মীকে ছাড়া হয়। জমা দেওয়ার ৩ দিনের মধ্যে ক্রেতা সাড়া না দিলে কয়েন স্বয়ংক্রিয়ভাবে ছাড়া হয়ে যায়। প্রত্যাখ্যানের ৩ দিনের মধ্যে বিরোধ তুলতে হবে। টাস্কহাবের অ্যাডমিন টিম বিরোধপূর্ণ জমা পর্যালোচনা করে চূড়ান্ত ও বাধ্যতামূলক সিদ্ধান্ত দেবে।",
    },
    {
      icon: "block",
      number: "০৭",
      title: "অ্যাকাউন্ট বাতিল",
      content:
        "যে অ্যাকাউন্ট এই শর্ত লঙ্ঘন করে, প্রতারণামূলক কাজে জড়ায় বা প্ল্যাটফর্ম ও ব্যবহারকারীদের জন্য ঝুঁকি তৈরি করে, পূর্ব নোটিশ ছাড়াই তা স্থগিত বা স্থায়ীভাবে বাতিল করার অধিকার টাস্কহাব সংরক্ষণ করে। বাতিলের পর অবশিষ্ট কয়েন বাজেয়াপ্ত হতে পারে। ব্যবহারকারী যেকোনো সময় সাপোর্টে যোগাযোগ করে অ্যাকাউন্ট মুছে ফেলার অনুরোধ করতে পারেন; অ্যাকাউন্ট বন্ধের আগে অপেক্ষমাণ উত্তোলন সম্পন্ন করা হবে।",
    },
    {
      icon: "shield",
      number: "০৮",
      title: "দায়ের সীমাবদ্ধতা",
      content:
        "টাস্কহাব প্ল্যাটফর্মটি \"যেমন আছে\" ভিত্তিতে প্রদান করে। আয়, তথ্য বা ব্যবসায়িক সুযোগ হারানোসহ কোনো পরোক্ষ, আনুষঙ্গিক, বিশেষ বা পরিণতিগত ক্ষতির জন্য আমরা দায়ী নই। কোনো ব্যবহারকারীর প্রতি আমাদের মোট দায় দাবির আগের ১২ মাসে ওই ব্যবহারকারীর কেনা বা আয় করা কয়েনের মোট পরিমাণের বেশি হবে না।",
    },
    {
      icon: "edit_document",
      number: "০৯",
      title: "শর্তাবলির পরিবর্তন",
      content:
        "আমরা যেকোনো সময় এই শর্তাবলি সংশোধন করতে পারি। সংশোধন করলে এই পাতার শীর্ষে \"সর্বশেষ হালনাগাদ\" তারিখ বদলে দেব এবং গুরুত্বপূর্ণ পরিবর্তনের ক্ষেত্রে ইমেইল বা অ্যাপের ব্যানারের মাধ্যমে ব্যবহারকারীদের জানাব। পরিবর্তন প্রকাশের পরও টাস্কহাব ব্যবহার চালিয়ে গেলে আপনি সংশোধিত শর্তাবলি মেনে নিয়েছেন বলে গণ্য হবে।",
    },
    {
      icon: "support_agent",
      number: "১০",
      title: "যোগাযোগ ও প্রযোজ্য আইন",
      content:
        "এই শর্তাবলি প্রযোজ্য আইন দ্বারা নিয়ন্ত্রিত। যেকোনো প্রশ্ন, বিরোধ বা আইনি নোটিশের জন্য আমাদের সাপোর্ট হাবের মাধ্যমে যোগাযোগ করুন। আমরা সব আইনি অনুসন্ধানের উত্তর ৫ কার্যদিবসের মধ্যে দিতে চেষ্টা করি।",
    },
  ],
  highlights: [
    { icon: "toll", label: "১০ কয়েন / $১", sub: "ক্রেতার কেনার হার" },
    { icon: "savings", label: "২০ কয়েন / $১", sub: "কর্মীর উত্তোলনের হার" },
    { icon: "timer", label: "৩ দিনে স্বয়ংক্রিয় ছাড়", sub: "সাড়া না পাওয়া জমার ক্ষেত্রে" },
    { icon: "verified_user", label: "শুধু ১৮+", sub: "বয়সের শর্ত" },
  ],
};

export function getTermsContent(locale: Locale): TermsContent {
  return locale === "bn" ? bn : en;
}
