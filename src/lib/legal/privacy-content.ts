// Content of the Privacy Policy page, per language.
// The Bangla version was reviewed and approved by the project owner, a native Bangla speaker, on 23 December 2026.
// It has had no lawyer's review; the English text is the source of truth, and the Bangla page says so at the top.
import type { Locale } from "@/i18n/config";
import { TRANSLATION_NOTE } from "./translation-note";

export type PrivacySection = {
  icon: string;
  number: string;
  title: string;
  badge: string;
  badgeColor: string;
  content: string;
  bullets: string[];
};
export type PrivacyContent = {
  /** Only on a translated page. */
  translationNote?: string;
  legal: string;
  titleTop: string;
  titleBottom: string;
  intro: string;
  lastUpdated: string;
  shortTitle: string;
  short: string;
  ctaTitle: string;
  ctaBody: string;
  contactSupport: string;
  terms: string;
  sections: PrivacySection[];
  principles: { icon: string; title: string; desc: string }[];
};

const EN_SECTIONS: PrivacySection[] = [
  {
    icon: "database",
    number: "01",
    title: "Information We Collect",
    badge: "Data Collection",
    badgeColor: "bg-blue-50 text-blue-700",
    content:
      "We collect information you provide directly when you register, such as your name, email address, and payment details. We also automatically collect usage data including pages visited, tasks posted or completed, submission history, and transaction records. Device information such as IP address, browser type, and operating system may also be logged for security and analytics purposes.",
    bullets: [
      "Account registration data (name, email, password hash)",
      "Payment and withdrawal information",
      "Task activity and submission history",
      "Device and browser metadata",
      "Communications sent through our support system",
    ],
  },
  {
    icon: "settings_suggest",
    number: "02",
    title: "How We Use Your Information",
    badge: "Usage",
    badgeColor: "bg-green-50 text-green-700",
    content:
      "Your data powers the TaskHub experience. We use it to operate and improve the platform, process coin purchases and withdrawals, send transactional notifications, and detect fraudulent or abusive behavior. We do not sell, rent, or trade your personal data to third parties for marketing purposes.",
    bullets: [
      "Authenticate your identity and manage your session",
      "Process payments and coin transactions",
      "Send task, submission, and payment notifications",
      "Detect fraud, abuse, and policy violations",
      "Improve platform features through aggregated analytics",
    ],
  },
  {
    icon: "share",
    number: "03",
    title: "Data Sharing",
    badge: "Third Parties",
    badgeColor: "bg-amber-50 text-amber-700",
    content:
      "We share limited data only when necessary to operate the platform. Worker display names and submission content are visible to the buyers who posted the relevant tasks. We share payment data with our payment processors solely to facilitate transactions. We may disclose data to law enforcement if required by a valid legal order.",
    bullets: [
      "Worker names visible to buyers for their submitted tasks",
      "Payment data shared with Stripe / bKash for processing",
      "Aggregated, anonymized analytics may be shared publicly",
      "Legal disclosures when required by law",
    ],
  },
  {
    icon: "lock",
    number: "04",
    title: "Data Security",
    badge: "Security",
    badgeColor: "bg-purple-50 text-purple-700",
    content:
      "We take security seriously. All data is transmitted over HTTPS/TLS. Passwords are hashed using industry-standard algorithms and never stored in plain text. We conduct regular security reviews and limit internal access to personal data on a need-to-know basis. Despite these measures, no system is 100% secure — we encourage you to use a strong, unique password.",
    bullets: [
      "All traffic encrypted via HTTPS/TLS",
      "Passwords hashed — never stored in plain text",
      "Role-based internal access controls",
      "Regular security audits and vulnerability reviews",
    ],
  },
  {
    icon: "cookie",
    number: "05",
    title: "Cookies & Tracking",
    badge: "Cookies",
    badgeColor: "bg-orange-50 text-orange-700",
    content:
      "We use essential cookies to maintain your login session and remember your preferences. We may use analytics cookies to understand how users navigate the platform so we can improve it. We do not use third-party advertising cookies. You can control or disable cookies through your browser settings, though doing so may affect platform functionality.",
    bullets: [
      "Session cookies to keep you logged in",
      "Preference cookies for UI settings",
      "Analytics cookies (first-party, anonymized)",
      "No third-party advertising or tracking cookies",
    ],
  },
  {
    icon: "devices",
    number: "06",
    title: "Device & IP Signals",
    badge: "Fraud Checks",
    badgeColor: "bg-rose-50 text-rose-700",
    content:
      "To find one person running many accounts, we record which device and network each account is used from when you sign up, sign in, submit work and request a withdrawal. This is used for fraud and abuse checks only (spotting several accounts run by one person, limiting sign-ups from one device, and withholding referral rewards between linked accounts), never for advertising or analytics, and it is never shown to other users. A match is a lead for a human reviewer, not a verdict: only an admin suspends an account.",
    bullets: [
      "A random device ID that our server creates the first time you visit and keeps in an httpOnly cookie named th_device (about 13 months, SameSite Lax, and Secure on the live site), so scripts on the page cannot read it. Signing out does not remove it. It is a random value, not a hardware fingerprint, and it is stored as is. Clearing your cookies gives you a new one. Apps that keep no cookies may send an ID in a request header instead; the cookie wins when both exist.",
      "Your IP address, stored only as a keyed (HMAC-SHA-256) hash with a secret that we keep. The hash lets us tell whether two accounts used the same network; we cannot read the address back from it.",
      "Your browser's user agent text (browser and operating system), and where the sighting happened: sign-up, sign-in, submission or withdrawal.",
      "Retention: each record is deleted automatically 90 days after that device was last seen on your account. A fraud flag raised from these records, and the reviewer's decision on it, is kept as a record of the review and is not covered by the 90 days.",
      "Who sees it: the raw records are not shown in the admin screens, which only show a flag naming the accounts involved. Other users never see any of it.",
    ],
  },
  {
    icon: "person_check",
    number: "07",
    title: "Your Rights",
    badge: "Your Control",
    badgeColor: "bg-teal-50 text-teal-700",
    content:
      "You have meaningful control over your personal data. You can access, correct, or update your account information at any time from your profile settings. You may request a full export of your data or ask us to delete your account and associated personal data. Certain data such as transaction records may be retained for legal compliance even after deletion.",
    bullets: [
      "Access and review your personal data",
      "Correct inaccurate information via profile settings",
      "Request a data export (JSON format)",
      "Request account and data deletion",
      "Object to certain types of data processing",
    ],
  },
  {
    icon: "history",
    number: "08",
    title: "Data Retention",
    badge: "Retention",
    badgeColor: "bg-slate-100 text-slate-700",
    content:
      "We retain your personal data for as long as your account is active or as needed to provide our services. If you delete your account, we will remove your personal profile data within 30 days. Transaction records, submission history, and financial data are retained for up to 7 years to comply with legal and tax obligations.",
    bullets: [
      "Active account data: retained while account is open",
      "Profile data deleted within 30 days of account closure",
      "Transaction records retained for 7 years (legal compliance)",
      "Support communications retained for 2 years",
    ],
  },
  {
    icon: "child_care",
    number: "09",
    title: "Children's Privacy",
    badge: "Age Policy",
    badgeColor: "bg-red-50 text-red-700",
    content:
      "TaskHub is strictly intended for users who are 18 years of age or older. We do not knowingly collect, store, or process personal information from anyone under 18. If we become aware that a minor has created an account, we will immediately suspend it and delete all associated data.",
    bullets: [],
  },
  {
    icon: "update",
    number: "10",
    title: "Policy Updates",
    badge: "Changes",
    badgeColor: "bg-indigo-50 text-indigo-700",
    content:
      "We may update this Privacy Policy from time to time to reflect changes in our practices or legal requirements. When we make material changes, we will notify you via email or an in-app notification at least 7 days before the changes take effect. The date at the top of this page always reflects the most recent revision.",
    bullets: [],
  },
  {
    icon: "support_agent",
    number: "11",
    title: "Contact & Data Requests",
    badge: "Contact",
    badgeColor: "bg-secondary/10 text-secondary",
    content:
      "To exercise any of your data rights, ask questions about this policy, or report a privacy concern, please contact us through our Support Hub. We aim to respond to all privacy-related requests within 5 business days. For formal data deletion or export requests, please include your registered email address.",
    bullets: [],
  },
];

const EN_PRINCIPLES = [
  {
    icon: "visibility_off",
    title: "No data selling",
    desc: "We never sell your personal data to advertisers or data brokers.",
  },
  {
    icon: "lock",
    title: "Encrypted in transit",
    desc: "All data moves over HTTPS. Passwords are hashed, never stored plain.",
  },
  {
    icon: "manage_accounts",
    title: "You're in control",
    desc: "Access, correct, export, or delete your data at any time.",
  },
  {
    icon: "child_care",
    title: "18+ only",
    desc: "We do not knowingly collect data from anyone under 18.",
  },
];

const en: PrivacyContent = {
  legal: "Legal",
  titleTop: "Privacy",
  titleBottom: "Policy",
  intro:
    "Your privacy matters to us. This policy explains exactly what data we collect, why we collect it, and how you can control it.",
  lastUpdated: "Last updated: December 8, 2026",
  shortTitle: "The short version",
  short:
    "We collect only what we need to run the platform. We never sell your data. You can access, correct, or delete your information at any time. We use industry-standard security and comply with applicable data protection laws.",
  ctaTitle: "Want to manage your data?",
  ctaBody:
    "You can request a data export, correct your information, or delete your account at any time. Our support team is here to help.",
  contactSupport: "Contact Support",
  terms: "Terms of Service",
  sections: EN_SECTIONS,
  principles: EN_PRINCIPLES,
};

const bn: PrivacyContent = {
  translationNote: TRANSLATION_NOTE,
  legal: "আইনি",
  titleTop: "গোপনীয়তা",
  titleBottom: "নীতি",
  intro:
    "আপনার গোপনীয়তা আমাদের কাছে গুরুত্বপূর্ণ। আমরা কী তথ্য সংগ্রহ করি, কেন করি এবং আপনি তা কীভাবে নিয়ন্ত্রণ করতে পারেন — এই নীতিতে তা স্পষ্টভাবে বলা হয়েছে।",
  lastUpdated: "সর্বশেষ হালনাগাদ: ৮ ডিসেম্বর, ২০২৬",
  shortTitle: "সংক্ষেপে",
  short:
    "প্ল্যাটফর্ম চালাতে যতটুকু দরকার, কেবল ততটুকুই আমরা সংগ্রহ করি। আপনার তথ্য আমরা কখনো বিক্রি করি না। আপনি যেকোনো সময় নিজের তথ্য দেখতে, সংশোধন করতে বা মুছে ফেলতে পারেন। আমরা শিল্পমানের নিরাপত্তা ব্যবহার করি এবং প্রযোজ্য ডেটা সুরক্ষা আইন মেনে চলি।",
  ctaTitle: "নিজের তথ্য পরিচালনা করতে চান?",
  ctaBody:
    "আপনি যেকোনো সময় তথ্যের কপি চাইতে, তথ্য সংশোধন করতে বা অ্যাকাউন্ট মুছে ফেলতে পারেন। আমাদের সাপোর্ট টিম সাহায্য করতে প্রস্তুত।",
  contactSupport: "সাপোর্টে যোগাযোগ করুন",
  terms: "সেবার শর্তাবলি",
  principles: [
    { icon: "visibility_off", title: "তথ্য বিক্রি নয়", desc: "বিজ্ঞাপনদাতা বা ডেটা ব্রোকারের কাছে আমরা আপনার ব্যক্তিগত তথ্য কখনো বিক্রি করি না।" },
    { icon: "lock", title: "পাঠানোর সময় এনক্রিপ্টেড", desc: "সব তথ্য HTTPS-এর মাধ্যমে যায়। পাসওয়ার্ড হ্যাশ করে রাখা হয়, সরাসরি সংরক্ষণ করা হয় না।" },
    { icon: "manage_accounts", title: "নিয়ন্ত্রণ আপনার হাতে", desc: "যেকোনো সময় নিজের তথ্য দেখুন, সংশোধন করুন, এক্সপোর্ট করুন বা মুছে ফেলুন।" },
    { icon: "child_care", title: "শুধু ১৮+", desc: "১৮ বছরের কম বয়সীদের কাছ থেকে আমরা জেনেশুনে তথ্য সংগ্রহ করি না।" },
  ],
  sections: [
    {
      icon: "database",
      number: "০১",
      title: "আমরা যে তথ্য সংগ্রহ করি",
      badge: "তথ্য সংগ্রহ",
      badgeColor: "bg-blue-50 text-blue-700",
      content:
        "নিবন্ধনের সময় আপনি সরাসরি যে তথ্য দেন, যেমন নাম, ইমেইল ঠিকানা ও পেমেন্টের তথ্য, আমরা তা সংগ্রহ করি। পাশাপাশি স্বয়ংক্রিয়ভাবে ব্যবহারের তথ্যও সংগ্রহ করি: দেখা পাতা, পোস্ট করা বা সম্পন্ন করা টাস্ক, জমার ইতিহাস ও লেনদেনের রেকর্ড। নিরাপত্তা ও বিশ্লেষণের উদ্দেশ্যে আইপি ঠিকানা, ব্রাউজারের ধরন ও অপারেটিং সিস্টেমের মতো ডিভাইসের তথ্যও লগ হতে পারে।",
      bullets: [
        "অ্যাকাউন্ট নিবন্ধনের তথ্য (নাম, ইমেইল, পাসওয়ার্ড হ্যাশ)",
        "পেমেন্ট ও উত্তোলনের তথ্য",
        "টাস্কের কার্যকলাপ ও জমার ইতিহাস",
        "ডিভাইস ও ব্রাউজারের মেটাডেটা",
        "আমাদের সাপোর্ট ব্যবস্থার মাধ্যমে পাঠানো যোগাযোগ",
      ],
    },
    {
      icon: "settings_suggest",
      number: "০২",
      title: "আপনার তথ্য আমরা কীভাবে ব্যবহার করি",
      badge: "ব্যবহার",
      badgeColor: "bg-green-50 text-green-700",
      content:
        "আপনার তথ্যই টাস্কহাবের অভিজ্ঞতা সম্ভব করে। প্ল্যাটফর্ম চালাতে ও উন্নত করতে, কয়েন কেনা ও উত্তোলন সম্পন্ন করতে, লেনদেনসংক্রান্ত বিজ্ঞপ্তি পাঠাতে এবং প্রতারণা বা অপব্যবহার শনাক্ত করতে আমরা তা ব্যবহার করি। বিপণনের উদ্দেশ্যে আপনার ব্যক্তিগত তথ্য আমরা তৃতীয় পক্ষের কাছে বিক্রি, ভাড়া বা বিনিময় করি না।",
      bullets: [
        "আপনার পরিচয় যাচাই ও সেশন পরিচালনা",
        "পেমেন্ট ও কয়েন লেনদেন প্রক্রিয়া",
        "টাস্ক, জমা ও পেমেন্টের বিজ্ঞপ্তি পাঠানো",
        "প্রতারণা, অপব্যবহার ও নীতিলঙ্ঘন শনাক্ত করা",
        "সমষ্টিগত বিশ্লেষণের মাধ্যমে প্ল্যাটফর্মের সুবিধা উন্নত করা",
      ],
    },
    {
      icon: "share",
      number: "০৩",
      title: "তথ্য ভাগাভাগি",
      badge: "তৃতীয় পক্ষ",
      badgeColor: "bg-amber-50 text-amber-700",
      content:
        "প্ল্যাটফর্ম চালাতে যতটুকু প্রয়োজন, কেবল ততটুকু সীমিত তথ্যই আমরা ভাগ করি। কর্মীর প্রদর্শিত নাম ও জমা দেওয়া কাজ সংশ্লিষ্ট টাস্কের ক্রেতাদের কাছে দৃশ্যমান থাকে। লেনদেন সম্পন্ন করার জন্য কেবল পেমেন্ট প্রসেসরদের সঙ্গে পেমেন্টের তথ্য ভাগ করা হয়। বৈধ আইনি আদেশ থাকলে আইনশৃঙ্খলা রক্ষাকারী সংস্থার কাছে তথ্য প্রকাশ করা হতে পারে।",
      bullets: [
        "জমা দেওয়া টাস্কের জন্য ক্রেতারা কর্মীর নাম দেখতে পান",
        "প্রক্রিয়াকরণের জন্য Stripe / bKash-এর সঙ্গে পেমেন্টের তথ্য ভাগ করা হয়",
        "সমষ্টিগত ও পরিচয়হীন বিশ্লেষণ প্রকাশ্যে ভাগ করা হতে পারে",
        "আইনের প্রয়োজনে আইনি প্রকাশ",
      ],
    },
    {
      icon: "lock",
      number: "০৪",
      title: "তথ্যের নিরাপত্তা",
      badge: "নিরাপত্তা",
      badgeColor: "bg-purple-50 text-purple-700",
      content:
        "আমরা নিরাপত্তাকে গুরুত্ব দিই। সব তথ্য HTTPS/TLS-এর মাধ্যমে পাঠানো হয়। পাসওয়ার্ড শিল্পমানের অ্যালগরিদমে হ্যাশ করা হয় এবং কখনো সরল লেখায় রাখা হয় না। আমরা নিয়মিত নিরাপত্তা পর্যালোচনা করি এবং ব্যক্তিগত তথ্যে অভ্যন্তরীণ প্রবেশাধিকার \"যতটুকু জানা দরকার\" ভিত্তিতে সীমিত রাখি। এত ব্যবস্থার পরও কোনো ব্যবস্থাই ১০০% নিরাপদ নয় — তাই শক্তিশালী ও অনন্য পাসওয়ার্ড ব্যবহার করতে উৎসাহিত করি।",
      bullets: [
        "সব ট্রাফিক HTTPS/TLS-এ এনক্রিপ্টেড",
        "পাসওয়ার্ড হ্যাশ করা — সরল লেখায় কখনো রাখা হয় না",
        "ভূমিকাভিত্তিক অভ্যন্তরীণ প্রবেশাধিকার নিয়ন্ত্রণ",
        "নিয়মিত নিরাপত্তা অডিট ও ঝুঁকি পর্যালোচনা",
      ],
    },
    {
      icon: "cookie",
      number: "০৫",
      title: "কুকিজ ও ট্র্যাকিং",
      badge: "কুকিজ",
      badgeColor: "bg-orange-50 text-orange-700",
      content:
        "আপনার লগইন সেশন বজায় রাখতে ও পছন্দ মনে রাখতে আমরা অপরিহার্য কুকিজ ব্যবহার করি। ব্যবহারকারীরা প্ল্যাটফর্মে কীভাবে ঘোরাফেরা করেন তা বুঝে উন্নতি করতে বিশ্লেষণ কুকিজও ব্যবহার করা হতে পারে। আমরা তৃতীয় পক্ষের বিজ্ঞাপন কুকিজ ব্যবহার করি না। ব্রাউজারের সেটিংস থেকে কুকিজ নিয়ন্ত্রণ বা বন্ধ করা যায়, তবে তাতে প্ল্যাটফর্মের কিছু কার্যকারিতা ব্যাহত হতে পারে।",
      bullets: [
        "লগইন বজায় রাখতে সেশন কুকিজ",
        "ইন্টারফেস সেটিংসের জন্য পছন্দের কুকিজ",
        "বিশ্লেষণ কুকিজ (নিজস্ব, পরিচয়হীন)",
        "তৃতীয় পক্ষের বিজ্ঞাপন বা ট্র্যাকিং কুকিজ নেই",
      ],
    },
    {
      icon: "devices",
      number: "০৬",
      title: "ডিভাইস ও আইপি সংকেত",
      badge: "প্রতারণা যাচাই",
      badgeColor: "bg-rose-50 text-rose-700",
      content:
        "একজন ব্যক্তি অনেকগুলো অ্যাকাউন্ট চালাচ্ছেন কি না তা ধরতে, নিবন্ধন, সাইন-ইন, কাজ জমা এবং উত্তোলনের অনুরোধের সময় প্রতিটি অ্যাকাউন্ট কোন ডিভাইস ও নেটওয়ার্ক থেকে ব্যবহৃত হচ্ছে তা আমরা রেকর্ড করি। এটি কেবল প্রতারণা ও অপব্যবহার যাচাইয়ে ব্যবহৃত হয় (একই ব্যক্তির চালানো একাধিক অ্যাকাউন্ট শনাক্ত করা, এক ডিভাইস থেকে নিবন্ধন সীমিত করা, এবং সংযুক্ত অ্যাকাউন্টগুলোর মধ্যে রেফারেল পুরস্কার আটকে রাখা), কখনো বিজ্ঞাপন বা বিশ্লেষণের জন্য নয়, এবং অন্য ব্যবহারকারীদের কাছে তা কখনো দেখানো হয় না। কোনো মিল পাওয়া গেলে তা একজন মানব পর্যালোচকের জন্য সূত্র মাত্র, রায় নয়: কেবল অ্যাডমিনই অ্যাকাউন্ট স্থগিত করেন।",
      bullets: [
        "একটি এলোমেলো ডিভাইস আইডি, যা আপনি প্রথমবার ঘুরতে এলে আমাদের সার্ভার তৈরি করে এবং th_device নামের httpOnly কুকিতে রাখে (প্রায় ১৩ মাস, SameSite Lax, এবং লাইভ সাইটে Secure), ফলে পাতার স্ক্রিপ্ট তা পড়তে পারে না। সাইন আউট করলে এটি মোছে না। এটি একটি এলোমেলো মান, হার্ডওয়্যার ফিঙ্গারপ্রিন্ট নয়, এবং যেমন আছে তেমনই সংরক্ষিত হয়। কুকি মুছলে আপনি নতুন একটি পাবেন। যেসব অ্যাপ কুকি রাখে না, সেগুলো কুকির বদলে অনুরোধের হেডারে আইডি পাঠাতে পারে; দুটোই থাকলে কুকি অগ্রাধিকার পায়।",
        "আপনার আইপি ঠিকানা, যা শুধু আমাদের গোপন রাখা চাবি দিয়ে তৈরি হ্যাশ (HMAC-SHA-256) হিসেবে সংরক্ষিত হয়। এই হ্যাশ দিয়ে আমরা বুঝতে পারি দুটি অ্যাকাউন্ট একই নেটওয়ার্ক ব্যবহার করেছে কি না; হ্যাশ থেকে মূল ঠিকানা পড়া যায় না।",
        "আপনার ব্রাউজারের ইউজার এজেন্ট লেখা (ব্রাউজার ও অপারেটিং সিস্টেম), এবং ঘটনাটি কোথায় ঘটেছে: নিবন্ধন, সাইন-ইন, জমা বা উত্তোলন।",
        "সংরক্ষণকাল: আপনার অ্যাকাউন্টে ওই ডিভাইস সর্বশেষ দেখার ৯০ দিন পর প্রতিটি রেকর্ড স্বয়ংক্রিয়ভাবে মুছে যায়। এসব রেকর্ড থেকে তোলা প্রতারণার ফ্ল্যাগ এবং তাতে পর্যালোচকের সিদ্ধান্ত পর্যালোচনার রেকর্ড হিসেবে রাখা হয় এবং ৯০ দিনের নিয়মের আওতায় পড়ে না।",
        "কারা দেখতে পায়: অ্যাডমিন স্ক্রিনে মূল রেকর্ড দেখানো হয় না; কেবল সংশ্লিষ্ট অ্যাকাউন্টগুলোর নাম উল্লেখ করা একটি ফ্ল্যাগ দেখানো হয়। অন্য ব্যবহারকারীরা এর কিছুই দেখতে পান না।",
      ],
    },
    {
      icon: "person_check",
      number: "০৭",
      title: "আপনার অধিকার",
      badge: "আপনার নিয়ন্ত্রণ",
      badgeColor: "bg-teal-50 text-teal-700",
      content:
        "আপনার ব্যক্তিগত তথ্যের ওপর আপনার অর্থবহ নিয়ন্ত্রণ আছে। প্রোফাইল সেটিংস থেকে যেকোনো সময় আপনি অ্যাকাউন্টের তথ্য দেখতে, সংশোধন বা হালনাগাদ করতে পারেন। আপনি নিজের সব তথ্যের একটি এক্সপোর্ট চাইতে পারেন, অথবা অ্যাকাউন্ট ও সংশ্লিষ্ট ব্যক্তিগত তথ্য মুছে ফেলার অনুরোধ করতে পারেন। আইনি বাধ্যবাধকতা পূরণের জন্য লেনদেনের রেকর্ডের মতো কিছু তথ্য মুছে ফেলার পরও রাখা হতে পারে।",
      bullets: [
        "নিজের ব্যক্তিগত তথ্য দেখা ও পর্যালোচনা",
        "প্রোফাইল সেটিংসে ভুল তথ্য সংশোধন",
        "তথ্য এক্সপোর্টের অনুরোধ (JSON ফরম্যাটে)",
        "অ্যাকাউন্ট ও তথ্য মুছে ফেলার অনুরোধ",
        "কিছু ধরনের তথ্য প্রক্রিয়াকরণে আপত্তি জানানো",
      ],
    },
    {
      icon: "history",
      number: "০৮",
      title: "তথ্য সংরক্ষণ",
      badge: "সংরক্ষণ",
      badgeColor: "bg-slate-100 text-slate-700",
      content:
        "আপনার অ্যাকাউন্ট সক্রিয় থাকা পর্যন্ত, অথবা সেবা দিতে যতদিন প্রয়োজন, আমরা আপনার ব্যক্তিগত তথ্য রাখি। অ্যাকাউন্ট মুছে ফেললে ৩০ দিনের মধ্যে আপনার ব্যক্তিগত প্রোফাইল তথ্য সরিয়ে ফেলা হবে। আইনি ও কর সংক্রান্ত বাধ্যবাধকতা পূরণে লেনদেনের রেকর্ড, জমার ইতিহাস ও আর্থিক তথ্য সর্বোচ্চ ৭ বছর পর্যন্ত রাখা হয়।",
      bullets: [
        "সক্রিয় অ্যাকাউন্টের তথ্য: অ্যাকাউন্ট খোলা থাকা পর্যন্ত",
        "অ্যাকাউন্ট বন্ধের ৩০ দিনের মধ্যে প্রোফাইল তথ্য মুছে ফেলা হয়",
        "লেনদেনের রেকর্ড ৭ বছর রাখা হয় (আইনি বাধ্যবাধকতা)",
        "সাপোর্টের যোগাযোগ ২ বছর রাখা হয়",
      ],
    },
    {
      icon: "child_care",
      number: "০৯",
      title: "শিশুদের গোপনীয়তা",
      badge: "বয়সসীমা",
      badgeColor: "bg-red-50 text-red-700",
      content:
        "টাস্কহাব কেবল ১৮ বছর বা তার বেশি বয়সীদের জন্য। ১৮ বছরের কম বয়সী কারও ব্যক্তিগত তথ্য আমরা জেনেশুনে সংগ্রহ, সংরক্ষণ বা প্রক্রিয়া করি না। কোনো অপ্রাপ্তবয়স্ক অ্যাকাউন্ট খুলেছে বলে জানতে পারলে আমরা তাৎক্ষণিকভাবে তা স্থগিত করব এবং সংশ্লিষ্ট সব তথ্য মুছে ফেলব।",
      bullets: [],
    },
    {
      icon: "update",
      number: "১০",
      title: "নীতির হালনাগাদ",
      badge: "পরিবর্তন",
      badgeColor: "bg-indigo-50 text-indigo-700",
      content:
        "আমাদের চর্চা বা আইনি প্রয়োজনের পরিবর্তন প্রতিফলিত করতে আমরা সময়ে সময়ে এই গোপনীয়তা নীতি হালনাগাদ করতে পারি। গুরুত্বপূর্ণ পরিবর্তন করলে কার্যকর হওয়ার অন্তত ৭ দিন আগে ইমেইল বা অ্যাপের বিজ্ঞপ্তির মাধ্যমে আপনাকে জানানো হবে। এই পাতার শীর্ষের তারিখ সবসময় সর্বশেষ সংশোধনের তারিখ দেখায়।",
      bullets: [],
    },
    {
      icon: "support_agent",
      number: "১১",
      title: "যোগাযোগ ও তথ্যের অনুরোধ",
      badge: "যোগাযোগ",
      badgeColor: "bg-secondary/10 text-secondary",
      content:
        "আপনার তথ্য-অধিকার প্রয়োগ করতে, এই নীতি নিয়ে প্রশ্ন করতে বা গোপনীয়তা-সংক্রান্ত উদ্বেগ জানাতে আমাদের সাপোর্ট হাবের মাধ্যমে যোগাযোগ করুন। গোপনীয়তা-সংক্রান্ত সব অনুরোধের উত্তর ৫ কার্যদিবসের মধ্যে দিতে আমরা চেষ্টা করি। তথ্য মুছে ফেলা বা এক্সপোর্টের আনুষ্ঠানিক অনুরোধে আপনার নিবন্ধিত ইমেইল ঠিকানা উল্লেখ করুন।",
      bullets: [],
    },
  ],
};

export function getPrivacyContent(locale: Locale): PrivacyContent {
  return locale === "bn" ? bn : en;
}
