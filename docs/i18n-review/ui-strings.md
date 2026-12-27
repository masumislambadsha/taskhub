# UI strings: English and Bangla

Every on-screen string except email templates. Groups with the most user-visible text come first. See [README](README.md) for how to review and send fixes.

2571 strings, 2 marked ⚠ where the Bangla is identical to the English (untranslated, or a name that stays the same).

## Contents

- [errors](#errors) — 139 strings
- [faqPage](#faqpage) — 66 strings
- [landing](#landing) — 121 strings
- [notifications](#notifications) — 34 strings
- [support](#support) — 82 strings
- [newTask](#newtask) — 80 strings
- [about](#about) — 54 strings
- [howItWorks](#howitworks) — 53 strings
- [buyerDeveloper](#buyerdeveloper) — 68 strings
- [auth](#auth) — 88 strings, 1 ⚠
- [trustCard](#trustcard) — 30 strings
- [settings](#settings) — 39 strings
- [contact](#contact) — 37 strings
- [dashboard](#dashboard) — 60 strings
- [buyerSubmissions](#buyersubmissions) — 35 strings
- [calls](#calls) — 34 strings
- [help](#help) — 29 strings
- [publicTask](#publictask) — 36 strings
- [verification](#verification) — 24 strings
- [taskForm](#taskform) — 24 strings
- [navigator](#navigator) — 17 strings
- [workerWithdrawals](#workerwithdrawals) — 28 strings
- [publicTasks](#publictasks) — 27 strings
- [badgesCard](#badgescard) — 18 strings
- [buyerDisputes](#buyerdisputes) — 26 strings
- [rejection](#rejection) — 23 strings
- [push](#push) — 12 strings
- [workerTask](#workertask) — 28 strings
- [bulkTasks](#bulktasks) — 19 strings
- [taskSuccess](#tasksuccess) — 20 strings
- [workerTasks](#workertasks) — 23 strings
- [coinActivity](#coinactivity) — 30 strings
- [editTask](#edittask) — 20 strings
- [blog](#blog) — 20 strings
- [leaderboard](#leaderboard) — 17 strings
- [messages](#messages) — 17 strings
- [sidebar](#sidebar) — 35 strings
- [buyerCoins](#buyercoins) — 17 strings
- [workerEarnings](#workerearnings) — 15 strings
- [common](#common) — 21 strings
- [referral](#referral) — 10 strings
- [verifyBanner](#verifybanner) — 4 strings
- [buyerTasks](#buyertasks) — 23 strings
- [withdrawalConfirm](#withdrawalconfirm) — 7 strings
- [footer](#footer) — 16 strings
- [buyerTask](#buyertask) — 20 strings
- [withdrawalActions](#withdrawalactions) — 11 strings
- [workerProfile](#workerprofile) — 20 strings
- [validation](#validation) — 8 strings
- [buyerProfile](#buyerprofile) — 21 strings
- [emailBanner](#emailbanner) — 4 strings
- [workerSubmissions](#workersubmissions) — 12 strings
- [offline](#offline) — 2 strings
- [notFound](#notfound) — 5 strings
- [status](#status) — 20 strings
- [errorPage](#errorpage) — 5 strings
- [translate](#translate) — 5 strings
- [buyerPayments](#buyerpayments) — 9 strings
- [countdown](#countdown) — 4 strings
- [nav](#nav) — 13 strings
- [bell](#bell) — 4 strings
- [recommended](#recommended) — 4 strings
- [paymentReturn](#paymentreturn) — 1 strings
- [payoutMethods](#payoutmethods) — 5 strings
- [adminFraud](#adminfraud) — 70 strings
- [adminSettings](#adminsettings) — 36 strings
- [adminLedger](#adminledger) — 61 strings
- [adminDisputes](#admindisputes) — 63 strings
- [adminStats](#adminstats) — 71 strings
- [adminSecurity](#adminsecurity) — 31 strings
- [adminWithdrawals](#adminwithdrawals) — 40 strings
- [adminUsers](#adminusers) — 44 strings
- [adminReferrals](#adminreferrals) — 31 strings, 1 ⚠
- [adminAiSpend](#adminaispend) — 27 strings
- [adminAudit](#adminaudit) — 31 strings
- [adminTasks](#admintasks) — 36 strings
- [adminSupport](#adminsupport) — 46 strings
- [adminProfile](#adminprofile) — 31 strings
- [adminWorkerApplications](#adminworkerapplications) — 24 strings
- [adminCategories](#admincategories) — 26 strings
- [adminActivity](#adminactivity) — 22 strings
- [adminDashboard](#admindashboard) — 13 strings
- [adminOutbox](#adminoutbox) — 16 strings
- [adminPaymentEvents](#adminpaymentevents) — 19 strings
- [adminSubmissions](#adminsubmissions) — 15 strings
- [adminLayout](#adminlayout) — 6 strings
- [adminPayments](#adminpayments) — 13 strings

## errors

139 strings, 6835 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `errors.INSUFFICIENT_COINS` | You don't have enough coins for this. | এর জন্য আপনার যথেষ্ট কয়েন নেই। |
| `errors.UNAUTHORIZED` | Please sign in to continue. | চালিয়ে যেতে সাইন ইন করুন। |
| `errors.FORBIDDEN` | You don't have permission to do that. | এটি করার অনুমতি আপনার নেই। |
| `errors.NOT_FOUND` | We couldn't find that. | এটি খুঁজে পাওয়া যায়নি। |
| `errors.RATE_LIMITED` | Too many requests. Please wait a moment and try again. | অনেক বেশি অনুরোধ। একটু অপেক্ষা করে আবার চেষ্টা করুন। |
| `errors.VALIDATION_FAILED` | Some of the details are not valid. | কিছু তথ্য সঠিক নয়। |
| `errors.DAILY_LIMIT_REACHED` | Daily limit reached. It resets at midnight, Dhaka time. | দৈনিক সীমা শেষ। ঢাকার সময় মধ্যরাতে এটি নতুন হবে। |
| `errors.UNKNOWN` | Something went wrong. Please try again. | কিছু একটা ভুল হয়েছে। আবার চেষ্টা করুন। |
| `errors.DEVICE_NOT_ALLOWED` | This task can't be done on this kind of device. | এই ধরনের ডিভাইসে এই টাস্ক করা যাবে না। |
| `errors.LEVEL_TOO_LOW` | Your level is too low for this task. | এই টাস্কের জন্য আপনার লেভেল যথেষ্ট নয়। |
| `errors.BATCH_INVALID` | Some rows have errors. Nothing was posted. | কিছু সারিতে ভুল আছে। কিছুই পোস্ট হয়নি। |
| `errors.INVALID_JSON` | That request could not be read. Please try again. | অনুরোধটি পড়া যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন। |
| `errors.INVALID_TOKEN` | Your sign-in is no longer valid. Please sign in again. | আপনার সাইন-ইন আর বৈধ নেই। অনুগ্রহ করে আবার সাইন ইন করুন। |
| `errors.EMAIL_NOT_VERIFIED` | Confirm your email address first. We sent you a link; you can ask for another one at the top of the page. | আগে আপনার ইমেইল ঠিকানা নিশ্চিত করুন। আমরা একটি লিংক পাঠিয়েছি; পাতার উপরে গিয়ে আরেকটি চেয়ে নিতে পারেন। |
| `errors.VERIFICATION_TOKEN_INVALID` | This verification link is invalid, was already used, or has expired. Sign in and ask for a new one. | এই যাচাই লিংকটি অবৈধ, আগেই ব্যবহার করা হয়েছে, অথবা মেয়াদোত্তীর্ণ। সাইন ইন করে নতুন একটি চেয়ে নিন। |
| `errors.ALREADY_VERIFIED` | Your email address is already confirmed. | আপনার ইমেইল ঠিকানা আগেই নিশ্চিত করা হয়েছে। |
| `errors.ACCOUNT_SUSPENDED` | This account has been suspended. | এই অ্যাকাউন্টটি স্থগিত করা হয়েছে। |
| `errors.INVALID_CREDENTIALS` | The email or password is not right. | ইমেইল বা পাসওয়ার্ড সঠিক নয়। |
| `errors.EMAIL_REQUIRED` | Please enter your email address. | অনুগ্রহ করে আপনার ইমেইল ঠিকানা লিখুন। |
| `errors.RESET_TOKEN_INVALID` | This reset link is invalid or has expired. Ask for a new one. | এই রিসেট লিংকটি অবৈধ বা মেয়াদোত্তীর্ণ। নতুন একটি চেয়ে নিন। |
| `errors.CURRENT_PASSWORD_INCORRECT` | Your current password is incorrect. | আপনার বর্তমান পাসওয়ার্ড সঠিক নয়। |
| `errors.NO_PASSWORD_SET` | This account has no password set, so it cannot be changed here. | এই অ্যাকাউন্টে কোনো পাসওয়ার্ড সেট করা নেই, তাই এখানে পরিবর্তন করা যাবে না। |
| `errors.NAME_REQUIRED` | Please enter a name. | অনুগ্রহ করে একটি নাম লিখুন। |
| `errors.TRUST_WORKERS_ONLY` | Only workers have a trust level. | শুধু কর্মীদের ট্রাস্ট লেভেল থাকে। |
| `errors.ESCROW_OUT_OF_BALANCE` | This task's escrow does not add up. Please contact support. | এই টাস্কের এসক্রো হিসাব মিলছে না। অনুগ্রহ করে সাপোর্টের সাথে যোগাযোগ করুন। |
| `errors.REWARD_LOCKED` | A worker has already opened this task, so you can no longer lower its reward. | একজন কর্মী ইতিমধ্যে এই টাস্কটি খুলেছেন, তাই আপনি আর এর পুরস্কার কমাতে পারবেন না। |
| `errors.TASK_NOT_DELETABLE` | This task cannot be deleted, or it no longer exists. | এই টাস্কটি মুছে ফেলা যাবে না, অথবা এটি আর নেই। |
| `errors.TASK_FINISHED` | This task has ended and its coins went back, so it can no longer be changed. | এই টাস্ক শেষ হয়ে গেছে এবং এর কয়েন ফেরত গেছে, তাই এটি আর বদলানো যাবে না। |
| `errors.SEARCH_TOO_SHORT` | Type at least 2 characters to search. | খুঁজতে অন্তত ২টি অক্ষর লিখুন। |
| `errors.AI_UNAVAILABLE` | The AI assistant is not available right now. Please try again later. | এআই সহকারী এখন পাওয়া যাচ্ছে না। অনুগ্রহ করে পরে চেষ্টা করুন। |
| `errors.AI_FAILED` | The AI could not answer this time. Please try again. | এআই এবার উত্তর দিতে পারেনি। অনুগ্রহ করে আবার চেষ্টা করুন। |
| `errors.DAILY_CAP` | Daily limit reached. It resets at midnight, Dhaka time. | দৈনিক সীমা শেষ। ঢাকার সময় মধ্যরাতে এটি নতুন হবে। |
| `errors.TOO_FAST` | Spend a little more time on this task first. You can submit in {seconds, number} seconds. | আগে এই টাস্কে আরও একটু সময় দিন। আপনি {seconds, number} সেকেন্ড পরে জমা দিতে পারবেন। |
| `errors.TASK_NOT_AVAILABLE` | This task is not available. | এই টাস্কটি এখন পাওয়া যাচ্ছে না। |
| `errors.SUBMISSION_PENDING` | You already have a submission waiting for review on this task. | এই টাস্কে আপনার একটি সাবমিশন ইতিমধ্যে রিভিউয়ের অপেক্ষায় আছে। |
| `errors.TASK_FULL` | All the slots on this task are taken. | এই টাস্কের সব স্লট পূর্ণ হয়ে গেছে। |
| `errors.INVALID_ACTION` | That action is not valid. | এই কাজটি বৈধ নয়। |
| `errors.WORKER_MISSING` | The worker's account no longer exists. | কর্মীর অ্যাকাউন্টটি আর নেই। |
| `errors.BUYER_MISSING` | The buyer's account no longer exists. | ক্রেতার অ্যাকাউন্টটি আর নেই। |
| `errors.APPEAL_WINDOW_CLOSED` | The time to appeal this rejection has ended. | এই বাতিলের বিরুদ্ধে আপিলের সময় শেষ হয়ে গেছে। |
| `errors.ALREADY_APPEALED` | This rejection has already been appealed. | এই বাতিলের বিরুদ্ধে ইতিমধ্যে আপিল করা হয়েছে। |
| `errors.APPEAL_TOO_SHORT` | Explain why the rejection is unfair (at least 30 characters). | বাতিলটি কেন অন্যায্য তা বুঝিয়ে লিখুন (অন্তত ৩০টি অক্ষর)। |
| `errors.TOO_MANY_APPEALS` | You can have at most 3 appeals open at once. | একসাথে সর্বোচ্চ ৩টি আপিল খোলা রাখা যায়। |
| `errors.INVALID_EVIDENCE` | Evidence can be up to 5 image links. | প্রমাণ হিসেবে সর্বোচ্চ ৫টি ছবির লিংক দেওয়া যাবে। |
| `errors.REPLY_WINDOW_CLOSED` | The 48 hours to reply have ended. | উত্তর দেওয়ার ৪৮ ঘণ্টা শেষ হয়ে গেছে। |
| `errors.ALREADY_REPLIED` | You have already replied. | আপনি ইতিমধ্যে উত্তর দিয়েছেন। |
| `errors.REPLY_TOO_SHORT` | Write at least 30 characters. | অন্তত ৩০টি অক্ষর লিখুন। |
| `errors.BELOW_MINIMUM` | This is below the minimum withdrawal. | এটি সর্বনিম্ন উত্তোলনের চেয়ে কম। |
| `errors.WEEKLY_LIMIT_REACHED` | This is over your weekly withdrawal limit. | এটি আপনার সাপ্তাহিক উত্তোলনের সীমা ছাড়িয়ে যায়। |
| `errors.EMAIL_SEND_FAILED` | We could not send the email. Please try again. | ইমেইল পাঠানো যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন। |
| `errors.TRANSACTION_ID_REQUIRED` | Enter the bKash, Nagad or bank transaction ID. | বিকাশ, নগদ বা ব্যাংকের লেনদেন আইডি লিখুন। |
| `errors.CANNOT_CANCEL` | This request can no longer be cancelled. | এই অনুরোধটি আর বাতিল করা যাবে না। |
| `errors.WORKER_INSUFFICIENT_COINS` | The worker no longer has enough coins for this. | কর্মীর কাছে এর জন্য আর যথেষ্ট কয়েন নেই। |
| `errors.REASON_REQUIRED` | A reason of at least 5 characters is required. | অন্তত ৫টি অক্ষরের একটি কারণ দিতে হবে। |
| `errors.REJECT_REASON_REQUIRED` | Tell the worker why: write a reason of at least 10 characters. | কর্মীকে কারণটি জানান: অন্তত ১০টি অক্ষরে লিখুন। |
| `errors.ALREADY_DECIDED` | A decision has already been made. | এ বিষয়ে ইতিমধ্যে সিদ্ধান্ত নেওয়া হয়েছে। |
| `errors.WORKER_CAN_STILL_ANSWER` | The worker still has time to add their side. Until then you can only decide for the worker. | কর্মীর হাতে এখনো নিজের পক্ষ যোগ করার সময় আছে। তার আগে আপনি শুধু কর্মীর পক্ষে সিদ্ধান্ত দিতে পারবেন। |
| `errors.APPLICATION_INCOMPLETE` | Your application is missing some details. | আপনার আবেদনে কিছু তথ্য বাকি আছে। |
| `errors.TOO_MANY_ATTEMPTS` | You have used all 3 attempts. Please contact support. | আপনি ৩টি সুযোগই ব্যবহার করে ফেলেছেন। অনুগ্রহ করে সাপোর্টের সাথে যোগাযোগ করুন। |
| `errors.APPLICATION_NOT_SUBMITTABLE` | Your application cannot be submitted right now. | আপনার আবেদন এখন জমা দেওয়া যাবে না। |
| `errors.APPLICATION_NOT_EDITABLE` | Your application cannot be edited right now. | আপনার আবেদন এখন সম্পাদনা করা যাবে না। |
| `errors.FILE_REQUIRED` | Please attach a file. | অনুগ্রহ করে একটি ফাইল যুক্ত করুন। |
| `errors.IMAGE_TOO_LARGE` | The picture is too big. It can have up to 4 MB and 50 megapixels. | ছবিটি অনেক বড়। সর্বোচ্চ ৪ এমবি ও ৫০ মেগাপিক্সেল হতে পারে। |
| `errors.IMAGE_TYPE_NOT_ALLOWED` | Only JPEG, PNG, GIF or WebP images are allowed. | শুধু JPEG, PNG, GIF বা WebP ছবি দেওয়া যাবে। |
| `errors.IMAGE_UNREADABLE` | This picture cannot be opened. It may be damaged. Please choose another one. | এই ছবিটি খোলা যাচ্ছে না। ফাইলটি হয়তো নষ্ট। অনুগ্রহ করে অন্য একটি ছবি দিন। |
| `errors.UPLOAD_FAILED` | The upload failed. Please try again. | আপলোড ব্যর্থ হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন। |
| `errors.DEMO_READ_ONLY` | The demo admin account is read-only. | ডেমো অ্যাডমিন অ্যাকাউন্টটি শুধু দেখার জন্য। |
| `errors.DEMO_ACCOUNT_SHARED` | This is a shared demo account, so its name, photo and password cannot be changed. | এটি সবার ব্যবহারের ডেমো অ্যাকাউন্ট, তাই এর নাম, ছবি ও পাসওয়ার্ড বদলানো যায় না। |
| `errors.DEMO_NO_PERSONAL_DETAILS` | Every visitor shares this demo account, so it takes no personal details such as a phone number or an ID. Sign up for free to try this. | এই ডেমো অ্যাকাউন্ট সবাই ব্যবহার করেন, তাই এখানে ফোন নম্বর বা পরিচয়পত্রের মতো ব্যক্তিগত তথ্য নেওয়া হয় না। নিজে চেষ্টা করতে বিনা খরচে সাইন আপ করুন। |
| `errors.INVALID_PACKAGE` | That coin package does not exist. | এই কয়েন প্যাকেজটি নেই। |
| `errors.INVALID_GATEWAY` | That payment method is not available. | এই পেমেন্ট পদ্ধতিটি পাওয়া যাচ্ছে না। |
| `errors.PAYMENT_NOT_VERIFIED` | We could not verify the payment yet. Please try again shortly. | পেমেন্টটি এখনও যাচাই করা যায়নি। একটু পরে আবার চেষ্টা করুন। |
| `errors.MESSAGE_REQUIRED` | Write a short message for support. | সাপোর্টের জন্য একটি ছোট বার্তা লিখুন। |
| `errors.REJECTION_FINAL` | This rejection is already final. | এই বাতিলটি ইতিমধ্যে চূড়ান্ত। |
| `errors.SERVICE_UNAVAILABLE` | The service is temporarily unavailable. You are still signed in. Please try again in a moment. | সেবাটি সাময়িকভাবে পাওয়া যাচ্ছে না। আপনি এখনও সাইন ইন আছেন। একটু পরে আবার চেষ্টা করুন। |
| `errors.WORKER_NOT_APPROVED` | {status, select, pending {Your application is being reviewed. You can start earning once it is approved.} rejected {Your application was not approved. Open Verification to fix it and apply again.} other {Finish your verification to start earning.}} | {status, select, pending {আপনার আবেদন রিভিউ করা হচ্ছে। অনুমোদিত হলে আপনি আয় শুরু করতে পারবেন।} rejected {আপনার আবেদন অনুমোদিত হয়নি। যাচাইকরণ পাতা খুলে ঠিক করে আবার আবেদন করুন।} other {আয় শুরু করতে আপনার যাচাইকরণ শেষ করুন।}} |
| `errors.INVALID_DECISION` | Choose approve or reject. | অনুমোদন বা প্রত্যাখ্যান বেছে নিন। |
| `errors.REPLAY_FAILED` | Could not replay this payment event. Try again. | এই পেমেন্ট ইভেন্ট আবার চালানো যায়নি। আবার চেষ্টা করুন। |
| `errors.INVALID_ROLE` | Choose a valid role. | একটি সঠিক ভূমিকা বেছে নিন। |
| `errors.INVALID_STATUS` | Choose a valid status. | একটি সঠিক স্ট্যাটাস বেছে নিন। |
| `errors.NOTHING_TO_UPDATE` | There is nothing to change. | পরিবর্তন করার মতো কিছু নেই। |
| `errors.CANNOT_CHANGE_SELF` | You can't change your own role or status. | আপনি নিজের ভূমিকা বা স্ট্যাটাস বদলাতে পারবেন না। |
| `errors.CANNOT_ADJUST_SELF` | You can't change your own balance. Ask another admin. | আপনি নিজের ব্যালেন্স বদলাতে পারবেন না। অন্য একজন অ্যাডমিনকে বলুন। |
| `errors.USER_INSUFFICIENT_COINS` | This user doesn't have that many coins. | এই ব্যবহারকারীর কাছে এত কয়েন নেই। |
| `errors.CANNOT_DELETE_SELF` | You can't delete your own account. | আপনি নিজের অ্যাকাউন্ট মুছতে পারবেন না। |
| `errors.MFA_RESET_SELF` | Ask another admin to reset your two-factor. | আপনার টু-ফ্যাক্টর রিসেট করতে অন্য একজন অ্যাডমিনকে বলুন। |
| `errors.MFA_NOT_SET_UP` | No two-factor is set up for that account | ওই অ্যাকাউন্টে টু-ফ্যাক্টর চালু করা নেই |
| `errors.DISPUTE_DECISION_INVALID` | Choose a winner (worker or buyer) and write a note. | বিজয়ী (ওয়ার্কার বা ক্রেতা) বেছে নিন এবং একটি নোট লিখুন। |
| `errors.LINK_EXPIRED` | This link has expired. Open the application again. | এই লিংকের মেয়াদ শেষ হয়ে গেছে। আবেদনটি আবার খুলুন। |
| `errors.CATEGORY_EXISTS` | That category already exists. | এই ক্যাটাগরি আগে থেকেই আছে। |
| `errors.INVALID_FLAG_STATUS` | Choose dismiss or confirm. | বাতিল বা নিশ্চিত করা বেছে নিন। |
| `errors.SUPPORT_REPLY_INVALID` | Write a reply of 2 to 2000 characters. | ২ থেকে ২০০০ অক্ষরের উত্তর লিখুন। |
| `errors.TICKET_CLOSED` | This ticket is closed. Reopen it before replying. | এই টিকিট বন্ধ। উত্তর দেওয়ার আগে আবার খুলুন। |
| `errors.TICKET_CLOSED_FOR_USER` | This request is resolved. Open a new request if you still need help. | এই অনুরোধটি সমাধান হয়েছে। আরও সাহায্য লাগলে নতুন অনুরোধ খুলুন। |
| `errors.TICKET_FOLLOW_UP_LIMIT` | This request has reached its limit of messages. Open a new request. | এই অনুরোধে বার্তার সীমা পূর্ণ হয়েছে। নতুন অনুরোধ খুলুন। |
| `errors.SETTINGS_INVALID` | Some settings are not valid. Check the highlighted fields. | কিছু সেটিং সঠিক নয়। চিহ্নিত ঘরগুলো দেখুন। |
| `errors.SETTINGS_CONFLICT` | Someone else changed these settings. Reload and try again. | অন্য কেউ এই সেটিং বদলেছেন। পেজ রিলোড করে আবার চেষ্টা করুন। |
| `errors.MFA_ALREADY_SET_UP` | Two-factor is already set up. | টু-ফ্যাক্টর আগেই চালু করা আছে। |
| `errors.MFA_LOCKED` | Too many wrong codes. Try again later. | অনেকবার ভুল কোড দেওয়া হয়েছে। পরে আবার চেষ্টা করুন। |
| `errors.MFA_CODE_WRONG` | That code is not right. | কোডটি সঠিক নয়। |
| `errors.INVALID_LIMIT` | The limit must be a whole number above zero. | সীমা অবশ্যই শূন্যের চেয়ে বড় একটি পূর্ণসংখ্যা হতে হবে। |
| `errors.TOKEN_FAILED` | Could not start the live connection. Try again. | লাইভ সংযোগ শুরু করা যায়নি। আবার চেষ্টা করুন। |
| `errors.INVALID_SIGNATURE` | The signature is not valid. | স্বাক্ষর সঠিক নয়। |
| `errors.PAYMENT_NOT_FOUND` | Payment not found, or it is already confirmed. | পেমেন্ট পাওয়া যায়নি, অথবা আগেই নিশ্চিত করা হয়েছে। |
| `errors.WITHDRAWAL_FROZEN` | This withdrawal is frozen because the account was banned together with a linked group. | অ্যাকাউন্টটি সংযুক্ত গ্রুপসহ নিষিদ্ধ হওয়ায় এই উত্তোলন আটকে আছে। |
| `errors.NOTE_TOO_SHORT` | Write a note of at least 10 characters | অন্তত ১০ অক্ষরের একটি নোট লিখুন |
| `errors.FLAG_NOT_A_GROUP` | Only a shared-device or self-dealing flag links accounts | শুধু একই ডিভাইস বা নিজের সঙ্গে লেনদেনের সতর্কতাতেই একাধিক অ্যাকাউন্ট যুক্ত থাকে |
| `errors.GROUP_TOO_LARGE` | This group has too many accounts for one step. Review the flags one by one. | এই দলে অ্যাকাউন্ট অনেক বেশি, তাই একবারে কিছু করা যাবে না। পতাকাগুলো একটি একটি করে দেখুন। |
| `errors.GROUP_INCLUDES_YOU` | One of these accounts is yours, so you can only dismiss the group | এই অ্যাকাউন্টগুলোর একটি আপনার, তাই আপনি কেবল দলটি খারিজ করতে পারবেন |
| `errors.GROUP_CHANGED` | This group has changed since you opened it. Look at the accounts again. | আপনি খোলার পর এই দলটি বদলে গেছে। অ্যাকাউন্টগুলো আবার দেখে নিন। |
| `errors.MFA_SETUP_NOT_STARTED` | Start the setup first | আগে সেট আপ শুরু করুন |
| `errors.MFA_SETUP_REQUIRED` | Set up two-factor authentication to use the admin area | অ্যাডমিন এলাকা ব্যবহার করতে টু-ফ্যাক্টর চালু করুন |
| `errors.MFA_REQUIRED` | Enter your two-factor code to continue | এগিয়ে যেতে আপনার টু-ফ্যাক্টর কোড লিখুন |
| `errors.STEP_UP_REQUIRED` | Enter your two-factor code to confirm this action | কাজটি নিশ্চিত করতে আপনার টু-ফ্যাক্টর কোড লিখুন |
| `errors.MFA_NOT_CONFIGURED` | Two-factor is not configured on the server (MFA_ENCRYPTION_KEY is missing or invalid) | সার্ভারে টু-ফ্যাক্টর চালু করা নেই (MFA_ENCRYPTION_KEY নেই, অথবা ভুল) |
| `errors.MFA_NOT_NEEDED` | Two-factor is not required for this account | এই অ্যাকাউন্টে টু-ফ্যাক্টর লাগে না |
| `errors.WITHDRAWAL_ALREADY_CONFIRMED` | Not found, or already confirmed | অনুরোধটি পাওয়া যায়নি, অথবা আগেই নিশ্চিত করা হয়েছে |
| `errors.CONFIRM_LINK_INVALID` | This confirmation link is not valid | নিশ্চিত করার এই লিংকটি সঠিক নয় |
| `errors.CONFIRM_LINK_EXPIRED` | This link has expired. Ask for a new one. | এই লিংকের মেয়াদ শেষ। নতুন একটি লিংক নিন। |
| `errors.FILE_TOO_LARGE` | The file is larger than 4 MB. | ফাইলটি ৪ এমবির চেয়ে বড়। |
| `errors.DOCUMENT_TYPE_NOT_ALLOWED` | Upload a JPG, PNG or WebP image (a PDF is also fine for the ID document). | JPG, PNG বা WebP ছবি দিন (পরিচয়পত্রের জন্য PDF-ও চলবে)। |
| `errors.PAYMENT_START_FAILED` | The payment could not be started. Try again, or choose another way to pay. | পেমেন্ট শুরু করা যায়নি। আবার চেষ্টা করুন, অথবা অন্য উপায়ে পেমেন্ট করুন। |
| `errors.IDEA_TOO_SHORT` | Describe the idea in a few words | কয়েকটি শব্দে আপনার ভাবনাটি লিখুন |
| `errors.TOO_MANY_TEMPLATES` | You cannot keep more templates. Delete one first. | আর টেমপ্লেট রাখা যাবে না। আগে একটি মুছে দিন। |
| `errors.API_KEY_LIMIT` | You already have 5 active keys. Revoke one first. | আপনার ৫টি চালু কী আছে। আগে একটি বাতিল করুন। |
| `errors.API_KEY_SCOPES` | Choose at least one thing the key may do. | কী দিয়ে কী করা যাবে, তার অন্তত একটি বেছে নিন। |
| `errors.API_KEY_NAME` | Give the key a name of up to 60 characters. | কী-টির একটি নাম দিন, সর্বোচ্চ ৬০ অক্ষর। |
| `errors.WEBHOOK_URL_INVALID` | That is not a valid web address. | এই ওয়েব ঠিকানাটি সঠিক নয়। |
| `errors.WEBHOOK_URL_HTTPS` | The address must start with https://. | ঠিকানাটি https:// দিয়ে শুরু হতে হবে। |
| `errors.WEBHOOK_URL_CREDENTIALS` | The address must not contain a username or password. | ঠিকানায় ব্যবহারকারীর নাম বা পাসওয়ার্ড রাখা যাবে না। |
| `errors.WEBHOOK_URL_NOT_ALLOWED` | That address cannot be used. It must be one that can be reached from the internet. | এই ঠিকানা ব্যবহার করা যাবে না। এটি ইন্টারনেট থেকে খোলা যায় এমন ঠিকানা হতে হবে। |
| `errors.WEBHOOK_EVENTS` | Choose at least one event. | অন্তত একটি ঘটনা বেছে নিন। |
| `errors.WEBHOOK_LIMIT` | You already have 5 webhooks. Remove one first. | আপনার ৫টি ওয়েবহুক আছে। আগে একটি সরান। |
| `errors.REQUEST_IN_PROGRESS` | We are still working on your first click. Wait a moment, then look again. | আপনার প্রথম ক্লিকের কাজ এখনো চলছে। একটু অপেক্ষা করে আবার দেখুন। |
| `errors.IDEMPOTENCY_KEY_REUSED` | The page still remembers an earlier request. Reload the page and try again. | পেজটি আগের একটি অনুরোধ মনে রেখেছে। পেজটি রিলোড করে আবার চেষ্টা করুন। |
| `errors.IDEMPOTENCY_KEY_INVALID` | The page sent a wrong request. Reload the page and try again. | পেজটি ভুল অনুরোধ পাঠিয়েছে। পেজটি রিলোড করে আবার চেষ্টা করুন। |
| `errors.TRANSLATE_TOO_LONG` | This task is too long to translate. | এই টাস্কটি অনুবাদ করার পক্ষে খুব বড়। |
| `errors.PASSKEY_FAILED` | The passkey did not work. Try again, or use a code. | পাসকি কাজ করেনি। আবার চেষ্টা করুন, অথবা কোড ব্যবহার করুন। |
| `errors.PASSKEY_LIMIT` | You already have 5 passkeys. Remove one first. | আপনার ইতিমধ্যে ৫টি পাসকি আছে। আগে একটি সরান। |

## faqPage

66 strings, 6650 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `faqPage.eyebrow` | Help Center | সহায়তা কেন্দ্র |
| `faqPage.titleA` | Got questions? | প্রশ্ন আছে? |
| `faqPage.titleB` | We have answers. | আমাদের কাছে উত্তর আছে। |
| `faqPage.subtitle` | Everything you need to know about TaskHub. Can't find what you're looking for? | TaskHub সম্পর্কে যা জানা দরকার সবই এখানে। যা খুঁজছেন তা পাচ্ছেন না? |
| `faqPage.contactSupport` | Contact support. | সাপোর্টে যোগাযোগ করুন। |
| `faqPage.questions` | {count, plural, one {{n} question} other {{n} questions}} | {count, plural, one {{n}টি প্রশ্ন} other {{n}টি প্রশ্ন}} |
| `faqPage.stillTitle` | Still have questions? | এখনও প্রশ্ন আছে? |
| `faqPage.stillBody` | Our support team is ready to help. You can also check the How It Works page for a full walkthrough of the platform. | আমাদের সাপোর্ট টিম সাহায্য করতে প্রস্তুত। প্ল্যাটফর্মের পূর্ণ ধারণা পেতে "কীভাবে কাজ করে" পেজটিও দেখতে পারেন। |
| `faqPage.contact` | Contact Support | সাপোর্টে যোগাযোগ |
| `faqPage.how` | How It Works | কীভাবে কাজ করে |
| `faqPage.categories.started.label` | Getting Started | শুরু করা |
| `faqPage.categories.started.desc` | New here? Start with the basics. | নতুন? প্রাথমিক বিষয় দিয়ে শুরু করুন। |
| `faqPage.categories.workers.label` | For Workers | কর্মীদের জন্য |
| `faqPage.categories.workers.desc` | Everything about completing tasks and earning. | টাস্ক সম্পন্ন করা ও আয় নিয়ে সবকিছু। |
| `faqPage.categories.buyers.label` | For Buyers | ক্রেতাদের জন্য |
| `faqPage.categories.buyers.desc` | Posting tasks and managing submissions. | টাস্ক পোস্ট করা ও সাবমিশন পরিচালনা। |
| `faqPage.categories.payments.label` | Payments & Security | পেমেন্ট ও নিরাপত্তা |
| `faqPage.categories.payments.desc` | Coins, withdrawals, and keeping your account safe. | কয়েন, উত্তোলন এবং অ্যাকাউন্ট নিরাপদ রাখা। |
| `faqPage.items.started.account.q` | How do I create an account? | কীভাবে অ্যাকাউন্ট খুলব? |
| `faqPage.items.started.account.a` | Click 'Sign up' in the top navigation, choose your role (Worker or Buyer), fill in your details, and you're in. Workers start with {worker} free coins; buyers start with {buyer} coins to try the platform. | উপরের মেনু থেকে 'সাইন আপ' চাপুন, আপনার ভূমিকা (কর্মী বা ক্রেতা) বেছে নিন, তথ্য দিন — ব্যস, হয়ে গেল। কর্মীরা {worker}টি বিনামূল্যের কয়েন নিয়ে শুরু করেন; প্ল্যাটফর্ম চেষ্টা করে দেখতে ক্রেতারা শুরু করেন {buyer}টি কয়েন নিয়ে। |
| `faqPage.items.started.roles.q` | What is the difference between a Worker and a Buyer? | কর্মী ও ক্রেতার মধ্যে পার্থক্য কী? |
| `faqPage.items.started.roles.a` | Buyers post tasks and fund them with coins. Workers browse available tasks, complete them, and earn coins that can be withdrawn as real cash. You can only hold one role per account. | ক্রেতারা টাস্ক পোস্ট করেন এবং কয়েন দিয়ে তার খরচ মেটান। কর্মীরা উপলব্ধ টাস্ক দেখে সম্পন্ন করেন এবং কয়েন আয় করেন, যা আসল টাকা হিসেবে তোলা যায়। একটি অ্যাকাউন্টে একটি ভূমিকাই থাকতে পারে। |
| `faqPage.items.started.free.q` | Is TaskHub free to join? | TaskHub-এ যোগ দিতে কি টাকা লাগে? |
| `faqPage.items.started.free.a` | Yes, registration is completely free for both workers and buyers. Buyers purchase coins to fund tasks; workers earn coins by completing them. There are no monthly fees or subscriptions. | না, কর্মী ও ক্রেতা দুজনের জন্যই নিবন্ধন সম্পূর্ণ বিনামূল্যে। ক্রেতারা টাস্কের খরচ মেটাতে কয়েন কেনেন; কর্মীরা টাস্ক সম্পন্ন করে কয়েন আয় করেন। কোনো মাসিক ফি বা সাবস্ক্রিপশন নেই। |
| `faqPage.items.started.countries.q` | What countries are supported? | কোন কোন দেশ সমর্থিত? |
| `faqPage.items.started.countries.a` | You can sign up from anywhere you can reach the site. Payment methods vary by region — Stripe takes international card payments, while bKash and SSLCommerz serve Bangladesh specifically. | সাইটে প্রবেশ করতে পারলে যেকোনো জায়গা থেকে সাইন আপ করা যায়। পেমেন্ট পদ্ধতি অঞ্চলভেদে আলাদা — Stripe আন্তর্জাতিক কার্ড পেমেন্ট নেয়, আর বিকাশ ও SSLCommerz বিশেষভাবে বাংলাদেশের জন্য। |
| `faqPage.items.started.role.q` | Can I change my role after signing up? | সাইন আপের পর কি ভূমিকা বদলানো যায়? |
| `faqPage.items.started.role.a` | No, your role is set at registration. If you need a different role, you will need to create a separate account with a different email address. | না, নিবন্ধনের সময়ই ভূমিকা ঠিক হয়ে যায়। অন্য ভূমিকা দরকার হলে ভিন্ন ইমেইল দিয়ে আলাদা অ্যাকাউন্ট খুলতে হবে। |
| `faqPage.items.workers.find.q` | How do I find and complete tasks? | কীভাবে টাস্ক খুঁজে সম্পন্ন করব? |
| `faqPage.items.workers.find.a` | Go to Worker Dashboard and click Browse Tasks. Filter by category, payout, or deadline. Click a task to read the full instructions, then submit your proof of completion before the deadline. | কর্মী ড্যাশবোর্ডে গিয়ে "টাস্ক দেখুন" চাপুন। ক্যাটেগরি, পাওনা বা শেষ তারিখ দিয়ে ফিল্টার করুন। একটি টাস্কে ক্লিক করে পূর্ণ নির্দেশনা পড়ুন, তারপর শেষ তারিখের আগে কাজের প্রমাণ জমা দিন। |
| `faqPage.items.workers.withdraw.q` | How do I withdraw my earnings? | আমার আয় কীভাবে তুলব? |
| `faqPage.items.workers.withdraw.a` | You need at least {min} coins to request a withdrawal. Go to Worker → Withdrawals, enter the amount, choose how you want to be paid (bKash, Nagad or bank transfer), and submit. We email you a confirmation link that works for {minutes} minutes; once you confirm, our admin team reviews the request and pays it out. | উত্তোলনের অনুরোধ করতে অন্তত {min} কয়েন লাগবে। কর্মী → উত্তোলন-এ গিয়ে পরিমাণ লিখুন, কীভাবে টাকা পেতে চান (বিকাশ, নগদ বা ব্যাংক ট্রান্সফার) বেছে নিন এবং জমা দিন। আমরা আপনাকে একটি নিশ্চিতকরণ লিংক ইমেইল করি, যা {minutes} মিনিট কাজ করে; আপনি নিশ্চিত করলে আমাদের অ্যাডমিন টিম অনুরোধটি রিভিউ করে পরিশোধ করে। |
| `faqPage.items.workers.rate.q` | What is the coin withdrawal rate? | কয়েন উত্তোলনের হার কত? |
| `faqPage.items.workers.rate.a` | Workers withdraw at a rate of {withdrawRate} coins = $1 USD, so the {min}-coin minimum is ${minUsd}. There are no additional withdrawal fees. | কর্মীরা {withdrawRate} কয়েন = $১ ইউএসডি হারে তোলেন, তাই ন্যূনতম {min} কয়েনের মান ${minUsd}। উত্তোলনে কোনো বাড়তি ফি নেই। |
| `faqPage.items.workers.limits.q` | Is there a limit on withdrawals? | উত্তোলনের কি কোনো সীমা আছে? |
| `faqPage.items.workers.limits.a` | Yes. At the lowest level you can withdraw up to {daily} coins in 24 hours and {weekly} coins in 7 days. The limits grow as your level rises. | হ্যাঁ। সবচেয়ে নিচের স্তরে আপনি ২৪ ঘণ্টায় {daily} কয়েন এবং ৭ দিনে {weekly} কয়েন পর্যন্ত তুলতে পারেন। স্তর বাড়লে সীমাও বাড়ে। |
| `faqPage.items.workers.rejected.q` | What happens if my submission is rejected? | আমার সাবমিশন বাতিল হলে কী হবে? |
| `faqPage.items.workers.rejected.a` | You will not earn coins for rejected submissions. The buyer has to tell you why, and you can appeal when the reason is unfair. Read the reason carefully and use it for your next tasks. Repeated rejections lower your approval rate, which is part of your level. | বাতিল সাবমিশনের জন্য কোনো কয়েন পাবেন না। ক্রেতাকে কারণ জানাতেই হয়, আর কারণটি অন্যায্য মনে হলে আপনি আপিল করতে পারেন। কারণটি মন দিয়ে পড়ুন এবং পরের টাস্কে কাজে লাগান। বারবার বাতিল হলে আপনার অনুমোদনের হার কমে, যা আপনার স্তরের অংশ। |
| `faqPage.items.workers.earn.q` | Is there a limit to how much I can earn? | আমি কত আয় করতে পারব, তার কি কোনো সীমা আছে? |
| `faqPage.items.workers.earn.a` | There is a daily limit that depends on your level (it resets at midnight, Dhaka time): New {cap0}, Regular {cap1}, Skilled {cap2} and Trusted {cap3} coins a day. Work waiting for review counts. Your level rises with a high approval rate, more approved work and an older account; see the level card on your dashboard. | আপনার স্তর অনুযায়ী একটি দৈনিক সীমা আছে (ঢাকার সময় মধ্যরাতে নতুন হয়): নতুন {cap0}, নিয়মিত {cap1}, দক্ষ {cap2} এবং বিশ্বস্ত {cap3} কয়েন প্রতিদিন। রিভিউয়ের অপেক্ষায় থাকা কাজও গণনায় ধরা হয়। উচ্চ অনুমোদনের হার, বেশি অনুমোদিত কাজ এবং পুরোনো অ্যাকাউন্টের সাথে আপনার স্তর বাড়ে; ড্যাশবোর্ডের স্তর কার্ড দেখুন। |
| `faqPage.items.workers.once.q` | Can I submit to the same task multiple times? | একই টাস্কে কি একাধিকবার জমা দেওয়া যায়? |
| `faqPage.items.workers.once.a` | No. Each worker can only submit once per task. Make sure your submission is complete, accurate, and follows the instructions exactly before hitting submit — you cannot revise it afterward. | না। প্রতিটি টাস্কে একজন কর্মী একবারই জমা দিতে পারেন। জমা দেওয়ার আগে নিশ্চিত হোন আপনার কাজ সম্পূর্ণ, নির্ভুল এবং নির্দেশনা অনুযায়ী — পরে সংশোধন করা যাবে না। |
| `faqPage.items.workers.improve.q` | How do I improve my approval rate? | কীভাবে আমার অনুমোদনের হার বাড়াব? |
| `faqPage.items.workers.improve.a` | Read task instructions thoroughly before starting. Submit exactly what is asked — no more, no less. Include clear screenshots or evidence. If instructions are unclear, check if the buyer has added notes in the task details. | শুরুর আগে টাস্কের নির্দেশনা ভালো করে পড়ুন। যা চাওয়া হয়েছে ঠিক তাই জমা দিন — বেশিও না, কমও না। স্পষ্ট স্ক্রিনশট বা প্রমাণ দিন। নির্দেশনা অস্পষ্ট হলে টাস্কের বিবরণে ক্রেতা কোনো নোট যোগ করেছেন কি না দেখুন। |
| `faqPage.items.buyers.post.q` | How do I post a task? | কীভাবে টাস্ক পোস্ট করব? |
| `faqPage.items.buyers.post.a` | Go to Buyer Dashboard and click Post Task. Fill in the title, description, payout per worker, number of workers needed, deadline, and submission instructions. The whole budget is set aside from your balance when you post, so make sure you have enough coins first. | ক্রেতা ড্যাশবোর্ডে গিয়ে "টাস্ক পোস্ট করুন" চাপুন। শিরোনাম, বিবরণ, প্রতি কর্মীর পাওনা, প্রয়োজনীয় কর্মীর সংখ্যা, শেষ তারিখ ও জমা দেওয়ার নির্দেশনা লিখুন। পোস্ট করার সময় পুরো বাজেট আপনার ব্যালেন্স থেকে আলাদা করে রাখা হয়, তাই আগে যথেষ্ট কয়েন আছে কি না দেখে নিন। |
| `faqPage.items.buyers.buy.q` | How do I buy coins? | কীভাবে কয়েন কিনব? |
| `faqPage.items.buyers.buy.a` | Go to Buyer → Buy Coins. Choose a package ranging from ${lowPrice} ({lowCoins} coins) to ${highPrice} ({highCoins} coins) and pay via Stripe, bKash, or SSLCommerz. Coins are credited to your account once the payment is confirmed. | ক্রেতা → কয়েন কিনুন-এ যান। ${lowPrice} ({lowCoins} কয়েন) থেকে ${highPrice} ({highCoins} কয়েন) পর্যন্ত একটি প্যাকেজ বেছে নিয়ে Stripe, বিকাশ বা SSLCommerz-এ পরিশোধ করুন। পেমেন্ট নিশ্চিত হলে কয়েন আপনার অ্যাকাউন্টে জমা হয়। |
| `faqPage.items.buyers.rate.q` | What is the coin purchase rate? | কয়েন কেনার হার কত? |
| `faqPage.items.buyers.rate.a` | Buyers purchase at {buyRate} coins = $1 USD. Packages range from ${lowPrice} ({lowCoins} coins) to ${highPrice} ({highCoins} coins). Larger packages offer better value per coin. | ক্রেতারা {buyRate} কয়েন = $১ ইউএসডি হারে কেনেন। প্যাকেজ ${lowPrice} ({lowCoins} কয়েন) থেকে ${highPrice} ({highCoins} কয়েন) পর্যন্ত। বড় প্যাকেজে প্রতি কয়েনে বেশি সাশ্রয় হয়। |
| `faqPage.items.buyers.review.q` | How do I review and approve submissions? | কীভাবে সাবমিশন রিভিউ ও অনুমোদন করব? |
| `faqPage.items.buyers.review.a` | Go to Buyer → Review Submissions. You will see all pending submissions for your tasks. Click any submission to view the worker's proof, then approve it, or reject it with a reason. The worker reads the reason. By default you have {days} days to respond before the coins are released automatically. | ক্রেতা → সাবমিশন রিভিউ-এ যান। আপনার টাস্কগুলোর সব অপেক্ষমাণ সাবমিশন দেখতে পাবেন। যেকোনোটিতে ক্লিক করে কর্মীর প্রমাণ দেখুন, তারপর অনুমোদন করুন, অথবা কারণ লিখে বাতিল করুন। কর্মী কারণটি পড়বেন। সাধারণত সাড়া দিতে আপনার {days} দিন সময় থাকে, তারপর কয়েন নিজে থেকেই ছাড়া হয়ে যায়। |
| `faqPage.items.buyers.reject.q` | What happens to my coins if I reject a submission? | সাবমিশন বাতিল করলে আমার কয়েনের কী হয়? |
| `faqPage.items.buyers.reject.a` | Your budget is held aside when you post a task, and approving a submission pays the worker from that hold. A rejected submission pays nothing: the reward stays held while the worker can appeal, and then either the slot opens again for another worker or the coins come back to your balance. | টাস্ক পোস্ট করার সময় আপনার বাজেট আলাদা করে রাখা হয়, আর সাবমিশন অনুমোদন করলে সেই জমা থেকে কর্মীকে পরিশোধ করা হয়। বাতিল সাবমিশনে কিছুই পরিশোধ হয় না: কর্মী আপিল করতে পারেন ততক্ষণ পুরস্কার আটকে থাকে, তারপর হয় অন্য কর্মীর জন্য জায়গাটি আবার খুলে যায়, নয়তো কয়েন আপনার ব্যালেন্সে ফিরে আসে। |
| `faqPage.items.buyers.edit.q` | Can I edit or close a task after posting? | পোস্ট করার পর কি টাস্ক সম্পাদনা বা বন্ধ করা যায়? |
| `faqPage.items.buyers.edit.a` | Yes. Go to Buyer → My Tasks and click Edit. You can change the title, the description, the reward, the number of workers and the deadline. The reward cannot go down once a worker has opened the task. To stop a task early, click Delete: the coins for slots nobody took return at once, and work that was already sent is still reviewed and paid. A task also closes by itself after its deadline. | হ্যাঁ। ক্রেতা → আমার টাস্ক-এ গিয়ে "সম্পাদনা" চাপুন। শিরোনাম, বিবরণ, পুরস্কার, কর্মীর সংখ্যা ও শেষ তারিখ বদলাতে পারবেন। কোনো কর্মী টাস্কটি খোলার পর পুরস্কার আর কমানো যায় না। আগেই থামাতে চাইলে "মুছুন" চাপুন: যে জায়গাগুলো কেউ নেয়নি তার কয়েন সঙ্গে সঙ্গে ফিরে আসে, আর আগে জমা দেওয়া কাজ রিভিউ ও পরিশোধ করা হয়। শেষ তারিখ পার হলে টাস্ক নিজে থেকেও বন্ধ হয়ে যায়। |
| `faqPage.items.payments.secure.q` | Is my payment information secure? | আমার পেমেন্টের তথ্য কি নিরাপদ? |
| `faqPage.items.payments.secure.a` | Payments are processed through established gateways (Stripe, bKash, SSLCommerz), and we do not handle your card details ourselves. Data between your browser and TaskHub is sent over HTTPS/TLS. | পেমেন্ট প্রক্রিয়া হয় প্রতিষ্ঠিত গেটওয়ের (Stripe, বিকাশ, SSLCommerz) মাধ্যমে, আর আমরা নিজেরা আপনার কার্ডের তথ্য নিয়ে কাজ করি না। আপনার ব্রাউজার ও TaskHub-এর মধ্যে তথ্য HTTPS/TLS-এর মাধ্যমে পাঠানো হয়। |
| `faqPage.items.payments.long.q` | How long do withdrawals take? | উত্তোলনে কত সময় লাগে? |
| `faqPage.items.payments.long.a` | After you confirm a withdrawal by email, our admin team reviews it on business days and pays it by bKash, Nagad or bank transfer. You will receive a notification when it has been approved and sent. | ইমেইলে উত্তোলন নিশ্চিত করার পর আমাদের অ্যাডমিন টিম কার্যদিবসে তা রিভিউ করে বিকাশ, নগদ বা ব্যাংক ট্রান্সফারে পরিশোধ করে। অনুমোদন ও পাঠানো হয়ে গেলে আপনি নোটিফিকেশন পাবেন। |
| `faqPage.items.payments.fees.q` | Are there any hidden fees? | কোনো লুকানো ফি আছে কি? |
| `faqPage.items.payments.fees.a` | No hidden fees. The platform fee is built into the coin exchange rate spread — buyers buy at {buyRate} coins/$1, workers withdraw at {withdrawRate} coins/$1. What you see is what you get. | কোনো লুকানো ফি নেই। প্ল্যাটফর্মের ফি কয়েন বিনিময় হারের পার্থক্যের মধ্যেই ধরা আছে — ক্রেতারা কেনেন {buyRate} কয়েন/$১ হারে, কর্মীরা তোলেন {withdrawRate} কয়েন/$১ হারে। যা দেখছেন, তাই পাবেন। |
| `faqPage.items.payments.dispute.q` | What if I have a payment dispute? | পেমেন্ট নিয়ে বিরোধ থাকলে কী করব? |
| `faqPage.items.payments.dispute.a` | Contact our support team through the Support Hub with your transaction reference number and a description of the issue. We look into every payment dispute and aim to resolve it fairly. | লেনদেনের রেফারেন্স নম্বর ও সমস্যার বিবরণসহ সাপোর্ট হাবের মাধ্যমে আমাদের সাপোর্ট টিমের সাথে যোগাযোগ করুন। আমরা প্রতিটি পেমেন্ট বিরোধ খতিয়ে দেখি এবং ন্যায্যভাবে মেটানোর চেষ্টা করি। |
| `faqPage.items.payments.refund.q` | Can I get a refund on purchased coins? | কেনা কয়েনের কি রিফান্ড পাওয়া যায়? |
| `faqPage.items.payments.refund.a` | All coin purchases are final and non-refundable as stated in our Terms of Service. If you believe a charge was made in error, contact support immediately with your payment receipt. | সেবার শর্তাবলিতে বলা আছে, কয়েন কেনা চূড়ান্ত এবং ফেরতযোগ্য নয়। ভুলে চার্জ হয়েছে মনে হলে পেমেন্টের রসিদসহ এখনই সাপোর্টে যোগাযোগ করুন। |

## landing

121 strings, 5718 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `landing.workerFeatures.0.title` | Secure Payments | নিরাপদ পেমেন্ট |
| `landing.workerFeatures.0.desc` | The buyer's coins are set aside when a task is posted, so every approved task gets paid. Withdraw by bKash, Nagad or bank transfer. | টাস্ক পোস্ট করার সময়ই ক্রেতার কয়েন আলাদা করে রাখা হয়, তাই প্রতিটি অনুমোদিত টাস্কের পারিশ্রমিক আপনি পাবেন। টাকা তোলা যায় বিকাশ, নগদ বা ব্যাংক ট্রান্সফারে। |
| `landing.workerFeatures.1.title` | Total Flexibility | পূর্ণ নমনীয়তা |
| `landing.workerFeatures.1.desc` | Choose tasks that fit your schedule. No minimum hours, no long-term commitments, just pure execution. | আপনার সময়ের সাথে মানানসই টাস্ক বেছে নিন। ন্যূনতম ঘণ্টা নেই, দীর্ঘমেয়াদি বাধ্যবাধকতাও নেই। |
| `landing.workerFeatures.2.title` | Skill Progression | দক্ষতায় অগ্রগতি |
| `landing.workerFeatures.2.desc` | Good work raises your level. A higher level means a higher daily limit and tasks that are only for experienced workers. | ভালো কাজ করলে আপনার স্তর বাড়ে। স্তর বাড়লে দৈনিক সীমা বাড়ে, আর শুধু অভিজ্ঞ কর্মীদের জন্য রাখা টাস্কও খুলে যায়। |
| `landing.buyerFeatures.0.title` | Quick to Post | ঝটপট পোস্ট |
| `landing.buyerFeatures.0.desc` | Fill in one form and pay for the task with coins. Workers see it in the list within a minute. | একটি ফর্ম পূরণ করে কয়েন দিয়ে টাস্কের খরচ মেটান। এক মিনিটের মধ্যেই কর্মীরা সেটি তালিকায় দেখতে পান। |
| `landing.buyerFeatures.1.title` | Quality Assurance | মান নিশ্চিতকরণ |
| `landing.buyerFeatures.1.desc` | You approve or reject every submission yourself. The review page warns you when a proof looks the same as an earlier one. | প্রতিটি সাবমিশন আপনি নিজে অনুমোদন বা বাতিল করেন। কোনো প্রমাণ আগের কোনোটির মতো দেখালে রিভিউ পেজ আপনাকে সতর্ক করে। |
| `landing.buyerFeatures.2.title` | API Access | এপিআই অ্যাক্সেস |
| `landing.buyerFeatures.2.desc` | Create tasks and read the results with an API key. A signed webhook tells your server when work arrives. | এপিআই কি দিয়ে টাস্ক তৈরি করুন ও ফলাফল পড়ুন। কাজ জমা পড়লে স্বাক্ষরযুক্ত ওয়েবহুক আপনার সার্ভারকে জানিয়ে দেয়। |
| `landing.howWorkers.0.title` | Browse Curated Tasks | বাছাই করা টাস্ক দেখুন |
| `landing.howWorkers.0.desc` | Search the open tasks, filter them by category and reward, and see the ones that fit the work you have done before. | খোলা টাস্ক খুঁজুন, ক্যাটাগরি ও পারিশ্রমিক দিয়ে বাছাই করুন, আর আগের কাজের সাথে মানানসই টাস্কগুলো আলাদা করে দেখুন। |
| `landing.howWorkers.1.title` | Execute & Submit | কাজ করুন ও জমা দিন |
| `landing.howWorkers.1.desc` | Follow clear guidelines to complete tasks. Our interface makes documentation seamless. | স্পষ্ট নির্দেশনা মেনে টাস্ক শেষ করুন। আমাদের ইন্টারফেসে প্রমাণ জমা দেওয়া সহজ। |
| `landing.howWorkers.2.title` | Withdraw Earnings | আয় উত্তোলন করুন |
| `landing.howWorkers.2.desc` | Once you have 200 coins, ask for a withdrawal by bKash, Nagad or bank transfer. | ২০০ কয়েন হলেই বিকাশ, নগদ বা ব্যাংক ট্রান্সফারে উত্তোলনের অনুরোধ করুন। |
| `landing.howBuyers.0.title` | Define Your Scope | কাজের পরিধি ঠিক করুন |
| `landing.howBuyers.0.desc` | Write what you need and which proof to send, then set the reward, the number of workers and the deadline. | কী কাজ চান আর কী প্রমাণ লাগবে লিখুন, তারপর পারিশ্রমিক, কর্মীর সংখ্যা ও সময়সীমা ঠিক করুন। |
| `landing.howBuyers.1.title` | Review Submissions | সাবমিশন রিভিউ করুন |
| `landing.howBuyers.1.desc` | Approve or reject worker submissions with one click. Full control over quality. | এক ক্লিকে কর্মীদের সাবমিশন অনুমোদন বা বাতিল করুন। মানের ওপর পূর্ণ নিয়ন্ত্রণ আপনার। |
| `landing.howBuyers.2.title` | Post Many at Once | একসাথে অনেক টাস্ক দিন |
| `landing.howBuyers.2.desc` | Upload a CSV file with up to {n} tasks, or create them from your own program with the API. | সর্বোচ্চ {n}টি টাস্কের একটি CSV ফাইল আপলোড করুন, অথবা এপিআই দিয়ে নিজের প্রোগ্রাম থেকেই টাস্ক তৈরি করুন। |
| `landing.faq.0.q` | How do I withdraw my earnings? | আমি আমার আয় কীভাবে উত্তোলন করব? |
| `landing.faq.0.a` | Once you have 200 coins you can ask for a withdrawal. We email you a link to confirm it, an admin checks the request on business days, and then sends the money by bKash, Nagad or bank transfer. | ২০০ কয়েন হলেই উত্তোলনের অনুরোধ করতে পারবেন। নিশ্চিত করার জন্য আমরা একটি লিংক ইমেইল করি, কার্যদিবসে একজন অ্যাডমিন অনুরোধটি দেখেন, তারপর বিকাশ, নগদ বা ব্যাংক ট্রান্সফারে টাকা পাঠান। |
| `landing.faq.1.q` | What kind of tasks are available? | কী ধরনের টাস্ক পাওয়া যায়? |
| `landing.faq.1.a` | Tasks range from data labeling, content moderation, surveys, image annotation, writing & reviews, app testing, social media engagement, and research. New task types are added regularly. | ডেটা লেবেলিং, কনটেন্ট মডারেশন, সার্ভে, ছবির অ্যানোটেশন, লেখা ও রিভিউ, অ্যাপ টেস্টিং, সোশ্যাল মিডিয়া এনগেজমেন্ট ও গবেষণা— নানা ধরনের টাস্ক আছে। নিয়মিত নতুন ধরনও যোগ হয়। |
| `landing.faq.2.q` | How does the coin system work? | কয়েন ব্যবস্থা কীভাবে কাজ করে? |
| `landing.faq.2.a` | Buyers purchase coins at 10 coins per $1. Workers earn coins by completing approved tasks and can withdraw at a rate of 20 coins per $1. The difference is TaskHub's platform fee. | ক্রেতারা ১ ডলারে ১০ কয়েন কেনেন। কর্মীরা অনুমোদিত টাস্ক শেষ করে কয়েন আয় করেন এবং ১ ডলারে ২০ কয়েন হারে উত্তোলন করতে পারেন। এই পার্থক্যই টাস্কহাবের প্ল্যাটফর্ম ফি। |
| `landing.faq.3.q` | How is quality maintained? | মান কীভাবে বজায় থাকে? |
| `landing.faq.3.a` | We use a combination of buyer review, worker reputation scores, and submission proof requirements to ensure high-quality work. Buyers can reject low-quality submissions. | ক্রেতার রিভিউ, কর্মীর সুনামের স্কোর ও সাবমিশনের প্রমাণের শর্ত মিলিয়ে আমরা কাজের মান ঠিক রাখি। নিম্নমানের সাবমিশন ক্রেতা বাতিল করতে পারেন। |
| `landing.faq.4.q` | Is there a limit to how much I can earn? | আয়ের কি কোনো সীমা আছে? |
| `landing.faq.4.a` | Yes, there is a daily limit, and it grows with your level. New workers start with a small one. Your dashboard shows your level, today's limit and how to reach the next level. | হ্যাঁ, দিনে একটি সীমা আছে, আর আপনার স্তর বাড়লে সেটিও বাড়ে। নতুন কর্মীরা ছোট সীমা দিয়ে শুরু করেন। আপনার স্তর, আজকের সীমা আর পরের স্তরে যাওয়ার উপায় ড্যাশবোর্ডেই দেখা যায়। |
| `landing.faq.5.q` | How do I get started as a buyer? | ক্রেতা হিসেবে কীভাবে শুরু করব? |
| `landing.faq.5.a` | Register as a buyer, purchase coins, and post your first task in minutes. Set your payout per worker, deadline, and submission requirements — then workers will start submitting. | ক্রেতা হিসেবে নিবন্ধন করুন, কয়েন কিনুন, আর কয়েক মিনিটেই প্রথম টাস্ক পোস্ট করুন। প্রতি কর্মীর পারিশ্রমিক, সময়সীমা ও জমা দেওয়ার শর্ত ঠিক করে দিন— তারপর কর্মীরা সাবমিট করতে শুরু করবেন। |
| `landing.faq.6.q` | What happens if a submission is rejected? | কোনো সাবমিশন বাতিল হলে কী হয়? |
| `landing.faq.6.a` | Rejected submissions do not cost the buyer any coins. Workers receive feedback and can improve their approach on future tasks. Repeated low-quality submissions may affect a worker's reputation. | বাতিল সাবমিশনের জন্য ক্রেতার কোনো কয়েন খরচ হয় না। কর্মীরা মতামত পান এবং পরের টাস্কে নিজেকে উন্নত করতে পারেন। বারবার নিম্নমানের কাজ জমা দিলে কর্মীর সুনামে প্রভাব পড়তে পারে। |
| `landing.faq.7.q` | Is my payment information secure? | আমার পেমেন্টের তথ্য কি নিরাপদ? |
| `landing.faq.7.a` | Yes. Payments go through Stripe, bKash or SSLCommerz, and we never see or store your card details. Data between your browser and TaskHub is sent over HTTPS. | হ্যাঁ। পেমেন্ট হয় Stripe, বিকাশ বা SSLCommerz-এর মাধ্যমে, তাই আপনার কার্ডের তথ্য আমরা দেখি না, সংরক্ষণও করি না। আপনার ব্রাউজার ও TaskHub-এর মধ্যে তথ্য HTTPS-এর মাধ্যমে পাঠানো হয়। |
| `landing.hero1` | Earn from micro tasks or | মাইক্রো টাস্ক করে আয় করুন, অথবা |
| `landing.hero2` | get work done faster | দ্রুত কাজ করিয়ে নিন |
| `landing.heroSub` | Buyers post small online tasks and set the reward. Workers send proof that the work is done, and get paid when it is approved. | ক্রেতারা ছোট ছোট অনলাইন কাজ পোস্ট করে পারিশ্রমিক ঠিক করেন। কর্মীরা কাজ শেষ করে প্রমাণ পাঠান, আর কাজ অনুমোদিত হলেই পারিশ্রমিক পান। |
| `landing.startEarning` | Start earning | আয় শুরু করুন |
| `landing.postTask` | Post a task | টাস্ক পোস্ট করুন |
| `landing.sec1Title` | Precision Engineering for Every Workflow | প্রতিটি কাজের ধারার জন্য নিখুঁত প্রকৌশল |
| `landing.sec1Sub` | Whether you're looking to complete micro-tasks or scale your operations, TaskHub provides the infrastructure. | মাইক্রো-টাস্ক করতে চান বা কাজের পরিধি বাড়াতে চান, টাস্কহাব দেয় প্রয়োজনীয় অবকাঠামো। |
| `landing.forWorkers` | For Workers | কর্মীদের জন্য |
| `landing.forBuyers` | For Buyers | ক্রেতাদের জন্য |
| `landing.empower` | Empowering Talent | প্রতিভার ক্ষমতায়ন |
| `landing.empowerTitle` | Work on your terms, get paid for your precision | নিজের শর্তে কাজ করুন, নিখুঁত কাজের পারিশ্রমিক নিন |
| `landing.earnWeek` | Earnings this week | এই সপ্তাহের আয় |
| `landing.withdrawFunds` | Withdraw Funds | টাকা উত্তোলন করুন |
| `landing.bizScale` | For Bigger Jobs | বড় কাজের জন্য |
| `landing.bizTitle` | Get hundreds of small tasks done | শত শত ছোট কাজ একসাথে করিয়ে নিন |
| `landing.coinEconomy` | Coin Economy | কয়েন অর্থনীতি |
| `landing.pricing` | Simple, transparent pricing | সহজ ও স্বচ্ছ মূল্য |
| `landing.buyersRule` | <b>Buyers</b> purchase 10 coins for $1 USD. | <b>ক্রেতারা</b> ১ ডলারে ১০ কয়েন কেনেন। |
| `landing.workersRule` | <b>Workers</b> withdraw $1 USD per 20 coins earned. | <b>কর্মীরা</b> আয় করা প্রতি ২০ কয়েনে ১ ডলার উত্তোলন করেন। |
| `landing.spread` | The spread between buy and withdraw rates sustains the platform. | কেনা ও উত্তোলনের হারের পার্থক্য দিয়েই প্ল্যাটফর্ম চলে। |
| `landing.elite` | Elite Contributors | সেরা কর্মী |
| `landing.eliteSub` | The workers who have earned the most from approved tasks. | অনুমোদিত টাস্ক থেকে যাঁরা সবচেয়ে বেশি আয় করেছেন। |
| `landing.viewLeaderboard` | View leaderboard | লিডারবোর্ড দেখুন |
| `landing.coinsEarned` | Coins Earned | অর্জিত কয়েন |
| `landing.impactTitle` | A portfolio project, built like a real product | একটি পোর্টফোলিও প্রকল্প, আসল পণ্যের মতো করে বানানো |
| `landing.gotQuestions` | Got Questions? | কোনো প্রশ্ন আছে? |
| `landing.faqTitle` | Everything you need to know. | যা যা জানা দরকার। |
| `landing.faqSub` | Can't find the answer you're looking for? Reach out to our support team. | যে উত্তর খুঁজছেন তা পাননি? আমাদের সাপোর্ট টিমের সঙ্গে যোগাযোগ করুন। |
| `landing.supportHub` | Visit Support Hub | সাপোর্ট হাবে যান |
| `landing.ctaTitle` | Ready to redefine how you work? | কাজ করার ধরন বদলাতে প্রস্তুত? |
| `landing.ctaSub` | Look around with a demo account, or sign up for free. | ডেমো অ্যাকাউন্ট দিয়ে ঘুরে দেখুন, অথবা বিনা খরচে সাইন আপ করুন। |
| `landing.getStarted` | Get Started Now | এখনই শুরু করুন |
| `landing.learnMore` | Learn more about TaskHub | TaskHub সম্পর্কে আরও জানুন |
| `landing.stats.tests` | Automated tests | স্বয়ংক্রিয় পরীক্ষা |
| `landing.stats.routes` | API routes | এপিআই রুট |
| `landing.stats.gateways` | Payment gateways | পেমেন্ট গেটওয়ে |
| `landing.perks.instant` | Instant answers | দ্রুত উত্তর |
| `landing.perks.held` | Rewards set aside first | পারিশ্রমিক আগেই আলাদা রাখা |
| `landing.perks.methods` | bKash, Nagad or bank transfer | বিকাশ, নগদ বা ব্যাংক ট্রান্সফার |
| `landing.perks.support` | Support on business days | কার্যদিবসে সাপোর্ট |
| `landing.demo.greeting` | Good morning, | সুপ্রভাত, |
| `landing.demo.name` | Alex Johnson | অ্যালেক্স জনসন |
| `landing.demo.done` | Tasks done | সম্পন্ন টাস্ক |
| `landing.demo.week` | ↑ {n} this week | ↑ এই সপ্তাহে {n}টি |
| `landing.demo.earned` | Earned | আয় |
| `landing.demo.coins` | coins | কয়েন |
| `landing.demo.task` | Test a sign-up form on your phone | আপনার ফোনে একটি সাইন-আপ ফর্ম পরীক্ষা করুন |
| `landing.demo.reward` | +{n} coins | +{n} কয়েন |
| `landing.demo.proof` | Send a screenshot of the last page as proof. | প্রমাণ হিসেবে শেষ পেজের স্ক্রিনশট পাঠান। |
| `landing.demo.slots` | {left} of {all} slots left | {all}টির মধ্যে {left}টি জায়গা বাকি |
| `landing.demo.start` | Start task | টাস্ক শুরু করুন |
| `landing.demo.worker` | Maria S. | মারিয়া এস. |
| `landing.demo.level` | Level: {level} | স্তর: {level} |
| `landing.demo.jobs.label` | Image labeling, batch 48 | ছবিতে লেবেল দেওয়া, ব্যাচ ৪৮ |
| `landing.demo.jobs.sentiment` | Sentiment analysis, 20 items | মতামত বিশ্লেষণ, ২০টি |
| `landing.demo.jobs.audio` | Audio transcription | অডিও শুনে লেখা |
| `landing.numbers.hours` |  hours |  ঘণ্টা |
| `landing.numbers.days` |  days |  দিন |
| `landing.numbers.setAside` | of the reward is set aside before the work starts | পারিশ্রমিক কাজ শুরুর আগেই আলাদা রাখা হয় |
| `landing.numbers.review` | is the longest wait for a review | এর বেশি রিভিউয়ের অপেক্ষা করতে হয় না |
| `landing.numbers.dispute` | to dispute a rejection | সময় থাকে বাতিলের বিরুদ্ধে আপত্তি জানাতে |
| `landing.numbers.languages` | languages: English and Bangla | ভাষা: বাংলা ও ইংরেজি |
| `landing.verifiedWorker` | Verified by an admin | অ্যাডমিন যাচাই করেছেন |
| `landing.builtWith` | Built with: | যা দিয়ে তৈরি: |
| `landing.impactText` | TaskHub shows how a complete marketplace works: payments, held rewards, disputes, chat, fraud checks and two languages. You can look around with the demo accounts on the login page. | একটি পূর্ণ মার্কেটপ্লেস কীভাবে কাজ করে, TaskHub তা-ই দেখায়: পেমেন্ট, আলাদা রাখা পারিশ্রমিক, বিরোধ নিষ্পত্তি, চ্যাট, জালিয়াতি যাচাই আর দুটি ভাষা। লগ ইন পেজের ডেমো অ্যাকাউন্ট দিয়ে সবকিছু ঘুরে দেখতে পারেন। |
| `landing.testMode` | Payments run in test mode, so no real money moves. | পেমেন্ট চলছে টেস্ট মোডে, তাই এখানে আসল টাকার কোনো লেনদেন হয় না। |
| `landing.seeCode` | See the code on GitHub | গিটহাবে কোড দেখুন |
| `landing.coins.title` | What happens to the coins | কয়েনগুলোর কী হয় |
| `landing.coins.sub` | Three rules that the system keeps by itself. | তিনটি নিয়ম, যা সিস্টেম নিজেই মেনে চলে। |
| `landing.coins.held.title` | Set aside first | আগে আলাদা রাখা হয় |
| `landing.coins.held.desc` | When a buyer posts a task, the coins for every place are taken from the buyer's balance and held. The reward is there before anyone starts. | ক্রেতা টাস্ক পোস্ট করলেই প্রতিটি জায়গার কয়েন তাঁর ব্যালেন্স থেকে কেটে আলাদা রাখা হয়। তাই কেউ কাজ শুরু করার আগেই পারিশ্রমিক তৈরি থাকে। |
| `landing.coins.paid.title` | Paid on approval | অনুমোদন হলেই পরিশোধ |
| `landing.coins.paid.desc` | The worker gets the coins the moment the work is approved. If nobody reviews it within {hours} hours, it is approved automatically. | কাজ অনুমোদিত হওয়ার সঙ্গে সঙ্গেই কর্মী কয়েন পান। {hours} ঘণ্টার মধ্যে কেউ রিভিউ না করলে কাজটি নিজে থেকেই অনুমোদিত হয়। |
| `landing.coins.ledger.title` | Every coin written down | প্রতিটি কয়েনের হিসাব |
| `landing.coins.ledger.desc` | Each movement is an entry in a double-entry ledger, as in a bank. About once a day, a check compares every balance with it. | ব্যাংকের মতো প্রতিটি লেনদেন ডাবল-এন্ট্রি খতিয়ানে লেখা হয়। দিনে প্রায় একবার সব ব্যালেন্স এর সঙ্গে মিলিয়ে দেখা হয়। |
| `landing.openPanel.title` | Open tasks right now | এই মুহূর্তে খোলা টাস্ক |
| `landing.openPanel.rewards` | Rewards of the newest tasks, in coins | নতুন টাস্কগুলোর পারিশ্রমিক, কয়েনে |
| `landing.openPanel.rewardsList` | Rewards of the newest tasks in coins: {list} | নতুন টাস্কগুলোর পারিশ্রমিক, কয়েনে: {list} |
| `landing.openPanel.none` | No task is open at the moment. | এই মুহূর্তে কোনো টাস্ক খোলা নেই। |
| `landing.openPanel.open` | Open tasks | খোলা টাস্ক |
| `landing.openPanel.places` | Places left | বাকি জায়গা |

## notifications

34 strings, 2983 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `notifications.newSubmission` | New submission on "{task}" from {worker} | "{task}" টাস্কে {worker}-এর নতুন সাবমিশন |
| `notifications.approved` | Your submission for "{task}" was approved! +{coins} coins | "{task}"-এর জন্য আপনার সাবমিশন অনুমোদিত হয়েছে! +{coins} কয়েন |
| `notifications.approvedAuto` | Your submission for "{task}" was approved automatically. +{coins} coins | "{task}"-এর জন্য আপনার সাবমিশন স্বয়ংক্রিয়ভাবে অনুমোদিত হয়েছে। +{coins} কয়েন |
| `notifications.approvedAutoBuyer` | A submission for "{task}" was approved automatically because it was not reviewed in time. | "{task}"-এর একটি সাবমিশন সময়মতো রিভিউ না হওয়ায় স্বয়ংক্রিয়ভাবে অনুমোদিত হয়েছে। |
| `notifications.rejected` | Your submission for "{task}" was rejected. You can accept the rejection now, appeal it, or it becomes final after the review window. | "{task}"-এর জন্য আপনার সাবমিশন বাতিল হয়েছে। আপনি এখনই বাতিল মেনে নিতে পারেন, আপিল করতে পারেন, নইলে রিভিউয়ের সময় শেষে এটি চূড়ান্ত হবে। |
| `notifications.rejectedWithReason` | Your submission for "{task}" was rejected. Reason: {reason} You can accept the rejection now, appeal it, or it becomes final after the review window. | "{task}"-এর জন্য আপনার সাবমিশন বাতিল হয়েছে। কারণ: {reason} আপনি এখনই বাতিল মেনে নিতে পারেন, আপিল করতে পারেন, নইলে রিভিউয়ের সময় শেষে এটি চূড়ান্ত হবে। |
| `notifications.rejectionFinal` | The rejection of your submission for "{task}" is now final. | "{task}"-এর জন্য আপনার সাবমিশনের বাতিল এখন চূড়ান্ত। |
| `notifications.disputeSla` | A dispute has waited more than 48 hours for a decision. | একটি বিরোধ সিদ্ধান্তের জন্য ৪৮ ঘণ্টার বেশি অপেক্ষা করছে। |
| `notifications.appealed` | A worker appealed one of your rejections. You have 48 hours to add your side. | একজন কর্মী আপনার একটি বাতিলের বিরুদ্ধে আপিল করেছেন। নিজের কথা জানাতে আপনার হাতে ৪৮ ঘণ্টা আছে। |
| `notifications.withdrawalConfirmed` | Your withdrawal of {coins} coins is confirmed and waiting for review. | আপনার {coins} কয়েন উত্তোলনের অনুরোধ নিশ্চিত হয়েছে এবং রিভিউয়ের অপেক্ষায় আছে। |
| `notifications.withdrawalApproved` | Your withdrawal of {coins} coins (${usd}) has been approved. It will be paid shortly. | আপনার {coins} কয়েন (${usd}) উত্তোলন অনুমোদিত হয়েছে। শীঘ্রই পরিশোধ করা হবে। |
| `notifications.withdrawalPaid` | Your withdrawal of {coins} coins (${usd}) was paid. Reference: {reference}. | আপনার {coins} কয়েন (${usd}) উত্তোলনের টাকা পরিশোধ করা হয়েছে। রেফারেন্স: {reference}। |
| `notifications.disputeDecided_worker_won` | An admin decided the dispute in your favour. Note: {note} | অ্যাডমিন বিরোধটি আপনার পক্ষে নিষ্পত্তি করেছেন। নোট: {note} |
| `notifications.disputeDecided_worker_lost` | An admin decided the dispute in the buyer's favour. Note: {note} | অ্যাডমিন বিরোধটি ক্রেতার পক্ষে নিষ্পত্তি করেছেন। নোট: {note} |
| `notifications.disputeDecided_buyer_won` | An admin decided the dispute in your favour. Note: {note} | অ্যাডমিন বিরোধটি আপনার পক্ষে নিষ্পত্তি করেছেন। নোট: {note} |
| `notifications.disputeDecided_buyer_lost` | An admin decided the dispute in the worker's favour. Note: {note} | অ্যাডমিন বিরোধটি কর্মীর পক্ষে নিষ্পত্তি করেছেন। নোট: {note} |
| `notifications.taskClosed` | Your task "{task}" reached its deadline and was closed. {coins} coins for unfilled slots were returned to your balance. | "{task}" টাস্কের সময়সীমা শেষ হওয়ায় এটি বন্ধ করা হয়েছে। অপূর্ণ স্লটের {coins}টি কয়েন আপনার ব্যালেন্সে ফেরত দেওয়া হয়েছে। |
| `notifications.taskBlocked` | An admin blocked your task "{task}", so workers cannot see it. Reason: {reason} You can edit it and write to support, or delete it to get the coins for unfilled slots back. | একজন অ্যাডমিন আপনার "{task}" টাস্কটি ব্লক করেছেন, তাই কর্মীরা এটি দেখতে পাচ্ছেন না। কারণ: {reason} আপনি টাস্কটি সম্পাদনা করে সাপোর্টে লিখতে পারেন, অথবা মুছে দিয়ে অপূর্ণ স্লটের কয়েন ফেরত নিতে পারেন। |
| `notifications.taskRemoved` | An admin removed your task "{task}". Reason: {reason} {coins} coins for unfilled slots were returned to your balance. | একজন অ্যাডমিন আপনার "{task}" টাস্কটি সরিয়ে দিয়েছেন। কারণ: {reason} অপূর্ণ স্লটের {coins}টি কয়েন আপনার ব্যালেন্সে ফেরত দেওয়া হয়েছে। |
| `notifications.taskRestored` | An admin restored your task "{task}". | একজন অ্যাডমিন আপনার "{task}" টাস্কটি আবার চালু করেছেন। |
| `notifications.workerApproved` | Your worker application was approved. You can start earning now. | আপনার কর্মী আবেদন অনুমোদিত হয়েছে। এখন আপনি আয় শুরু করতে পারেন। |
| `notifications.weeklyPrize` | You finished number {rank} on last week's leaderboard ({week}) and won {coins} coins. | গত সপ্তাহের লিডারবোর্ডে ({week}) আপনি {rank} নম্বরে ছিলেন এবং {coins} কয়েন পুরস্কার জিতেছেন। |
| `notifications.workerRejected` | Your worker application was not approved: {reason} You can fix it and apply again. | আপনার কর্মী আবেদন অনুমোদিত হয়নি: {reason} ঠিক করে আবার আবেদন করুন। |
| `notifications.withdrawalRejected` | Your withdrawal request was rejected and the coins were returned. Reason: {reason} | আপনার উত্তোলনের অনুরোধ বাতিল হয়েছে এবং কয়েন ফেরত দেওয়া হয়েছে। কারণ: {reason} |
| `notifications.withdrawalExpired` | Your withdrawal was cancelled because it was not confirmed within 24 hours. The coins were returned. | ২৪ ঘণ্টার মধ্যে নিশ্চিত না করায় আপনার উত্তোলন বাতিল হয়েছে। কয়েন ফেরত দেওয়া হয়েছে। |
| `notifications.taskPolicyConfirmed` | Your task "{task}" was flagged by an automatic check and an admin confirmed it breaks the posting rules. Please edit it or contact support. | আপনার "{task}" টাস্কটি স্বয়ংক্রিয় পরীক্ষায় চিহ্নিত হয়েছিল এবং একজন অ্যাডমিন নিশ্চিত করেছেন যে এটি পোস্টিংয়ের নিয়ম ভাঙছে। অনুগ্রহ করে এটি সম্পাদনা করুন বা সাপোর্টের সঙ্গে যোগাযোগ করুন। |
| `notifications.linkedAccounts` | It looks like you use more than one account. Only one account per person is allowed, and extra accounts can be suspended. If this is a mistake, please write to support. | মনে হচ্ছে আপনি একাধিক অ্যাকাউন্ট ব্যবহার করছেন। একজন ব্যক্তি কেবল একটি অ্যাকাউন্ট রাখতে পারেন, বাড়তি অ্যাকাউন্ট স্থগিত করা হতে পারে। এটি ভুল হলে সাপোর্টে লিখুন। |
| `notifications.supportReply` | An admin replied to your support request: {reply} | একজন অ্যাডমিন আপনার সাপোর্ট অনুরোধের উত্তর দিয়েছেন: {reply} |
| `notifications.supportFollowUp` | A user added a follow-up to a support ticket: {message} | একজন ব্যবহারকারী সাপোর্ট টিকিটে ফলো-আপ বার্তা পাঠিয়েছেন: {message} |
| `notifications.coinsAdded` | An admin added {coins} coins to your balance. Reason: {reason} | একজন অ্যাডমিন আপনার ব্যালেন্সে {coins}টি কয়েন যোগ করেছেন। কারণ: {reason} |
| `notifications.coinsTaken` | An admin took {coins} coins from your balance. Reason: {reason} | একজন অ্যাডমিন আপনার ব্যালেন্স থেকে {coins}টি কয়েন কেটে নিয়েছেন। কারণ: {reason} |
| `notifications.rejectedChecked` | Your submission for "{task}" was rejected. An admin will check this rejection. You can add your side, or accept it. | "{task}"-এর জন্য আপনার সাবমিশন বাতিল হয়েছে। একজন অ্যাডমিন এই বাতিলটি যাচাই করবেন। আপনি নিজের কথা জানাতে পারেন, অথবা বাতিল মেনে নিতে পারেন। |
| `notifications.rejectedCheckedWithReason` | Your submission for "{task}" was rejected. Reason: {reason} An admin will check this rejection. You can add your side, or accept it. | "{task}"-এর জন্য আপনার সাবমিশন বাতিল হয়েছে। কারণ: {reason} একজন অ্যাডমিন এই বাতিলটি যাচাই করবেন। আপনি নিজের কথা জানাতে পারেন, অথবা বাতিল মেনে নিতে পারেন। |
| `notifications.rejectionChecked` | An admin will check your rejection for "{task}", because many of your earlier rejections were overturned. You have 48 hours to add your side. | "{task}"-এ আপনার বাতিলটি একজন অ্যাডমিন যাচাই করবেন, কারণ আপনার আগের অনেক বাতিল উল্টে গেছে। নিজের কথা জানাতে আপনার হাতে ৪৮ ঘণ্টা আছে। |

## support

82 strings, 2952 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `support.eyebrow` | Support Hub | সাপোর্ট হাব |
| `support.titleA` | How can we | আমরা কীভাবে |
| `support.titleB` | help you? | সাহায্য করতে পারি? |
| `support.subtitle` | Browse by category, check the FAQ, or send us a message. We aim to respond within 24 hours on business days. | বিষয় অনুযায়ী ঘুরে দেখুন, প্রশ্নোত্তর দেখুন, অথবা আমাদের বার্তা পাঠান। আমরা কার্যদিবসে ২৪ ঘণ্টার মধ্যে উত্তর দেওয়ার চেষ্টা করি। |
| `support.info.response.label` | Response Time | উত্তরের সময় |
| `support.info.response.value` | Within 24 hours on business days | কার্যদিবসে ২৪ ঘণ্টার মধ্যে |
| `support.info.languages.label` | Languages | ভাষা |
| `support.info.languages.value` | The site is available in English and Bangla | সাইটটি ইংরেজি ও বাংলায় পাওয়া যায় |
| `support.info.secure.label` | Secure | নিরাপদ |
| `support.info.secure.value` | Messages are sent over an encrypted (HTTPS) connection | বার্তা এনক্রিপ্টেড (HTTPS) সংযোগে পাঠানো হয় |
| `support.browse` | Browse | ঘুরে দেখুন |
| `support.categoriesTitle` | Support categories | সাপোর্টের বিষয় |
| `support.categories.payments.label` | Payments & Billing | পেমেন্ট ও বিলিং |
| `support.categories.payments.desc` | Coins, withdrawals, and transactions | কয়েন, উত্তোলন ও লেনদেন |
| `support.categories.tasks.label` | Tasks & Submissions | টাস্ক ও সাবমিশন |
| `support.categories.tasks.desc` | How to find and complete tasks | টাস্ক কীভাবে খুঁজবেন ও সম্পন্ন করবেন |
| `support.categories.account.label` | Account & Profile | অ্যাকাউন্ট ও প্রোফাইল |
| `support.categories.account.desc` | Settings, verification, and security | সেটিংস, যাচাইকরণ ও নিরাপত্তা |
| `support.categories.disputes.label` | Disputes | বিরোধ |
| `support.categories.disputes.desc` | Resolve issues with buyers or workers | ক্রেতা বা কর্মীর সাথে সমস্যার সমাধান |
| `support.categories.buyers.label` | For Buyers | ক্রেতাদের জন্য |
| `support.categories.buyers.desc` | Posting tasks and managing workers | টাস্ক পোস্ট করা ও কর্মী পরিচালনা |
| `support.categories.technical.label` | Technical Support | প্রযুক্তিগত সাহায্য |
| `support.categories.technical.desc` | Bugs, errors, and platform issues | বাগ, ত্রুটি ও প্ল্যাটফর্মের সমস্যা |
| `support.quick` | Quick Answers | দ্রুত উত্তর |
| `support.common` | Common questions | সাধারণ প্রশ্ন |
| `support.allFaqs` | View all FAQs | সব প্রশ্নোত্তর দেখুন |
| `support.faqs.start.q` | How do I get started as a worker? | কর্মী হিসেবে কীভাবে শুরু করব? |
| `support.faqs.start.a` | Register an account, select the Worker role, and you will receive {starter} starter coins. Browse available tasks, read the instructions carefully, and start submitting. Coins are credited instantly when a buyer approves your work. | একটি অ্যাকাউন্ট খুলুন, কর্মীর ভূমিকা বেছে নিন, তাহলে {starter}টি স্টার্টার কয়েন পাবেন। উপলব্ধ টাস্ক দেখুন, নির্দেশনা মন দিয়ে পড়ুন এবং জমা দেওয়া শুরু করুন। ক্রেতা আপনার কাজ অনুমোদন করলেই কয়েন সঙ্গে সঙ্গে জমা হয়। |
| `support.faqs.coins.q` | How does the coin system work? | কয়েন ব্যবস্থা কীভাবে কাজ করে? |
| `support.faqs.coins.a` | Buyers purchase coins to fund tasks (10 coins = $1). Workers earn coins by completing approved tasks and can withdraw them as cash (20 coins = $1). The spread is how TaskHub earns — no hidden fees. | ক্রেতারা টাস্কের খরচ মেটাতে কয়েন কেনেন (১০ কয়েন = $১)। কর্মীরা অনুমোদিত টাস্ক সম্পন্ন করে কয়েন আয় করেন এবং নগদ হিসেবে তুলতে পারেন (২০ কয়েন = $১)। এই পার্থক্য থেকেই TaskHub আয় করে — কোনো লুকানো ফি নেই। |
| `support.faqs.paid.q` | When do I get paid? | আমি কখন টাকা পাব? |
| `support.faqs.paid.a` | Coins are credited to your account immediately when a buyer approves your submission. You can request a cash withdrawal anytime you have 200 or more coins in your balance. | ক্রেতা আপনার সাবমিশন অনুমোদন করলেই কয়েন সঙ্গে সঙ্গে আপনার অ্যাকাউন্টে জমা হয়। ব্যালেন্সে ২০০ বা তার বেশি কয়েন থাকলে যেকোনো সময় নগদ উত্তোলনের অনুরোধ করতে পারবেন। |
| `support.faqs.rejected.q` | What happens if my submission is rejected? | আমার সাবমিশন বাতিল হলে কী হবে? |
| `support.faqs.rejected.a` | You will not earn coins for rejected submissions. The buyer has to tell you why: read the reason carefully and use it for your next tasks. | বাতিল সাবমিশনের জন্য কোনো কয়েন পাবেন না। ক্রেতাকে কারণ জানাতেই হয়: মন দিয়ে পড়ুন এবং পরের টাস্কে কাজে লাগান। |
| `support.faqs.minimum.q` | Is there a minimum withdrawal amount? | ন্যূনতম উত্তোলনের পরিমাণ কত? |
| `support.faqs.minimum.a` | Yes, the minimum withdrawal is 200 coins ($10 USD). Withdrawals are reviewed by our team on business days and paid by bKash, Nagad or bank transfer. | হ্যাঁ, ন্যূনতম উত্তোলন ২০০ কয়েন ($১০ ইউএসডি)। উত্তোলনের অনুরোধ কার্যদিবসে আমাদের টিম রিভিউ করে এবং বিকাশ, নগদ বা ব্যাংক ট্রান্সফারে পরিশোধ করা হয়। |
| `support.faqs.contact.q` | How do I contact a buyer about a task? | কোনো টাস্ক নিয়ে ক্রেতার সাথে কীভাবে যোগাযোগ করব? |
| `support.faqs.contact.a` | Use the Messages Hub in your worker dashboard to communicate with buyers about task requirements or submission feedback. | টাস্কের প্রয়োজন বা সাবমিশনের মন্তব্য নিয়ে ক্রেতাদের সাথে কথা বলতে আপনার কর্মী ড্যাশবোর্ডের মেসেজ হাব ব্যবহার করুন। |
| `support.touch` | Get in Touch | যোগাযোগ করুন |
| `support.formTitle` | Send us a message | আমাদের বার্তা পাঠান |
| `support.sentBody` | We will get back to you within 24 hours on business days. | আমরা কার্যদিবসে ২৪ ঘণ্টার মধ্যে আপনার সাথে যোগাযোগ করব। |
| `support.name` | Name | নাম |
| `support.namePlaceholder` | Your name | আপনার নাম |
| `support.email` | Email | ইমেইল |
| `support.category` | Category | বিষয় |
| `support.selectCategory` | Select a category... | একটি বিষয় বেছে নিন... |
| `support.messagePlaceholder` | Describe your issue in detail... | আপনার সমস্যাটি বিস্তারিত লিখুন... |
| `support.before` | Before you write | লেখার আগে |
| `support.beforeBody` | Check the FAQ page first — most common questions are answered there instantly, no waiting required. | আগে প্রশ্নোত্তর পেজ দেখুন — বেশির ভাগ সাধারণ প্রশ্নের উত্তর সেখানেই সঙ্গে সঙ্গে পাওয়া যায়, অপেক্ষা করতে হবে না। |
| `support.links` | Useful links | দরকারি লিংক |
| `support.usefulLinks.how` | How It Works | কীভাবে কাজ করে |
| `support.usefulLinks.terms` | Terms of Service | সেবার শর্তাবলি |
| `support.usefulLinks.privacy` | Privacy Policy | গোপনীয়তা নীতি |
| `support.usefulLinks.faq` | Full FAQ | পূর্ণ প্রশ্নোত্তর |
| `support.responseTitle` | Response time | উত্তরের সময় |
| `support.responseBody` | We typically respond within 24 hours on business days. Urgent payment issues are prioritized. | আমরা সাধারণত কার্যদিবসে ২৪ ঘণ্টার মধ্যে উত্তর দিই। জরুরি পেমেন্ট সমস্যাকে অগ্রাধিকার দেওয়া হয়। |
| `support.myTickets.title` | Your support requests | আপনার সাপোর্ট অনুরোধ |
| `support.myTickets.empty` | You have not contacted support yet. | আপনি এখনও সাপোর্টের সঙ্গে যোগাযোগ করেননি। |
| `support.myTickets.open` | Open | খোলা |
| `support.myTickets.closed` | Resolved | সমাধান হয়েছে |
| `support.myTickets.you` | Your message | আপনার বার্তা |
| `support.myTickets.team` | Support replied | সাপোর্টের উত্তর |
| `support.myTickets.noReplies` | No reply yet. We usually answer within 24 hours on business days. | এখনও উত্তর আসেনি। সাধারণত কর্মদিবসে ২৪ ঘণ্টার মধ্যে উত্তর দিই। |
| `support.myTickets.loadError` | We could not load your requests. | আপনার অনুরোধগুলো লোড করা যায়নি। |
| `support.myTickets.unread` | {count, plural, one {# new reply} other {# new replies}} | {count, plural, one {#টি নতুন উত্তর} other {#টি নতুন উত্তর}} |
| `support.myTickets.view` | Open conversation | কথোপকথন খুলুন |
| `support.ticket.back` | Back to support | সাপোর্টে ফিরে যান |
| `support.ticket.yourMessage` | Your message | আপনার বার্তা |
| `support.ticket.you` | You | আপনি |
| `support.ticket.team` | Support | সাপোর্ট |
| `support.ticket.open` | Open | খোলা |
| `support.ticket.closed` | Resolved | সমাধান হয়েছে |
| `support.ticket.loadError` | We could not load this request. | এই অনুরোধটি লোড করা যায়নি। |
| `support.ticket.notFound` | This request was not found. It may belong to another account. | এই অনুরোধটি পাওয়া যায়নি। এটি অন্য অ্যাকাউন্টের হতে পারে। |
| `support.ticket.signIn` | Sign in to see your support requests. | আপনার সাপোর্ট অনুরোধ দেখতে সাইন ইন করুন। |
| `support.ticket.replyLabel` | Write a reply | উত্তর লিখুন |
| `support.ticket.replyPlaceholder` | Add more details or answer support | আরও তথ্য দিন বা সাপোর্টের প্রশ্নের উত্তর দিন |
| `support.ticket.send` | Send reply | উত্তর পাঠান |
| `support.ticket.sending` | Sending... | পাঠানো হচ্ছে... |
| `support.ticket.closedNote` | This request is resolved. Open a new request if you still need help. | এই অনুরোধটি সমাধান হয়েছে। আরও সাহায্য লাগলে নতুন অনুরোধ খুলুন। |
| `support.ticket.limitNote` | This request has reached its limit of messages. Open a new request. | এই অনুরোধে বার্তার সীমা পূর্ণ হয়েছে। নতুন অনুরোধ খুলুন। |

## newTask

80 strings, 2947 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `newTask.notEnough` | Not enough coins. Please purchase more. | যথেষ্ট কয়েন নেই। অনুগ্রহ করে আরও কয়েন কিনুন। |
| `newTask.postTitle` | Post this task? | এই টাস্ক পোস্ট করবেন? |
| `newTask.postText` | This will deduct {coins} coins from your balance. | এতে আপনার ব্যালেন্স থেকে {coins} কয়েন কেটে নেওয়া হবে। |
| `newTask.postYes` | Yes, post it | হ্যাঁ, পোস্ট করুন |
| `newTask.cancel` | Cancel | বাতিল |
| `newTask.created` | Task created successfully! | টাস্ক সফলভাবে তৈরি হয়েছে! |
| `newTask.aiPolicy` | This idea cannot be posted: {issue} | এই ধারণাটি পোস্ট করা যাবে না: {issue} |
| `newTask.aiReady` | Draft ready. Suggested reward: {coins} coins. {reason} About {minutes} minutes of work. Please check everything before posting. | খসড়া তৈরি। প্রস্তাবিত পুরস্কার: {coins} কয়েন। {reason} কাজটিতে প্রায় {minutes} মিনিট লাগবে। পোস্ট করার আগে সবকিছু দেখে নিন। |
| `newTask.aiFailed` | Could not write a draft | খসড়া লেখা যায়নি |
| `newTask.tplTitle` | Save as a template | টেমপ্লেট হিসেবে সংরক্ষণ করুন |
| `newTask.tplName` | Name | নাম |
| `newTask.tplSaved` | Template saved | টেমপ্লেট সংরক্ষিত হয়েছে |
| `newTask.tplFill` | Fill in the title, details and submission instructions first. | আগে শিরোনাম, বিবরণ ও জমা দেওয়ার নির্দেশনা পূরণ করুন। |
| `newTask.title` | Post New Task | নতুন টাস্ক পোস্ট করুন |
| `newTask.balance` | Balance: | ব্যালেন্স: |
| `newTask.coinsValue` | {n} coins | {n} কয়েন |
| `newTask.aiLabel` | Write with AI | এআই দিয়ে লিখুন |
| `newTask.aiTitle` | Write with AI (optional) | এআই দিয়ে লিখুন (ঐচ্ছিক) |
| `newTask.aiPlaceholder` | Describe the job in a sentence or two, for example: I want 50 people to subscribe to my YouTube channel and send a screenshot. | কাজটি এক-দুই বাক্যে লিখুন, যেমন: আমার ইউটিউব চ্যানেলে ৫০ জন সাবস্ক্রাইব করুক এবং একটি স্ক্রিনশট পাঠাক। |
| `newTask.aiHelp` | {used}/500. The AI only fills in the form. You review and edit everything before you post. | {used}/৫০০। এআই শুধু ফর্মটি পূরণ করে। পোস্ট করার আগে আপনি সবকিছু দেখে বদলে নেবেন। |
| `newTask.aiWriting` | Writing… | লেখা হচ্ছে… |
| `newTask.aiButton` | Write with AI | এআই দিয়ে লিখুন |
| `newTask.tplStart` | Start from a template | টেমপ্লেট থেকে শুরু করুন |
| `newTask.tplChoose` | Choose… | বেছে নিন… |
| `newTask.tplPlatform` | TaskHub templates | TaskHub-এর টেমপ্লেট |
| `newTask.tplOwn` | Your templates | আপনার টেমপ্লেট |
| `newTask.tplSave` | Save this as a template | এটি টেমপ্লেট হিসেবে সংরক্ষণ করুন |
| `newTask.bulk` | Post many from a CSV | CSV থেকে একসাথে অনেক পোস্ট করুন |
| `newTask.taskTitle` | Task Title | টাস্কের শিরোনাম |
| `newTask.titlePlaceholder` | e.g. Watch my YouTube video and comment | যেমন: আমার ইউটিউব ভিডিও দেখুন ও মন্তব্য করুন |
| `newTask.description` | Description | বিবরণ |
| `newTask.detailsPlaceholder` | Describe the task in detail… | টাস্কটি বিস্তারিত লিখুন… |
| `newTask.instructions` | Submission Instructions | জমা দেওয়ার নির্দেশনা |
| `newTask.instructionsPlaceholder` | What should workers submit as proof? | কর্মীরা প্রমাণ হিসেবে কী জমা দেবেন? |
| `newTask.category` | Category | ক্যাটেগরি |
| `newTask.selectCategory` | Select category | ক্যাটেগরি বেছে নিন |
| `newTask.deadline` | Completion Deadline | সম্পন্ন করার শেষ তারিখ |
| `newTask.level` | Lowest worker level allowed | সর্বনিম্ন কর্মী স্তর |
| `newTask.level0` | Anyone (New and above) | যে কেউ (নতুন ও তার উপরে) |
| `newTask.level1` | Regular and above | নিয়মিত ও তার উপরে |
| `newTask.level2` | Skilled and above | দক্ষ ও তার উপরে |
| `newTask.level3` | Trusted only | শুধু বিশ্বস্ত |
| `newTask.levelHelp` | Higher levels mean a longer record of approved work. Fewer workers can take the task. | উঁচু স্তরের অর্থ অনুমোদিত কাজের দীর্ঘ রেকর্ড। কম কর্মী টাস্কটি নিতে পারবেন। |
| `newTask.devices` | Devices allowed | অনুমোদিত ডিভাইস |
| `newTask.mobile` | Phone or tablet | ফোন বা ট্যাবলেট |
| `newTask.desktop` | Computer | কম্পিউটার |
| `newTask.devicesHelp` | Leave both unticked to allow any device. Workers on other devices will not see the task. | যেকোনো ডিভাইস অনুমোদন করতে দুটিই খালি রাখুন। অন্য ডিভাইসের কর্মীরা টাস্কটি দেখবেন না। |
| `newTask.minSeconds` | Minimum time on the task (seconds, optional) | টাস্কে ন্যূনতম সময় (সেকেন্ড, ঐচ্ছিক) |
| `newTask.minSecondsHelp` | For example 120 for a 2-minute video. Workers cannot submit sooner than this after opening the task. | যেমন ২ মিনিটের ভিডিওর জন্য ১২০। টাস্ক খোলার পর এর আগে কর্মীরা জমা দিতে পারবেন না। |
| `newTask.workers` | Required Workers | প্রয়োজনীয় কর্মী |
| `newTask.payout` | Payout per Worker (coins) | প্রতি কর্মীর পাওনা (কয়েন) |
| `newTask.image` | Task Image | টাস্কের ছবি |
| `newTask.optional` | (optional) | (ঐচ্ছিক) |
| `newTask.previewAlt` | Task preview | টাস্কের প্রিভিউ |
| `newTask.totalCost` | Total Cost | মোট খরচ |
| `newTask.insufficient` | Insufficient coins. | কয়েন যথেষ্ট নয়। |
| `newTask.purchase` | Purchase more | আরও কিনুন |
| `newTask.creating` | Creating… | তৈরি হচ্ছে… |
| `newTask.post` | Post Task ({coins} coins) | টাস্ক পোস্ট করুন ({coins} কয়েন) |
| `newTask.back` | Back to my tasks | আমার টাস্কে ফিরে যান |
| `newTask.templates.app-testing.name` | App testing feedback | অ্যাপ পরীক্ষা ও মতামত |
| `newTask.templates.app-testing.title` | Try our app and report what is confusing | আমাদের অ্যাপটি ব্যবহার করে জানান কোথায় বুঝতে অসুবিধা হয় |
| `newTask.templates.app-testing.details` | Install the app, create an account and finish the main flow once. Tell us where you got stuck, what was unclear and one thing you would change. Use your own honest opinion; do not create more than one account. | অ্যাপটি ইনস্টল করুন, একটি অ্যাকাউন্ট খুলুন এবং মূল কাজটি একবার শেষ করুন। কোথায় আটকে গেছেন, কী পরিষ্কার ছিল না এবং আপনি কোন একটি জিনিস বদলাতেন, তা জানান। নিজের সৎ মতামত দিন; একটির বেশি অ্যাকাউন্ট খুলবেন না। |
| `newTask.templates.app-testing.submissionInfo` | Send 3 to 5 sentences of feedback and one screenshot of the screen where you got stuck. | ৩ থেকে ৫টি বাক্যে মতামত লিখুন এবং যে স্ক্রিনে আটকে গিয়েছিলেন তার একটি স্ক্রিনশট দিন। |
| `newTask.templates.survey.name` | Short survey | ছোট জরিপ |
| `newTask.templates.survey.title` | Answer a 10-question survey about your shopping habits | আপনার কেনাকাটার অভ্যাস নিয়ে ১০টি প্রশ্নের উত্তর দিন |
| `newTask.templates.survey.details` | Open the survey link and answer every question honestly. It takes about 5 minutes. There are no right or wrong answers. | জরিপের লিংকটি খুলুন এবং প্রতিটি প্রশ্নের সৎ উত্তর দিন। এতে প্রায় ৫ মিনিট লাগে। এখানে ঠিক বা ভুল উত্তর বলে কিছু নেই। |
| `newTask.templates.survey.submissionInfo` | Paste the completion code shown on the last page of the survey. | জরিপের শেষ পেজে যে কোডটি দেখাবে, সেটি এখানে দিন। |
| `newTask.templates.data-labelling.name` | Data labelling | ছবি বাছাই |
| `newTask.templates.data-labelling.title` | Label 30 photos as 'with person' or 'without person' | ৩০টি ছবি বাছাই করুন: মানুষ আছে, নাকি নেই |
| `newTask.templates.data-labelling.details` | Open the sheet we share and write 'with' or 'without' next to each photo link. If you are unsure, write 'unsure' instead of guessing. | আমাদের দেওয়া শিটটি খুলুন এবং প্রতিটি ছবির লিংকের পাশে 'আছে' বা 'নেই' লিখুন। নিশ্চিত না হলে অনুমান না করে 'নিশ্চিত নই' লিখুন। |
| `newTask.templates.data-labelling.submissionInfo` | Share the link to your finished sheet (set to 'anyone with the link can view'). | শেষ করা শিটের লিংক দিন। শেয়ার করার সেটিং এমন রাখুন, যাতে লিংক থাকলে যে কেউ শিটটি দেখতে পারেন। |
| `newTask.templates.usability-test.name` | Website usability test | ওয়েবসাইট ব্যবহারের পরীক্ষা |
| `newTask.templates.usability-test.title` | Find a product on our website and tell us how it went | আমাদের ওয়েবসাইটে একটি পণ্য খুঁজে জানান কেমন লাগল |
| `newTask.templates.usability-test.details` | Visit the website and try to find the item we describe, as you would in real life. Note how long it took and anything that slowed you down. | ওয়েবসাইটে গিয়ে আমাদের বর্ণনা করা পণ্যটি খুঁজুন, যেভাবে আপনি সাধারণত খোঁজেন। কত সময় লাগল এবং কোথায় দেরি হলো, তা খেয়াল রাখুন। |
| `newTask.templates.usability-test.submissionInfo` | Write how long it took (in minutes), the steps you took, and one screenshot of the product page you ended on. | কত মিনিট লেগেছে, কী কী করেছেন এবং শেষে যে পণ্যের পেজে পৌঁছেছেন তার একটি স্ক্রিনশট দিন। |
| `newTask.tplDelete` | Delete this template | এই টেমপ্লেটটি মুছুন |
| `newTask.tplDeleteTitle` | Delete the template “{name}”? | “{name}” টেমপ্লেটটি মুছবেন? |
| `newTask.tplDeleteBody` | What you have typed in the form stays. | ফর্মে যা লিখেছেন, তা থেকে যাবে। |
| `newTask.tplDeleted` | Template deleted | টেমপ্লেট মুছে ফেলা হয়েছে |

## about

54 strings, 2393 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `about.eyebrow` | Our Story | আমাদের গল্প |
| `about.titleA` | Work smarter. | আরও বুদ্ধিমানের মতো কাজ করুন। |
| `about.titleB` | Earn faster. | আরও দ্রুত আয় করুন। |
| `about.subtitle` | TaskHub is a micro-task marketplace that connects people who need small jobs done with workers ready to earn real money — no long contracts, no hidden fees, no friction. | TaskHub একটি মাইক্রো-টাস্ক মার্কেটপ্লেস, যা ছোট কাজ করাতে চাওয়া মানুষদের সাথে আসল টাকা আয় করতে প্রস্তুত কর্মীদের যুক্ত করে — দীর্ঘ চুক্তি নেই, লুকানো ফি নেই, ঝামেলা নেই। |
| `about.start` | Start Earning | আয় শুরু করুন |
| `about.how` | How It Works | কীভাবে কাজ করে |
| `about.stats.buy.value` | {buyRate} coins = $1 | {buyRate} কয়েন = $১ |
| `about.stats.buy.label` | Buyer purchase rate | ক্রেতার কেনার হার |
| `about.stats.withdraw.value` | {withdrawRate} coins = $1 | {withdrawRate} কয়েন = $১ |
| `about.stats.withdraw.label` | Worker withdrawal rate | কর্মীর উত্তোলনের হার |
| `about.stats.min.value` | {min} coins | {min} কয়েন |
| `about.stats.min.label` | Minimum withdrawal | ন্যূনতম উত্তোলন |
| `about.stats.confirm.value` | {minutes} min | {minutes} মিনিট |
| `about.stats.confirm.label` | Withdrawal confirmation link | উত্তোলন নিশ্চিতকরণ লিংকের মেয়াদ |
| `about.mission` | Mission | লক্ষ্য |
| `about.missionTitle` | Democratising online work, one task at a time. | একটি একটি টাস্কে অনলাইন কাজকে সবার নাগালে আনা। |
| `about.missionA` | We built TaskHub because small tasks are poorly served by the usual freelance platforms: high fees, lengthy profiles, and simple jobs that feel like applying for a mortgage. | আমরা TaskHub বানিয়েছি, কারণ প্রচলিত ফ্রিল্যান্স প্ল্যাটফর্ম ছোট কাজে ভালো সেবা দেয় না: উচ্চ ফি, দীর্ঘ প্রোফাইল, আর সাধারণ কাজও যেন ঋণের আবেদনের মতো কঠিন। |
| `about.missionB` | Our answer: a clean coin economy, easy task discovery, and a transparent review system that keeps both sides accountable. Buyers only pay for approved work, and workers are paid as soon as it is approved. | আমাদের উত্তর: পরিষ্কার কয়েন অর্থনীতি, সহজে টাস্ক খুঁজে পাওয়া, আর স্বচ্ছ রিভিউ ব্যবস্থা যা দুই পক্ষকেই দায়বদ্ধ রাখে। ক্রেতারা শুধু অনুমোদিত কাজের জন্য পরিশোধ করেন, আর অনুমোদনের সাথে সাথেই কর্মীরা পরিশোধ পান। |
| `about.fairA` | Fair for workers. | কর্মীদের জন্য ন্যায্য। |
| `about.fairB` | Efficient for buyers. | ক্রেতাদের জন্য কার্যকর। |
| `about.fairSub` | Coins only move when work is approved. | কাজ অনুমোদিত হলেই কেবল কয়েন নড়ে। |
| `about.stand` | What We Stand For | আমরা যা বিশ্বাস করি |
| `about.principles` | Built on four principles | চারটি নীতির ওপর গড়া |
| `about.values.trust.title` | Trust by Design | নকশাতেই বিশ্বাস |
| `about.values.trust.desc` | Every submission goes through a human review. Buyers approve work before coins are paid out, and a dispute process exists for when the two sides disagree. | প্রতিটি সাবমিশন মানুষের রিভিউয়ের মধ্য দিয়ে যায়। কয়েন পরিশোধের আগে ক্রেতারা কাজ অনুমোদন করেন, আর দুই পক্ষ একমত না হলে বিরোধ নিষ্পত্তির ব্যবস্থা আছে। |
| `about.values.speed.title` | Speed & Simplicity | গতি ও সরলতা |
| `about.values.speed.desc` | Posting a task takes a few short steps. The whole loop — post, complete, pay — is kept as simple as we can make it. | টাস্ক পোস্ট করতে কয়েকটি ছোট ধাপ লাগে। পুরো চক্র — পোস্ট, সম্পন্ন, পরিশোধ — আমরা যতটা সম্ভব সহজ রেখেছি। |
| `about.values.global.title` | Open to Everyone | সবার জন্য উন্মুক্ত |
| `about.values.global.desc` | Workers and buyers can sign up from anywhere. Several payment gateways (Stripe, bKash, SSLCommerz) mean fewer people get left out. | কর্মী ও ক্রেতা যেকোনো জায়গা থেকে সাইন আপ করতে পারেন। একাধিক পেমেন্ট গেটওয়ে (Stripe, বিকাশ, SSLCommerz) থাকায় কম মানুষ বাদ পড়েন। |
| `about.values.earnings.title` | Real Earnings | আসল আয় |
| `about.values.earnings.desc` | No points that expire. Workers earn coins and can withdraw them as money by bKash, Nagad or bank transfer. | মেয়াদ-ফুরানো পয়েন্ট নেই। কর্মীরা কয়েন আয় করেন, যা বিকাশ, নগদ বা ব্যাংক ট্রান্সফারে টাকা হিসেবে তোলা যায়। |
| `about.journey` | The Journey | যাত্রা |
| `about.journeyTitle` | From idea to platform | ধারণা থেকে প্ল্যাটফর্ম |
| `about.timeline.idea.year` | Idea | ধারণা |
| `about.timeline.idea.title` | The Problem | সমস্যা |
| `about.timeline.idea.desc` | Freelance platforms charge high fees and require long commitments. Small tasks need a lighter, faster solution. | ফ্রিল্যান্স প্ল্যাটফর্মে ফি বেশি এবং দীর্ঘ প্রতিশ্রুতি লাগে। ছোট কাজের জন্য হালকা, দ্রুত সমাধান দরকার। |
| `about.timeline.build.year` | Build | নির্মাণ |
| `about.timeline.build.title` | The Platform | প্ল্যাটফর্ম |
| `about.timeline.build.desc` | Built with Next.js, TypeScript, MongoDB and NextAuth — role-based access, a double-entry coin ledger, and a coin economy. | Next.js, TypeScript, MongoDB ও NextAuth দিয়ে তৈরি — ভূমিকাভিত্তিক প্রবেশাধিকার, ডাবল-এন্ট্রি কয়েন খতিয়ান এবং কয়েন অর্থনীতি। |
| `about.timeline.launch.year` | Launch | চালু |
| `about.timeline.launch.title` | The Ecosystem | ইকোসিস্টেম |
| `about.timeline.launch.desc` | Three roles, one platform. Admins manage quality. Buyers fund tasks. Workers earn. | তিনটি ভূমিকা, একটি প্ল্যাটফর্ম। অ্যাডমিনরা মান দেখেন। ক্রেতারা টাস্কের খরচ মেটান। কর্মীরা আয় করেন। |
| `about.timeline.now.year` | Now | এখন |
| `about.timeline.now.title` | Still Growing | এখনও বাড়ছে |
| `about.timeline.now.desc` | Trust levels with daily limits, disputes and appeals, push notifications, and the site in English and Bangla — and more on the way. | দৈনিক সীমাসহ বিশ্বাস স্তর, বিরোধ ও আপিল, পুশ নোটিফিকেশন, এবং ইংরেজি ও বাংলায় সাইট — আরও আসছে। |
| `about.hood` | Under the Hood | ভেতরের কথা |
| `about.tech` | Built with modern tech | আধুনিক প্রযুক্তিতে তৈরি |
| `about.techSub` | Production-grade stack, portfolio-quality code. | প্রোডাকশন-মানের স্ট্যাক, পোর্টফোলিও-মানের কোড। |
| `about.readyTitle` | Ready to earn? | আয় করতে প্রস্তুত? |
| `about.readyBody` | Browse open tasks, complete them on your schedule, and request a withdrawal once you have {min} coins. | খোলা টাস্ক দেখুন, নিজের সময়ে সম্পন্ন করুন এবং {min} কয়েন হলে উত্তোলনের অনুরোধ করুন। |
| `about.join` | Join as Worker | কর্মী হিসেবে যোগ দিন |
| `about.needTitle` | Need tasks done? | টাস্ক করাতে চান? |
| `about.needBody` | Post a task in minutes, set your budget, and get results from real workers — you only pay for work you approve. | কয়েক মিনিটে টাস্ক পোস্ট করুন, বাজেট ঠিক করুন এবং আসল কর্মীদের কাছ থেকে ফল পান — শুধু অনুমোদন করা কাজের জন্যই পরিশোধ করতে হয়। |
| `about.post` | Post a Task | টাস্ক পোস্ট করুন |

## howItWorks

53 strings, 2384 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `howItWorks.eyebrow` | How It Works | কীভাবে কাজ করে |
| `howItWorks.titleA` | Simple by design. | নকশায় সহজ। |
| `howItWorks.titleB` | Powerful in practice. | কাজে শক্তিশালী। |
| `howItWorks.subtitle` | TaskHub runs on a coin economy that keeps things transparent for everyone. Buyers fund tasks, workers complete them, and coins only move when work is approved. | TaskHub চলে একটি কয়েন অর্থনীতিতে, যা সবার জন্য সবকিছু স্বচ্ছ রাখে। ক্রেতারা টাস্কের খরচ মেটান, কর্মীরা তা সম্পন্ন করেন, আর কাজ অনুমোদিত হলেই কেবল কয়েন নড়ে। |
| `howItWorks.start` | Get Started Free | বিনামূল্যে শুরু করুন |
| `howItWorks.browse` | Browse Tasks | টাস্ক দেখুন |
| `howItWorks.facts.buy.label` | {buyRate} coins = $1 | {buyRate} কয়েন = $১ |
| `howItWorks.facts.buy.sub` | Buyer purchase rate | ক্রেতার কেনার হার |
| `howItWorks.facts.withdraw.label` | {withdrawRate} coins = $1 | {withdrawRate} কয়েন = $১ |
| `howItWorks.facts.withdraw.sub` | Worker withdrawal rate | কর্মীর উত্তোলনের হার |
| `howItWorks.facts.min.label` | {min} coins min | ন্যূনতম {min} কয়েন |
| `howItWorks.facts.min.sub` | Minimum withdrawal | ন্যূনতম উত্তোলন |
| `howItWorks.facts.confirm.label` | {minutes} min | {minutes} মিনিট |
| `howItWorks.facts.confirm.sub` | Withdrawal confirmation link | উত্তোলন নিশ্চিতকরণ লিংকের মেয়াদ |
| `howItWorks.forBuyers` | For Buyers | ক্রেতাদের জন্য |
| `howItWorks.buyersTitle` | Get tasks done in 4 steps | ৪ ধাপে কাজ করিয়ে নিন |
| `howItWorks.buyerSteps.buy.title` | Buy Coins | কয়েন কিনুন |
| `howItWorks.buyerSteps.buy.desc` | Purchase coins starting at ${lowPrice} for {lowCoins} coins. Choose a package that fits your budget — bigger packages offer better value. | {lowCoins} কয়েন ${lowPrice} থেকে শুরু করে কয়েন কিনুন। আপনার বাজেটের সাথে মানানসই প্যাকেজ বেছে নিন — বড় প্যাকেজে সাশ্রয় বেশি। |
| `howItWorks.buyerSteps.post.title` | Post a Task | টাস্ক পোস্ট করুন |
| `howItWorks.buyerSteps.post.desc` | Write clear instructions, set the coin payout per worker, choose how many workers you need, and set a deadline. The whole budget is set aside when you post. | স্পষ্ট নির্দেশনা লিখুন, প্রতি কর্মীর কয়েন পাওনা ঠিক করুন, কত কর্মী লাগবে বেছে নিন এবং শেষ তারিখ দিন। পোস্ট করার সময় পুরো বাজেট আলাদা করে রাখা হয়। |
| `howItWorks.buyerSteps.submit.title` | Workers Submit | কর্মীরা জমা দেন |
| `howItWorks.buyerSteps.submit.desc` | Workers find your task, complete it, and submit proof. You get notified for each submission. | কর্মীরা আপনার টাস্ক খুঁজে নেন, সম্পন্ন করেন এবং প্রমাণ জমা দেন। প্রতিটি সাবমিশনে আপনি নোটিফিকেশন পান। |
| `howItWorks.buyerSteps.approve.title` | Approve & Pay | অনুমোদন ও পরিশোধ |
| `howItWorks.buyerSteps.approve.desc` | Review each submission. Approve the ones that meet your standard — the worker is paid only on approval. Rejected work pays nothing. | প্রতিটি সাবমিশন রিভিউ করুন। যেগুলো আপনার মান পূরণ করে সেগুলো অনুমোদন করুন — অনুমোদনের পরই কেবল কর্মী পরিশোধ পান। বাতিল কাজে কিছুই দিতে হয় না। |
| `howItWorks.forWorkers` | For Workers | কর্মীদের জন্য |
| `howItWorks.workersTitle` | Start earning in 4 steps | ৪ ধাপে আয় শুরু করুন |
| `howItWorks.workerSteps.account.title` | Create an Account | অ্যাকাউন্ট খুলুন |
| `howItWorks.workerSteps.account.desc` | Sign up free as a Worker. You get {starter} starter coins just for joining. Finish a short verification before you can submit work or withdraw. | কর্মী হিসেবে বিনামূল্যে সাইন আপ করুন। যোগ দিলেই {starter}টি স্টার্টার কয়েন পাবেন। কাজ জমা দেওয়া বা উত্তোলনের আগে একটি সংক্ষিপ্ত যাচাইকরণ শেষ করতে হবে। |
| `howItWorks.workerSteps.browse.title` | Browse Tasks | টাস্ক দেখুন |
| `howItWorks.workerSteps.browse.desc` | Filter tasks by category, payout, or deadline. Read the instructions carefully before you start. | ক্যাটেগরি, পাওনা বা শেষ তারিখ দিয়ে টাস্ক ফিল্টার করুন। শুরুর আগে নির্দেশনা মন দিয়ে পড়ুন। |
| `howItWorks.workerSteps.work.title` | Submit Your Work | কাজ জমা দিন |
| `howItWorks.workerSteps.work.desc` | Complete the task and submit your proof — a screenshot, link, or written response depending on the task type. | টাস্ক সম্পন্ন করে প্রমাণ জমা দিন — টাস্কের ধরন অনুযায়ী স্ক্রিনশট, লিংক বা লিখিত উত্তর। |
| `howItWorks.workerSteps.earn.title` | Earn & Withdraw | আয় করুন ও তুলুন |
| `howItWorks.workerSteps.earn.desc` | Coins land in your account the moment a buyer approves. Once you have {min} coins you can request a cash withdrawal. | ক্রেতা অনুমোদন করা মাত্র কয়েন আপনার অ্যাকাউন্টে জমা হয়। {min} কয়েন হলে নগদ উত্তোলনের অনুরোধ করতে পারবেন। |
| `howItWorks.economy` | The Coin Economy | কয়েন অর্থনীতি |
| `howItWorks.pricing` | Transparent pricing, no surprises | স্বচ্ছ মূল্য, কোনো চমক নেই |
| `howItWorks.spread` | The spread between buy and sell rates is how TaskHub earns — no hidden fees, no commissions taken from your earnings. | কেনা ও বেচার হারের পার্থক্য থেকেই TaskHub আয় করে — কোনো লুকানো ফি নেই, আপনার আয় থেকে কোনো কমিশন কাটা হয় না। |
| `howItWorks.buyLine` | $1 = {buyRate} coins | $১ = {buyRate} কয়েন |
| `howItWorks.fee` | Platform fee | প্ল্যাটফর্ম ফি |
| `howItWorks.feeSub` | Built into the spread | হারের পার্থক্যের মধ্যেই ধরা |
| `howItWorks.withdrawLine` | {withdrawRate} coins = $1 | {withdrawRate} কয়েন = $১ |
| `howItWorks.example` | Example: A buyer funds a task with {example} coins (${exampleUsd}). A worker completes it and earns {example} coins — worth ${exampleWorth} on withdrawal. TaskHub keeps the ${exampleWorth} difference as its fee. | উদাহরণ: একজন ক্রেতা {example} কয়েন (${exampleUsd}) দিয়ে একটি টাস্কের খরচ মেটান। একজন কর্মী তা সম্পন্ন করে {example} কয়েন আয় করেন — উত্তোলনের সময় যার মূল্য ${exampleWorth}। বাকি ${exampleWorth} পার্থক্য TaskHub ফি হিসেবে রাখে। |
| `howItWorks.methods` | Payment Methods | পেমেন্ট পদ্ধতি |
| `howItWorks.methodsTitle` | Buy coins your way | আপনার সুবিধামতো কয়েন কিনুন |
| `howItWorks.payments.stripe` | International cards and wallets | আন্তর্জাতিক কার্ড ও ওয়ালেট |
| `howItWorks.payments.bkash` | Bangladesh mobile banking | বাংলাদেশের মোবাইল ব্যাংকিং |
| `howItWorks.payments.sslcommerz` | Bangladesh gateway | বাংলাদেশের গেটওয়ে |
| `howItWorks.readyTitle` | Ready to earn? | আয় করতে প্রস্তুত? |
| `howItWorks.readyBody` | Browse open tasks, complete them on your schedule, and request a withdrawal once you have {min} coins. | খোলা টাস্ক দেখুন, নিজের সময়ে সম্পন্ন করুন এবং {min} কয়েন হলে উত্তোলনের অনুরোধ করুন। |
| `howItWorks.join` | Join as Worker | কর্মী হিসেবে যোগ দিন |
| `howItWorks.needTitle` | Need tasks done? | টাস্ক করাতে চান? |
| `howItWorks.needBody` | Post a task in minutes, set your budget, and get results from real workers — you only pay for work you approve. | কয়েক মিনিটে টাস্ক পোস্ট করুন, বাজেট ঠিক করুন এবং আসল কর্মীদের কাছ থেকে ফল পান — শুধু অনুমোদন করা কাজের জন্যই পরিশোধ করতে হয়। |
| `howItWorks.post` | Post a Task | টাস্ক পোস্ট করুন |

## buyerDeveloper

68 strings, 2149 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `buyerDeveloper.title` | API and webhooks | এপিআই ও ওয়েবহুক |
| `buyerDeveloper.subtitle` | Post tasks and review submissions from your own programs, or let an AI assistant such as Claude do it for you. | নিজের প্রোগ্রাম থেকে টাস্ক পোস্ট করুন ও জমা পর্যালোচনা করুন, অথবা Claude-এর মতো এআই সহকারীকে দিয়ে করান। |
| `buyerDeveloper.reference` | Open the API reference | এপিআই নির্দেশিকা দেখুন (ইংরেজিতে) |
| `buyerDeveloper.demo` | Everybody shares this demo account. Others can see and remove what you make here, and it is deleted after a day. | এটি সবার ব্যবহারের ডেমো অ্যাকাউন্ট। এখানে যা তৈরি করবেন, অন্যরাও তা দেখতে ও সরাতে পারবেন, আর এক দিন পর তা মুছে যায়। |
| `buyerDeveloper.copy` | Copy | কপি করুন |
| `buyerDeveloper.copied` | Copied | কপি হয়েছে |
| `buyerDeveloper.saved` | I have saved it | সংরক্ষণ করেছি |
| `buyerDeveloper.sending` | Sending… | পাঠানো হচ্ছে… |
| `buyerDeveloper.scopes.tasks:read` | See your tasks | আপনার টাস্ক দেখা |
| `buyerDeveloper.scopes.tasks:write` | Post and close tasks (this spends coins) | টাস্ক পোস্ট ও বন্ধ করা (এতে কয়েন খরচ হয়) |
| `buyerDeveloper.scopes.submissions:read` | See what workers sent | কর্মীদের জমা দেখা |
| `buyerDeveloper.scopes.submissions:review` | Approve and reject submissions (this pays workers) | জমা অনুমোদন ও বাতিল করা (এতে কর্মী কয়েন পান) |
| `buyerDeveloper.events.submission_created` | New submission | নতুন জমা |
| `buyerDeveloper.events.submission_approved` | Submission approved | জমা অনুমোদিত |
| `buyerDeveloper.events.submission_rejected` | Submission rejected | জমা বাতিল |
| `buyerDeveloper.events.task_completed` | Task completed | টাস্ক সম্পূর্ণ |
| `buyerDeveloper.events.ping` | Test | পরীক্ষা |
| `buyerDeveloper.keys.title` | API keys | এপিআই কী |
| `buyerDeveloper.keys.body` | A key works like a password for one program. Give each program its own key, with only the rights it needs. | কী হলো একটি প্রোগ্রামের পাসওয়ার্ডের মতো। প্রতিটি প্রোগ্রামকে আলাদা কী দিন, আর যতটুকু দরকার শুধু ততটুকু অনুমতি দিন। |
| `buyerDeveloper.keys.none` | You have no keys yet. | এখনো কোনো কী নেই। |
| `buyerDeveloper.keys.name` | Name | নাম |
| `buyerDeveloper.keys.nameExample` | e.g. My website | যেমন: আমার ওয়েবসাইট |
| `buyerDeveloper.keys.may` | This key may | এই কী দিয়ে যা করা যাবে |
| `buyerDeveloper.keys.create` | Make a key | কী তৈরি করুন |
| `buyerDeveloper.keys.made` | Made {when} | তৈরি: {when} |
| `buyerDeveloper.keys.used` | last used {when} | শেষ ব্যবহার: {when} |
| `buyerDeveloper.keys.unused` | never used | কখনো ব্যবহার হয়নি |
| `buyerDeveloper.keys.madeTitle` | Your new key | আপনার নতুন কী |
| `buyerDeveloper.keys.madeBody` | You see this key only now. Copy it and keep it in a safe place: anybody who has it can do what you allowed. | এই কী শুধু এখনই দেখা যাবে। কপি করে নিরাপদ জায়গায় রাখুন: এটি যার কাছে থাকবে, সে আপনার অনুমতি দেওয়া সব কাজ করতে পারবে। |
| `buyerDeveloper.keys.try.tasks` | Try it: list your tasks | পরীক্ষা করুন: আপনার টাস্কের তালিকা আনুন |
| `buyerDeveloper.keys.try.submissions` | Try it: list the submissions on your tasks | পরীক্ষা করুন: আপনার টাস্কের জমাগুলো আনুন |
| `buyerDeveloper.keys.mcp` | Connect Claude Code, so that Claude can work with your tasks (MCP) | Claude Code যুক্ত করুন, যাতে Claude আপনার টাস্ক নিয়ে কাজ করতে পারে (MCP) |
| `buyerDeveloper.keys.revoke` | Revoke | বাতিল করুন |
| `buyerDeveloper.keys.revokeNamed` | Revoke the key {name} | “{name}” কী বাতিল করুন |
| `buyerDeveloper.keys.revokeTitle` | Revoke this key? | এই কী বাতিল করবেন? |
| `buyerDeveloper.keys.revokeBody` | Programs that use “{name}” stop working at once. This cannot be undone. | “{name}” ব্যবহার করা প্রোগ্রাম সঙ্গে সঙ্গে কাজ করা বন্ধ করবে। এটি আর ফেরানো যাবে না। |
| `buyerDeveloper.keys.revoked` | The key no longer works | কীটি আর কাজ করবে না |
| `buyerDeveloper.keys.old` | Revoked keys ({count}) | বাতিল করা কী ({count}) |
| `buyerDeveloper.keys.revokedAt` | revoked {when} | বাতিল: {when} |
| `buyerDeveloper.hooks.title` | Webhooks | ওয়েবহুক |
| `buyerDeveloper.hooks.body` | TaskHub sends a signed message to your server when something happens, so your program does not have to keep asking. | কিছু ঘটলে TaskHub আপনার সার্ভারে স্বাক্ষর করা বার্তা পাঠায়, তাই আপনার প্রোগ্রামকে বারবার খোঁজ নিতে হয় না। |
| `buyerDeveloper.hooks.none` | You have no webhooks yet. | এখনো কোনো ওয়েবহুক নেই। |
| `buyerDeveloper.hooks.url` | Address of your server | আপনার সার্ভারের ঠিকানা |
| `buyerDeveloper.hooks.when` | Send a message for | যেসব ঘটনায় বার্তা যাবে |
| `buyerDeveloper.hooks.create` | Add webhook | ওয়েবহুক যোগ করুন |
| `buyerDeveloper.hooks.test` | Send a test | পরীক্ষা পাঠান |
| `buyerDeveloper.hooks.testNamed` | Send a test to {url} | {url} ঠিকানায় পরীক্ষা পাঠান |
| `buyerDeveloper.hooks.remove` | Remove | সরান |
| `buyerDeveloper.hooks.removeNamed` | Remove {url} | {url} সরান |
| `buyerDeveloper.hooks.removeTitle` | Remove this webhook? | এই ওয়েবহুক সরাবেন? |
| `buyerDeveloper.hooks.removeBody` | TaskHub stops sending messages to {url}. Messages that are still waiting are not sent either. | TaskHub আর {url} ঠিকানায় বার্তা পাঠাবে না। অপেক্ষায় থাকা বার্তাও যাবে না। |
| `buyerDeveloper.hooks.removed` | The webhook is removed | ওয়েবহুক সরানো হয়েছে |
| `buyerDeveloper.hooks.madeTitle` | The signing secret of your webhook | আপনার ওয়েবহুকের গোপন কোড |
| `buyerDeveloper.hooks.madeBody` | You see this secret only now. Your server uses it to check that a message really comes from TaskHub. The API reference says how. | এই গোপন কোড শুধু এখনই দেখা যাবে। কোনো বার্তা সত্যিই TaskHub থেকে এসেছে কি না, আপনার সার্ভার এটি দিয়ে যাচাই করে। কীভাবে, তা এপিআই নির্দেশিকায় আছে। |
| `buyerDeveloper.log.title` | Sent messages | পাঠানো বার্তা |
| `buyerDeveloper.log.body` | The last 20 messages of the past 30 days. If one does not arrive, TaskHub tries again, up to {tries, number} times within a day (a test only once). | গত ৩০ দিনের সর্বশেষ ২০টি বার্তা। কোনো বার্তা না পৌঁছালে TaskHub আবার চেষ্টা করে, এক দিনের মধ্যে সর্বোচ্চ {tries, number} বার (পরীক্ষার বার্তা শুধু একবার)। |
| `buyerDeveloper.log.none` | Nothing has been sent yet. | এখনো কোনো বার্তা পাঠানো হয়নি। |
| `buyerDeveloper.log.status.pending` | Waiting | অপেক্ষায় |
| `buyerDeveloper.log.status.delivered` | Arrived | পৌঁছেছে |
| `buyerDeveloper.log.status.failed` | Not arrived | পৌঁছায়নি |
| `buyerDeveloper.log.tries` | {count, plural, one {# try} other {# tries}} | {count, number} বার চেষ্টা |
| `buyerDeveloper.log.again` | Send again | আবার পাঠান |
| `buyerDeveloper.log.againNamed` | Send again: {event}, {when} | আবার পাঠান: {event}, {when} |
| `buyerDeveloper.log.gone` | To a webhook that was removed | সরিয়ে ফেলা একটি ওয়েবহুকের জন্য |
| `buyerDeveloper.log.arrived` | It arrived. Your server answered {code}. | পৌঁছেছে। আপনার সার্ভার উত্তর দিয়েছে: {code}। |
| `buyerDeveloper.log.refused` | It did not arrive: your server answered {code}. | পৌঁছায়নি। আপনার সার্ভার উত্তর দিয়েছে: {code}। |
| `buyerDeveloper.log.noAnswer` | It did not arrive: no answer from your server. | পৌঁছায়নি: আপনার সার্ভার কোনো উত্তর দেয়নি। |
| `buyerDeveloper.log.onTheWay` | The message is on its way. | বার্তাটি পাঠানো হচ্ছে। |

## auth

88 strings, 2083 characters of English, 1 ⚠ untranslated.

| Key | English | Bangla |
| --- | --- | --- |
| `auth.login.title` | Welcome back | আবার স্বাগতম |
| `auth.login.subtitle` | Sign in to your TaskHub account | আপনার TaskHub অ্যাকাউন্টে সাইন ইন করুন |
| `auth.login.authFailed` | Authentication failed. Please try again. | যাচাই করা যায়নি। আবার চেষ্টা করুন। |
| `auth.login.demo` | Try a demo account | ডেমো অ্যাকাউন্ট ব্যবহার করে দেখুন |
| `auth.login.demo_worker` | Worker | ওয়ার্কার |
| `auth.login.demo_buyer` | Buyer | বায়ার |
| `auth.login.demo_admin` | Demo Admin (read-only) | ডেমো অ্যাডমিন (শুধু দেখার জন্য) |
| `auth.login.demoHint` | One click auto-fills the credentials and signs you in. | এক ক্লিকে তথ্য পূরণ হবে এবং সাইন ইন হবে। |
| `auth.login.email` | Email | ইমেইল |
| `auth.login.emailPlaceholder` | you@example.com | ⚠ you@example.com |
| `auth.login.password` | Password | পাসওয়ার্ড |
| `auth.login.forgot` | Forgot password? | পাসওয়ার্ড ভুলে গেছেন? |
| `auth.login.show` | Show password | পাসওয়ার্ড দেখান |
| `auth.login.hide` | Hide password | পাসওয়ার্ড লুকান |
| `auth.login.signIn` | Sign in | সাইন ইন |
| `auth.login.signingIn` | Signing in… | সাইন ইন হচ্ছে… |
| `auth.login.google` | Continue with Google | গুগল দিয়ে চালিয়ে যান |
| `auth.login.noAccount` | Don't have an account? | অ্যাকাউন্ট নেই? |
| `auth.login.signUp` | Sign up | সাইন আপ |
| `auth.login.rateLimited` | Too many attempts. Try again in {minutes, plural, one {# minute} other {# minutes}}. | অনেকবার চেষ্টা হয়েছে। {minutes, plural, one {# মিনিট} other {# মিনিট}} পরে আবার চেষ্টা করুন। |
| `auth.login.invalid` | Invalid credentials or account suspended | ভুল তথ্য অথবা অ্যাকাউন্ট স্থগিত |
| `auth.login.generic` | Something went wrong | কিছু একটা ভুল হয়েছে |
| `auth.login.or` | or | অথবা |
| `auth.register.welcome` | Welcome to TaskHub! | টাস্কহাবে স্বাগতম! |
| `auth.register.failed` | Registration failed | নিবন্ধন করা যায়নি |
| `auth.register.checkEmail` | We sent you an email. Open the link in it to confirm your address, then sign in. | আমরা আপনাকে একটি ইমেইল পাঠিয়েছি। ঠিকানা নিশ্চিত করতে তার লিংকটি খুলুন, তারপর সাইন ইন করুন। |
| `auth.register.join` | Join TaskHub | টাস্কহাবে যোগ দিন |
| `auth.register.howUse` | How would you like to use TaskHub? | আপনি টাস্কহাব কীভাবে ব্যবহার করতে চান? |
| `auth.register.worker` | Worker | কর্মী |
| `auth.register.buyer` | Buyer | ক্রেতা |
| `auth.register.workerDesc` | Complete tasks & earn | কাজ করুন ও আয় করুন |
| `auth.register.buyerDesc` | Post tasks & get work done | কাজ পোস্ট করুন, দ্রুত করিয়ে নিন |
| `auth.register.orSignUpWith` | or sign up with | অথবা এর মাধ্যমে নিবন্ধন করুন |
| `auth.register.orFill` | or fill in your details | অথবা আপনার তথ্য দিন |
| `auth.register.google` | Continue with Google | গুগল দিয়ে চালিয়ে যান |
| `auth.register.haveAccount` | Already have an account? | আগেই অ্যাকাউন্ট আছে? |
| `auth.register.signIn` | Sign in | সাইন ইন করুন |
| `auth.register.back` | Back | ফিরে যান |
| `auth.register.create` | Create your account | আপনার অ্যাকাউন্ট তৈরি করুন |
| `auth.register.signingUpAs` | Signing up as a | নিবন্ধন করছেন |
| `auth.register.photo` | Profile Photo | প্রোফাইল ছবি |
| `auth.register.optional` | optional | ঐচ্ছিক |
| `auth.register.photoHint` | Paste an image URL, or upload a photo from your profile after you sign up. | ছবির লিংক দিন, অথবা নিবন্ধনের পর প্রোফাইল থেকে ছবি আপলোড করুন। |
| `auth.register.preview` | Photo preview | ছবির প্রিভিউ |
| `auth.register.fullName` | Full Name | পূর্ণ নাম |
| `auth.register.namePlaceholder` | Your name | আপনার নাম |
| `auth.register.email` | Email | ইমেইল |
| `auth.register.password` | Password | পাসওয়ার্ড |
| `auth.register.passwordPlaceholder` | Min 6 characters | কমপক্ষে ৬ অক্ষর |
| `auth.register.confirmPassword` | Confirm Password | পাসওয়ার্ড নিশ্চিত করুন |
| `auth.register.repeatPlaceholder` | Repeat password | পাসওয়ার্ড আবার লিখুন |
| `auth.register.creating` | Creating account… | অ্যাকাউন্ট তৈরি হচ্ছে… |
| `auth.register.createAccount` | Create Account | অ্যাকাউন্ট তৈরি করুন |
| `auth.forgot.error` | Something went wrong. Please try again. | কিছু ভুল হয়েছে। আবার চেষ্টা করুন। |
| `auth.forgot.checkInbox` | Check your inbox | আপনার ইনবক্স দেখুন |
| `auth.forgot.sentTo` | If an account exists for <b>{email}</b>, we sent a password reset link. It expires in 1 hour. | <b>{email}</b> ঠিকানায় অ্যাকাউন্ট থাকলে আমরা পাসওয়ার্ড রিসেট লিংক পাঠিয়েছি। লিংকটি ১ ঘণ্টা পর্যন্ত কাজ করবে। |
| `auth.forgot.backToSignIn` | Back to sign in | সাইন ইনে ফিরে যান |
| `auth.forgot.title` | Forgot your password? | পাসওয়ার্ড ভুলে গেছেন? |
| `auth.forgot.subtitle` | Enter your email and we'll send you a reset link. | আপনার ইমেইল দিন, আমরা একটি রিসেট লিংক পাঠাব। |
| `auth.forgot.email` | Email address | ইমেইল ঠিকানা |
| `auth.forgot.sending` | Sending… | পাঠানো হচ্ছে… |
| `auth.forgot.send` | Send reset link | রিসেট লিংক পাঠান |
| `auth.forgot.remember` | Remember your password? | পাসওয়ার্ড মনে পড়েছে? |
| `auth.forgot.signIn` | Sign in | সাইন ইন করুন |
| `auth.reset.tooShort` | Password must be at least 6 characters | পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে |
| `auth.reset.mismatch` | Passwords do not match | পাসওয়ার্ড দুটি মেলেনি |
| `auth.reset.error` | Something went wrong | কিছু ভুল হয়েছে |
| `auth.reset.invalidTitle` | Invalid link | লিংকটি সঠিক নয় |
| `auth.reset.invalidBody` | This reset link is missing or malformed. | এই রিসেট লিংকটি নেই অথবা ভুল। |
| `auth.reset.requestNew` | Request a new link | নতুন লিংকের জন্য অনুরোধ করুন |
| `auth.reset.doneTitle` | Password updated | পাসওয়ার্ড বদলানো হয়েছে |
| `auth.reset.doneBody` | Your password has been reset. Redirecting you to sign in… | আপনার পাসওয়ার্ড রিসেট হয়েছে। সাইন ইন পেজে নিয়ে যাওয়া হচ্ছে… |
| `auth.reset.title` | Set a new password | নতুন পাসওয়ার্ড দিন |
| `auth.reset.subtitle` | Choose a strong password for your account. | আপনার অ্যাকাউন্টের জন্য একটি শক্ত পাসওয়ার্ড বেছে নিন। |
| `auth.reset.newPassword` | New password | নতুন পাসওয়ার্ড |
| `auth.reset.confirm` | Confirm password | পাসওয়ার্ড নিশ্চিত করুন |
| `auth.reset.updating` | Updating… | বদলানো হচ্ছে… |
| `auth.reset.reset` | Reset password | পাসওয়ার্ড রিসেট করুন |
| `auth.verify.working` | Confirming your email… | আপনার ইমেইল নিশ্চিত করা হচ্ছে… |
| `auth.verify.successTitle` | Email confirmed | ইমেইল নিশ্চিত হয়েছে |
| `auth.verify.successBody` | Thank you. Your email address is confirmed, so you can now earn, withdraw and top up, and your starter coins are in your wallet. | ধন্যবাদ। আপনার ইমেইল ঠিকানা নিশ্চিত হয়েছে, তাই এখন আপনি আয় করতে, উত্তোলন করতে ও কয়েন কিনতে পারবেন, আর আপনার শুরুর কয়েন ওয়ালেটে জমা হয়েছে। |
| `auth.verify.invalidTitle` | This link did not work | এই লিংকটি কাজ করেনি |
| `auth.verify.invalidBody` | The link is invalid, was already used, or has expired. Sign in and ask for a new one from the banner at the top of the page. | লিংকটি অবৈধ, আগেই ব্যবহার করা হয়েছে, অথবা মেয়াদোত্তীর্ণ। সাইন ইন করে পাতার উপরের ব্যানার থেকে নতুন একটি চেয়ে নিন। |
| `auth.verify.signIn` | Go to sign in | সাইন ইনে যান |
| `auth.mobile.subtitle` | Sign in to continue to the app | অ্যাপে যেতে সাইন ইন করুন |
| `auth.mobile.redirecting` | Going back to the TaskHub app… | TaskHub অ্যাপে ফিরে যাচ্ছে… |
| `auth.mobile.failed` | Sign-in did not work | সাইন ইন করা যায়নি |
| `auth.mobile.again` | Try again | আবার চেষ্টা করুন |

## trustCard

30 strings, 1073 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `trustCard.label` | Your level | আপনার স্তর |
| `trustCard.level` | Your level: {name} | আপনার স্তর: {name} |
| `trustCard.levels.New` | New | নতুন |
| `trustCard.levels.Regular` | Regular | নিয়মিত |
| `trustCard.levels.Skilled` | Skilled | দক্ষ |
| `trustCard.levels.Trusted` | Trusted | বিশ্বস্ত |
| `trustCard.limit` | Today's limit (resets at midnight, Dhaka time) | আজকের সীমা (ঢাকার সময় মধ্যরাতে নতুন হয়) |
| `trustCard.usage` | {used} / {cap} coins | {used} / {cap} কয়েন |
| `trustCard.left` | {n} coins of work left today. Work waiting for review counts. | আজ আরও {n} কয়েনের কাজ বাকি। রিভিউয়ের অপেক্ষায় থাকা কাজও গণনায় ধরা হয়। |
| `trustCard.reached` | Daily limit reached. It resets at midnight, Dhaka time. | দৈনিক সীমা পূর্ণ হয়েছে। ঢাকার সময় মধ্যরাতে নতুন হবে। |
| `trustCard.parts.approvalRate` | Approval rate (90 days) | অনুমোদনের হার (৯০ দিন) |
| `trustCard.parts.volume` | Approved submissions | অনুমোদিত সাবমিশন |
| `trustCard.parts.accountAge` | Account age | অ্যাকাউন্টের বয়স |
| `trustCard.parts.verified` | Verified email and phone | যাচাইকৃত ইমেইল ও ফোন |
| `trustCard.parts.disputes` | No lost disputes (90 days) | কোনো হারানো বিরোধ নেই (৯০ দিন) |
| `trustCard.parts.fraud` | No confirmed fraud flags | নিশ্চিত জালিয়াতির চিহ্ন নেই |
| `trustCard.explain.next` | Your level: {level} ({score}). {points} more points to reach {next}. | আপনার স্তর: {level} ({score})। {next} স্তরে যেতে আরও {points} পয়েন্ট লাগবে। |
| `trustCard.explain.top` | Your level: {level} ({score}). This is the top level. | আপনার স্তর: {level} ({score})। এটিই সর্বোচ্চ স্তর। |
| `trustCard.explain.rateLater` | Your approval rate counts after {need} reviewed submissions in 90 days (you have {have}). It is worth up to 40 points. | ৯০ দিনে {need}টি সাবমিশনের রিভিউ হলে আপনার অনুমোদনের হার গণনা করা হয় (এখন আছে {have}টি)। এতে সর্বোচ্চ ৪০ পয়েন্ট পাওয়া যায়। |
| `trustCard.explain.rate` | Approval rate: {rate}% over the last 90 days (up to 40 points). | গত ৯০ দিনে অনুমোদনের হার: {rate}% (সর্বোচ্চ ৪০ পয়েন্ট)। |
| `trustCard.explain.email` | Confirm your email address to get 5 points. | ৫ পয়েন্ট পেতে আপনার ইমেইল ঠিকানা নিশ্চিত করুন। |
| `trustCard.explain.phone` | Phone verification is worth 5 points, but it is not available yet. | ফোন নম্বর যাচাই করলে ৫ পয়েন্ট পাওয়া যাবে, তবে এটি এখনো চালু হয়নি। |
| `trustCard.explain.disputes` | Lost disputes in the last 90 days: {n}. They cost you {points} points and stop counting after 90 days. | গত ৯০ দিনে {n}টি হেরে যাওয়া বিরোধের জন্য {points} পয়েন্ট বাদ গেছে; ৯০ দিন পর এটি আর ধরা হয় না। |
| `trustCard.explain.fraud` | A confirmed fraud flag caps your score at 20. Contact support if you think this is a mistake. | নিশ্চিত জালিয়াতির চিহ্ন থাকায় আপনার স্কোর সর্বোচ্চ ২০-এ আটকে আছে। এটি ভুল মনে হলে সাপোর্টে যোগাযোগ করুন। |
| `trustCard.history.title` | Your score over time | সময়ের সঙ্গে আপনার স্কোর |
| `trustCard.history.empty` | A chart of your score appears here from your second day. | দ্বিতীয় দিন থেকে এখানে আপনার স্কোরের একটি চার্ট দেখা যাবে। |
| `trustCard.history.table` | Show as a table | টেবিল আকারে দেখুন |
| `trustCard.history.date` | Date | তারিখ |
| `trustCard.history.score` | Score | স্কোর |
| `trustCard.history.level` | Level | স্তর |

## settings

39 strings, 1027 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `settings.mismatch` | New passwords do not match | নতুন পাসওয়ার্ড দুটি মেলেনি |
| `settings.tooShort` | Password must be at least 6 characters | পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে |
| `settings.updated` | Password updated successfully | পাসওয়ার্ড সফলভাবে বদলেছে |
| `settings.title` | Settings | সেটিংস |
| `settings.subtitle` | Manage your account security and preferences. | আপনার অ্যাকাউন্টের নিরাপত্তা ও পছন্দ সামলান। |
| `settings.accountInfo` | Account Info | অ্যাকাউন্টের তথ্য |
| `settings.accountInfoBody` | Your current account details | আপনার বর্তমান অ্যাকাউন্টের বিবরণ |
| `settings.name` | Name | নাম |
| `settings.email` | Email | ইমেইল |
| `settings.role` | Role | ভূমিকা |
| `settings.profileHintBefore` | To update your name or photo, visit your | নাম বা ছবি বদলাতে আপনার |
| `settings.profilePage` | profile page | প্রোফাইল পেজে |
| `settings.profileHintAfter` | . |  যান। |
| `settings.changePassword` | Change Password | পাসওয়ার্ড বদলান |
| `settings.changePasswordBody` | Update your login password | লগইন পাসওয়ার্ড হালনাগাদ করুন |
| `settings.current` | Current Password | বর্তমান পাসওয়ার্ড |
| `settings.new` | New Password | নতুন পাসওয়ার্ড |
| `settings.confirm` | Confirm Password | পাসওয়ার্ড নিশ্চিত করুন |
| `settings.updating` | Updating… | হালনাগাদ হচ্ছে… |
| `settings.update` | Update Password | পাসওয়ার্ড হালনাগাদ করুন |
| `settings.notifications` | Notifications | নোটিফিকেশন |
| `settings.notificationsBody` | Get a push message on this device, even when TaskHub is closed | TaskHub বন্ধ থাকলেও এই ডিভাইসে পুশ বার্তা পান |
| `settings.code.title` | Code for withdrawals | টাকা তোলার কোড |
| `settings.code.body` | Ask for a code from your phone before coins can be withdrawn | কয়েন তোলার আগে আপনার ফোনের একটি কোড চাওয়া হবে |
| `settings.code.loading` | Loading… | লোড হচ্ছে… |
| `settings.code.off` | Off. Turn it on and a stolen password is not enough to withdraw your coins. | বন্ধ আছে। চালু করলে শুধু পাসওয়ার্ড চুরি করে কেউ আপনার কয়েন তুলতে পারবে না। |
| `settings.code.turnOn` | Turn on | চালু করুন |
| `settings.code.scan` | Scan this with an authenticator app (for example Google Authenticator), then type the 6-digit code it shows. | একটি অথেন্টিকেটর অ্যাপ (যেমন Google Authenticator) দিয়ে এটি স্ক্যান করুন, তারপর অ্যাপে দেখানো ৬ সংখ্যার কোডটি লিখুন। |
| `settings.code.qrAlt` | QR code for the authenticator app | অথেন্টিকেটর অ্যাপের জন্য QR কোড |
| `settings.code.manual` | Cannot scan? Type this key into the app: | স্ক্যান করতে পারছেন না? অ্যাপে এই কী-টি লিখুন: |
| `settings.code.codeFromApp` | Code from the app | অ্যাপের কোড |
| `settings.code.confirm` | Confirm | নিশ্চিত করুন |
| `settings.code.recoveryTitle` | Save these recovery codes | এই রিকভারি কোডগুলো সংরক্ষণ করুন |
| `settings.code.recoveryBody` | Each works once, in place of a code, if you lose your phone. They are not shown again. | ফোন হারালে কোডের বদলে প্রতিটি একবার ব্যবহার করা যাবে। এগুলো আর দেখানো হবে না। |
| `settings.code.saved` | I have saved them | আমি সংরক্ষণ করেছি |
| `settings.code.on` | On. Each withdrawal asks for a code. | চালু আছে। প্রতিবার টাকা তোলার সময় কোড চাওয়া হবে। |
| `settings.code.codeToTurnOff` | Code, to turn it off | বন্ধ করার জন্য কোড |
| `settings.code.turnOff` | Turn off | বন্ধ করুন |
| `settings.code.offDone` | The code is switched off | কোড বন্ধ করা হয়েছে |

## contact

37 strings, 1026 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `contact.sentTitle` | Message sent! | বার্তা পাঠানো হয়েছে! |
| `contact.sentBody` | Thank you for reaching out. Our team will get back to you within 24 hours on business days. | যোগাযোগ করার জন্য ধন্যবাদ। কার্যদিবসে ২৪ ঘণ্টার মধ্যে আমাদের টিম আপনার সাথে যোগাযোগ করবে। |
| `contact.another` | Send another message | আরেকটি বার্তা পাঠান |
| `contact.name` | Full Name | পূর্ণ নাম |
| `contact.namePlaceholder` | Jane Cooper | জেন কুপার |
| `contact.emailLabel` | Email Address | ইমেইল ঠিকানা |
| `contact.subject` | Subject | বিষয় |
| `contact.subjectPlaceholder` | What can we help you with? | আমরা আপনাকে কীভাবে সাহায্য করতে পারি? |
| `contact.message` | Message | বার্তা |
| `contact.messagePlaceholder` | Tell us a little more about your question or issue… | আপনার প্রশ্ন বা সমস্যা সম্পর্কে আরও একটু জানান… |
| `contact.sending` | Sending… | পাঠানো হচ্ছে… |
| `contact.send` | Send Message | বার্তা পাঠান |
| `contact.eyebrow` | Contact Us | যোগাযোগ করুন |
| `contact.title` | Let's talk about your project | আপনার প্রকল্প নিয়ে কথা বলা যাক |
| `contact.subtitle` | Whether you have a question about earning, posting tasks, payments, or something completely different — we're here to help. | আয় করা, টাস্ক পোস্ট করা, পেমেন্ট বা সম্পূর্ণ অন্য কিছু নিয়ে আপনার প্রশ্ন থাকলে — আমরা সাহায্য করতে প্রস্তুত। |
| `contact.cards.email.label` | Write to us | আমাদের লিখুন |
| `contact.cards.email.hint` | For general questions and partnerships | সাধারণ প্রশ্ন ও অংশীদারিত্বের জন্য |
| `contact.cards.email.value` | Use the form below | নিচের ফর্মটি ব্যবহার করুন |
| `contact.cards.support.label` | Support hub | সাপোর্ট হাব |
| `contact.cards.support.value` | Support center | সাপোর্ট সেন্টার |
| `contact.cards.support.hint` | Browse FAQs and support categories | প্রশ্নোত্তর ও সাপোর্টের বিষয়গুলো দেখুন |
| `contact.cards.response.label` | Response time | উত্তরের সময় |
| `contact.cards.response.value` | Within 24 hours | ২৪ ঘণ্টার মধ্যে |
| `contact.cards.response.hint` | On business days, usually much faster | কার্যদিবসে, সাধারণত আরও দ্রুত |
| `contact.cards.project.label` | About TaskHub | TaskHub সম্পর্কে |
| `contact.cards.project.value` | A portfolio project | একটি পোর্টফোলিও প্রকল্প |
| `contact.cards.project.hint` | There is no office to visit | আমাদের কোনো অফিস নেই |
| `contact.formTitle` | Send us a message | আমাদের বার্তা পাঠান |
| `contact.formBody` | We typically respond within 24 hours on business days. | আমরা সাধারণত কার্যদিবসে ২৪ ঘণ্টার মধ্যে উত্তর দিই। |
| `contact.selfTitle` | Prefer self-service? | নিজে সমাধান করতে চান? |
| `contact.selfBody` | Most common questions are already answered in our support hub and FAQ pages — no waiting required. | বেশির ভাগ সাধারণ প্রশ্নের উত্তর আমাদের সাপোর্ট হাব ও প্রশ্নোত্তর পেজেই আছে — অপেক্ষা করতে হবে না। |
| `contact.visit` | Visit Support Hub | সাপোর্ট হাবে যান |
| `contact.faq` | Browse FAQ | প্রশ্নোত্তর দেখুন |
| `contact.validation.name` | Name must be at least 2 characters | নাম কমপক্ষে ২ অক্ষরের হতে হবে |
| `contact.validation.email` | Invalid email address | ইমেইল ঠিকানা সঠিক নয় |
| `contact.validation.subject` | Subject must be at least 3 characters | বিষয় কমপক্ষে ৩ অক্ষরের হতে হবে |
| `contact.validation.message` | Message must be at least 10 characters | বার্তা কমপক্ষে ১০ অক্ষরের হতে হবে |

## dashboard

60 strings, 1015 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `dashboard.buyer.welcome` | Welcome back, {name} | আবার স্বাগতম, {name} |
| `dashboard.buyer.createTask` | Create Task | টাস্ক তৈরি করুন |
| `dashboard.buyer.totalTasks` | Total Tasks | মোট টাস্ক |
| `dashboard.buyer.pendingReviews` | Pending Reviews | অপেক্ষমাণ রিভিউ |
| `dashboard.buyer.coinsBalance` | Coins Balance | কয়েন ব্যালেন্স |
| `dashboard.buyer.coinsSpent` | Coins Spent | খরচ হওয়া কয়েন |
| `dashboard.buyer.taskActivity` | Task Activity | টাস্কের কার্যক্রম |
| `dashboard.buyer.last7` | Tasks created in the last 7 days | গত ৭ দিনে তৈরি টাস্ক |
| `dashboard.buyer.overview` | Overview | সারসংক্ষেপ |
| `dashboard.buyer.approvalRate` | Approval Rate | অনুমোদনের হার |
| `dashboard.buyer.openTasks` | Open Tasks | চালু টাস্ক |
| `dashboard.buyer.closedTasks` | Closed Tasks | বন্ধ টাস্ক |
| `dashboard.buyer.approved` | Approved | অনুমোদিত |
| `dashboard.buyer.rejected` | Rejected | বাতিল |
| `dashboard.buyer.needsReview` | Needs review | রিভিউ দরকার |
| `dashboard.buyer.viewAll` | View all | সব দেখুন |
| `dashboard.buyer.noPending` | No pending submissions | কোনো অপেক্ষমাণ সাবমিশন নেই |
| `dashboard.buyer.getStarted` | Create a task to get started | শুরু করতে একটি টাস্ক তৈরি করুন |
| `dashboard.buyer.review` | Review | রিভিউ |
| `dashboard.buyer.createNew` | Create New Task | নতুন টাস্ক তৈরি |
| `dashboard.buyer.coinsAvailable` | {n} coins available | {n}টি কয়েন আছে |
| `dashboard.buyer.myTasks` | My Tasks | আমার টাস্ক |
| `dashboard.buyer.openClosed` | {open} open · {closed} closed | {open}টি চালু · {closed}টি বন্ধ |
| `dashboard.buyer.reviewSubmissions` | Review Submissions | সাবমিশন রিভিউ |
| `dashboard.buyer.pendingCount` | {n} pending | {n}টি অপেক্ষমাণ |
| `dashboard.buyer.purchaseCoins` | Purchase Coins | কয়েন কিনুন |
| `dashboard.buyer.topUp` | Top up your balance | আপনার ব্যালেন্স রিচার্জ করুন |
| `dashboard.buyer.byWorker` | by {name} | {name}-এর |
| `dashboard.buyer.tasksTotal` | {n, plural, one {#<small> task</small>} other {#<small> tasks</small>}} | {n, plural, one {#<small>টি টাস্ক</small>} other {#<small>টি টাস্ক</small>}} |
| `dashboard.worker.welcome` | Welcome back, {name} | আবার স্বাগতম, {name} |
| `dashboard.worker.browseTasks` | Browse Tasks | টাস্ক দেখুন |
| `dashboard.worker.totalSubmissions` | Total Submissions | মোট সাবমিশন |
| `dashboard.worker.approved` | Approved | অনুমোদিত |
| `dashboard.worker.pendingReview` | Pending Review | রিভিউয়ের অপেক্ষায় |
| `dashboard.worker.availableCoins` | Available Coins | ব্যবহারযোগ্য কয়েন |
| `dashboard.worker.earningsWeek` | Earnings This Week | এই সপ্তাহের আয় |
| `dashboard.worker.performance` | Performance | পারফরম্যান্স |
| `dashboard.worker.approvalRate` | Approval Rate | অনুমোদনের হার |
| `dashboard.worker.lifetimeCoins` | Lifetime Coins | মোট অর্জিত কয়েন |
| `dashboard.worker.pendingCoins` | Pending Coins | অপেক্ষমাণ কয়েন |
| `dashboard.worker.rejected` | Rejected | বাতিল |
| `dashboard.worker.totalUsd` | Total USD | মোট ডলার |
| `dashboard.worker.recentSubmissions` | Recent Submissions | সাম্প্রতিক সাবমিশন |
| `dashboard.worker.viewAll` | View all | সব দেখুন |
| `dashboard.worker.noSubmissions` | No submissions yet | এখনও কোনো সাবমিশন নেই |
| `dashboard.worker.getStarted` | Browse tasks to get started | শুরু করতে টাস্ক দেখুন |
| `dashboard.worker.readyWithdraw` | Ready to Withdraw | উত্তোলনের জন্য প্রস্তুত |
| `dashboard.worker.coinsCount` | {n} coins | {n}টি কয়েন |
| `dashboard.worker.withdrawNow` | Withdraw Now | এখন উত্তোলন করুন |
| `dashboard.worker.progress` | Progress to Withdrawal | উত্তোলনের পথে অগ্রগতি |
| `dashboard.worker.moreNeeded` | {n} more coins needed | আরও {n}টি কয়েন দরকার |
| `dashboard.worker.findWork` | Find work to complete | করার মতো কাজ খুঁজুন |
| `dashboard.worker.mySubmissions` | My Submissions | আমার সাবমিশন |
| `dashboard.worker.pendingCount` | {n} pending review | {n}টি রিভিউয়ের অপেক্ষায় |
| `dashboard.worker.earningsPortal` | Earnings Portal | আয়ের পোর্টাল |
| `dashboard.worker.totalEarned` | {usd} total earned | মোট আয় {usd} |
| `dashboard.worker.myProfile` | My Profile | আমার প্রোফাইল |
| `dashboard.worker.badgesStats` | View badges & stats | ব্যাজ ও পরিসংখ্যান দেখুন |
| `dashboard.worker.perDay` | Coins earned per day (approved) | প্রতিদিন অর্জিত কয়েন (অনুমোদিত) |
| `dashboard.worker.coinsTotal` | {n, plural, one {#<small> coin</small>} other {#<small> coins</small>}} | {n, plural, one {#<small>টি কয়েন</small>} other {#<small>টি কয়েন</small>}} |

## buyerSubmissions

35 strings, 925 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `buyerSubmissions.approvedToast` | Submission approved! | সাবমিশন অনুমোদিত হয়েছে! |
| `buyerSubmissions.rejectedToast` | Submission rejected | সাবমিশন বাতিল করা হয়েছে |
| `buyerSubmissions.title` | Review Submissions | সাবমিশন রিভিউ |
| `buyerSubmissions.subtitle` | Approve or reject pending worker submissions | অপেক্ষমাণ সাবমিশন অনুমোদন বা বাতিল করুন |
| `buyerSubmissions.worker` | Worker | কর্মী |
| `buyerSubmissions.task` | Task | টাস্ক |
| `buyerSubmissions.payout` | Payout | পাওনা |
| `buyerSubmissions.submitted` | Submitted | জমা দেওয়া হয়েছে |
| `buyerSubmissions.actions` | Actions | কাজ |
| `buyerSubmissions.autoApprove` | Auto-approve | স্বয়ংক্রিয় অনুমোদন |
| `buyerSubmissions.emptyTitle` | No pending submissions | কোনো অপেক্ষমাণ সাবমিশন নেই |
| `buyerSubmissions.emptyBody` | All caught up! New submissions will appear here. | সব দেখা হয়ে গেছে! নতুন সাবমিশন এখানে আসবে। |
| `buyerSubmissions.aiGoodHint` | An AI looked at the proof and it seems to meet the requirements. You still decide. | একটি এআই প্রমাণটি দেখেছে এবং এটি শর্ত পূরণ করছে বলে মনে হচ্ছে। সিদ্ধান্ত আপনারই। |
| `buyerSubmissions.aiGood` | AI check: looks good | এআই যাচাই: ঠিক আছে |
| `buyerSubmissions.aiProblemHint` | The AI saw a possible problem. You still decide. | এআই একটি সম্ভাব্য সমস্যা দেখেছে। সিদ্ধান্ত আপনারই। |
| `buyerSubmissions.aiProblem` | AI check: possible problem | এআই যাচাই: সম্ভাব্য সমস্যা |
| `buyerSubmissions.dupHint` | This screenshot looks the same as an earlier one. Check it before approving. | এই স্ক্রিনশটটি আগের একটির মতোই দেখাচ্ছে। অনুমোদনের আগে দেখে নিন। |
| `buyerSubmissions.dup` | Possible duplicate proof | প্রমাণ নকল হতে পারে |
| `buyerSubmissions.review` | Review | রিভিউ |
| `buyerSubmissions.detailsTitle` | Submission Details | সাবমিশনের বিবরণ |
| `buyerSubmissions.taskLabel` | Task: | টাস্ক: |
| `buyerSubmissions.workerLabel` | Worker: | কর্মী: |
| `buyerSubmissions.detailsLabel` | Details: | বিবরণ: |
| `buyerSubmissions.proofLinks` | Proof Links: | প্রমাণের লিংক: |
| `buyerSubmissions.proofImage` | Proof Image: | প্রমাণের ছবি: |
| `buyerSubmissions.proofAlt` | proof | প্রমাণ |
| `buyerSubmissions.approve` | Approve | অনুমোদন করুন |
| `buyerSubmissions.rejectTitle` | Reject Submission | সাবমিশন বাতিল করুন |
| `buyerSubmissions.reasonLabel` | Reason (the worker reads it) | কারণ (কর্মী এটি পড়বেন) |
| `buyerSubmissions.reasonPlaceholder` | What is missing or wrong? For example: the screenshot does not show your username. | কী নেই বা কী ভুল? যেমন: স্ক্রিনশটে আপনার ইউজারনেম দেখা যাচ্ছে না। |
| `buyerSubmissions.reject` | Reject | বাতিল করুন |
| `buyerSubmissions.cancel` | Cancel | বাতিল |
| `buyerSubmissions.aiUsername` | Username differs | ইউজারনেম মেলেনি |
| `buyerSubmissions.aiUsernameHint` | The screenshot seems to show "{visible}", but the worker wrote "{stated}". The AI can misread names, so look at the screenshot yourself. You still decide. | স্ক্রিনশটে "{visible}" দেখা যাচ্ছে বলে মনে হচ্ছে, কিন্তু ওয়ার্কার লিখেছেন "{stated}"। এআই নাম ভুল পড়তে পারে, তাই স্ক্রিনশটটি নিজে দেখুন। সিদ্ধান্ত আপনারই। |
| `buyerSubmissions.rejectedCheckedToast` | Rejected. An admin will check this rejection. | বাতিল করা হয়েছে। একজন অ্যাডমিন এই বাতিলটি যাচাই করবেন। |

## calls

34 strings, 828 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `calls.someone` | Someone | কেউ একজন |
| `calls.ended` | Call ended | কল শেষ |
| `calls.incoming` | Call from {name} | {name}-এর কল |
| `calls.incomingVoice` | {name} is calling (voice) | {name} ফোন করছেন (ভয়েস) |
| `calls.incomingVideo` | {name} is calling (video) | {name} ভিডিও কল করছেন |
| `calls.permissionNote` | Your browser will ask to use your microphone (and camera for video) when you answer. Nothing is recorded. | উত্তর দিলে আপনার ব্রাউজার মাইক্রোফোন (ভিডিওর জন্য ক্যামেরাও) ব্যবহারের অনুমতি চাইবে। কিছু রেকর্ড হয় না। |
| `calls.accept` | Answer | উত্তর দিন |
| `calls.decline` | Decline | প্রত্যাখ্যান |
| `calls.inCall` | Call with {name} | {name}-এর সাথে কল |
| `calls.calling` | Starting the call… | কল শুরু হচ্ছে… |
| `calls.ringing` | Ringing {name}… | {name}-কে রিং হচ্ছে… |
| `calls.connecting` | Connecting… | সংযোগ হচ্ছে… |
| `calls.connected` | Connected | সংযুক্ত |
| `calls.mute` | Mute | মিউট |
| `calls.unmute` | Unmute | আনমিউট |
| `calls.cameraOff` | Audio only | শুধু অডিও |
| `calls.cameraOn` | Turn camera on | ক্যামেরা চালু করুন |
| `calls.hangUp` | Hang up | কল কাটুন |
| `calls.cancel` | Cancel | বাতিল |
| `calls.ok` | OK | ঠিক আছে |
| `calls.voiceCall` | Voice call | ভয়েস কল |
| `calls.videoCall` | Video call | ভিডিও কল |
| `calls.permissionHelp` | Allow the microphone (and camera) for this site in your browser's address bar, then try again. | ব্রাউজারের ঠিকানা বারে এই সাইটের জন্য মাইক্রোফোন (ও ক্যামেরা) অনুমতি দিন, তারপর আবার চেষ্টা করুন। |
| `calls.reason_hangup` | The call ended. | কল শেষ হয়েছে। |
| `calls.reason_rejected` | {name} declined the call. | {name} কলটি প্রত্যাখ্যান করেছেন। |
| `calls.reason_busy` | {name} is on another call. | {name} অন্য কলে আছেন। |
| `calls.reason_missed` | {name} didn't answer. | {name} উত্তর দেননি। |
| `calls.reason_unavailable` | {name} is offline right now. They will see a missed-call notice. | {name} এখন অফলাইন। তিনি মিসড কলের নোটিশ দেখবেন। |
| `calls.reason_chat_first` | You can call once you have both sent a message. | দুজনেই একটি করে বার্তা পাঠালে কল করতে পারবেন। |
| `calls.reason_permission_denied` | The call could not start without microphone access. | মাইক্রোফোনের অনুমতি ছাড়া কল শুরু করা যায়নি। |
| `calls.reason_failed` | The connection failed. Check your network and try again. | সংযোগ ব্যর্থ হয়েছে। নেটওয়ার্ক দেখে আবার চেষ্টা করুন। |
| `calls.reason_disconnected` | {name} lost their connection. | {name}-এর সংযোগ বিচ্ছিন্ন হয়েছে। |
| `calls.reason_error` | The call could not be started. | কল শুরু করা যায়নি। |
| `calls.offlineHint` | Available when {name} is online | {name} অনলাইনে থাকলে কল করা যাবে |

## help

29 strings, 776 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `help.title` | Help | সাহায্য |
| `help.intro` | Ask a question. Answers come only from our help articles, with links. If the articles do not cover it, the assistant says so. | একটি প্রশ্ন করুন। উত্তর শুধু আমাদের হেল্প আর্টিকেল থেকে আসে, লিংকসহ। আর্টিকেলে না থাকলে সহকারী সেটাই জানিয়ে দেয়। |
| `help.articlesLabel` | Articles | আর্টিকেল |
| `help.signIn` | Sign in to ask the assistant. You can still read the articles above. | সহকারীকে প্রশ্ন করতে সাইন ইন করুন। উপরের আর্টিকেলগুলো আপনি এমনিতেই পড়তে পারবেন। |
| `help.placeholder` | For example: why is my withdrawal pending? | যেমন: আমার উত্তোলন কেন অপেক্ষমাণ? |
| `help.ask` | Ask | প্রশ্ন করুন |
| `help.thinking` | Thinking… | ভাবছি… |
| `help.stop` | Stop | থামান |
| `help.stopped` | Stopped. This is the part that had arrived. | থামানো হয়েছে। এটুকুই এসেছিল। |
| `help.incomplete` | The answer is incomplete. | উত্তরটি অসম্পূর্ণ। |
| `help.sources` | Sources: | সূত্র: |
| `help.helpful` | Was this helpful? | এটি কি কাজে লেগেছে? |
| `help.yes` | Yes | হ্যাঁ |
| `help.no` | No | না |
| `help.thanks` | Thanks for the feedback. | মতামতের জন্য ধন্যবাদ। |
| `help.talkTitle` | Talk to a person | একজন মানুষের সঙ্গে কথা বলুন |
| `help.ticketPlaceholder` | Tell support what you need. Your chat above is attached. | সাপোর্টকে জানান আপনার কী দরকার। উপরের চ্যাট সঙ্গে জুড়ে দেওয়া হবে। |
| `help.contact` | Contact support | সাপোর্টে যোগাযোগ করুন |
| `help.ticketSent` | Sent to support. We will email you. | সাপোর্টে পাঠানো হয়েছে। আমরা আপনাকে ইমেইল করব। |
| `help.back` | Back to help | সাহায্যে ফিরে যান |
| `help.notTranslated` | This article is not available in Bangla yet, so it is shown in English. | এই আর্টিকেলটি এখনো বাংলায় নেই, তাই ইংরেজিতে দেখানো হচ্ছে। |
| `help.topics.coins` | Coins and prices | কয়েন ও দাম |
| `help.topics.withdrawals` | Withdrawals | উত্তোলন |
| `help.topics.submissions` | Submissions, approval and rejection | সাবমিশন, অনুমোদন ও বাতিল |
| `help.topics.levels` | Worker levels and trust score | কর্মীর স্তর ও বিশ্বাসযোগ্যতার স্কোর |
| `help.topics.verification` | Worker verification | কর্মীর যাচাইকরণ |
| `help.topics.buyers` | Posting tasks as a buyer | ক্রেতা হিসেবে টাস্ক পোস্ট করা |
| `help.topics.safety` | Safety, fraud and accounts | নিরাপত্তা, জালিয়াতি ও অ্যাকাউন্ট |
| `help.topics.faq` | Frequently asked questions | সচরাচর জিজ্ঞাসা |

## publicTask

36 strings, 756 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `publicTask.home` | Home | হোম |
| `publicTask.tasks` | Tasks | টাস্ক |
| `publicTask.postedBy` | Posted by {name} | পোস্ট করেছেন {name} |
| `publicTask.payout` | Payout | পাওনা |
| `publicTask.slotsLeft` | Slots Left | বাকি জায়গা |
| `publicTask.deadline` | Deadline | শেষ তারিখ |
| `publicTask.timeLeft` | Time Left | বাকি সময় |
| `publicTask.ended` | Ended | শেষ হয়ে গেছে |
| `publicTask.description` | Description / Overview | বিবরণ / সারসংক্ষেপ |
| `publicTask.instructions` | Submission Instructions | জমা দেওয়ার নির্দেশনা |
| `publicTask.question` | Have a question about this task? | এই টাস্ক নিয়ে কোনো প্রশ্ন আছে? |
| `publicTask.questionWorker` | Open a conversation with the buyer from your dashboard to ask before you apply. | আবেদনের আগে জিজ্ঞাসা করতে আপনার ড্যাশবোর্ড থেকে ক্রেতার সাথে কথোপকথন খুলুন। |
| `publicTask.questionOther` | Register as a worker to message the buyer directly and apply for this task. | ক্রেতাকে সরাসরি বার্তা পাঠাতে ও এই টাস্কে আবেদন করতে কর্মী হিসেবে নিবন্ধন করুন। |
| `publicTask.reward` | Reward | পুরস্কার |
| `publicTask.perTask` | coins / task | কয়েন / টাস্ক |
| `publicTask.workersNeeded` | Workers needed | প্রয়োজনীয় কর্মী |
| `publicTask.slotsRemaining` | Slots remaining | বাকি জায়গা |
| `publicTask.closed` | This task is no longer accepting submissions. | এই টাস্কে আর কাজ জমা নেওয়া হচ্ছে না। |
| `publicTask.apply` | Apply & Submit Work | আবেদন করুন ও কাজ জমা দিন |
| `publicTask.message` | Message Buyer | ক্রেতাকে বার্তা পাঠান |
| `publicTask.buyerNote` | You are signed in as a buyer. <link>Register as a worker</link> to apply for tasks. | আপনি ক্রেতা হিসেবে সাইন ইন করেছেন। টাস্কে আবেদন করতে <link>কর্মী হিসেবে নিবন্ধন করুন</link>। |
| `publicTask.signup` | Sign up as Worker to Apply | আবেদনের জন্য কর্মী হিসেবে সাইন আপ করুন |
| `publicTask.login` | Log in | লগ ইন |
| `publicTask.keyInfo` | Key Information | মূল তথ্য |
| `publicTask.category` | Category | ক্যাটেগরি |
| `publicTask.general` | General | সাধারণ |
| `publicTask.status` | Status | অবস্থা |
| `publicTask.postedByLabel` | Posted by | পোস্ট করেছেন |
| `publicTask.slotsFilled` | Slots filled | পূর্ণ জায়গা |
| `publicTask.related` | Related tasks | সম্পর্কিত টাস্ক |
| `publicTask.moreIn` | More tasks in {category} | {category} ক্যাটেগরির আরও টাস্ক |
| `publicTask.moreOpen` | More open tasks on the platform | প্ল্যাটফর্মের আরও খোলা টাস্ক |
| `publicTask.viewAll` | View all tasks | সব টাস্ক দেখুন |
| `publicTask.coins` | <n></n> coins | <n></n> কয়েন |
| `publicTask.slots` | {count, plural, one {{n} slot left} other {{n} slots left}} | {count, plural, one {{n}টি জায়গা বাকি} other {{n}টি জায়গা বাকি}} |
| `publicTask.view` | View Details | বিস্তারিত দেখুন |

## verification

24 strings, 732 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `verification.saved` | Saved | সংরক্ষিত হয়েছে |
| `verification.uploaded` | Uploaded | আপলোড হয়েছে |
| `verification.sentToast` | Sent for review | রিভিউয়ের জন্য পাঠানো হয়েছে |
| `verification.loading` | Loading… | লোড হচ্ছে… |
| `verification.title` | Verification | যাচাইকরণ |
| `verification.intro` | We check new workers before they earn. Your documents are stored privately and only an admin reviewing your application can open them. | নতুন কর্মীদের আয় শুরুর আগে আমরা যাচাই করি। আপনার নথিপত্র ব্যক্তিগতভাবে সংরক্ষিত থাকে এবং কেবল আবেদন রিভিউ করা অ্যাডমিনই সেগুলো খুলতে পারেন। |
| `verification.approved` | You are verified. You can earn. | আপনি যাচাইকৃত। আপনি আয় করতে পারবেন। |
| `verification.pending` | Your application is being reviewed. You will get a notification when it is decided. | আপনার আবেদন রিভিউ করা হচ্ছে। সিদ্ধান্ত হলে আপনি নোটিফিকেশন পাবেন। |
| `verification.rejected` | Your application was not approved: {reason}. Fix it and apply again ({count, plural, one {# attempt} other {# attempts}} left). | আপনার আবেদন অনুমোদিত হয়নি: {reason}। ঠিক করে আবার আবেদন করুন (আর {count, number}টি সুযোগ বাকি)। |
| `verification.noReason` | no reason given | কোনো কারণ দেওয়া হয়নি |
| `verification.savedLabel` | saved | সংরক্ষিত |
| `verification.s1` | 1. About you | ১. আপনার সম্পর্কে |
| `verification.s2` | 2. ID document | ২. পরিচয়পত্র |
| `verification.s3` | 3. Selfie holding the ID (optional) | ৩. পরিচয়পত্র হাতে সেলফি (ঐচ্ছিক) |
| `verification.s4` | 4. Payout account | ৪. পাওনা গ্রহণের অ্যাকাউন্ট |
| `verification.s5` | 5. Your skills | ৫. আপনার দক্ষতা |
| `verification.fullName` | Full name, as on your ID | পরিচয়পত্র অনুযায়ী পূর্ণ নাম |
| `verification.country` | Country | দেশ |
| `verification.birthYear` | Birth year (optional) | জন্মসাল (ঐচ্ছিক) |
| `verification.idHelp` | A photo or scan of a government ID: JPG, PNG or WebP, or a PDF of up to 4 MB. | সরকারি পরিচয়পত্রের ছবি বা স্ক্যান: JPG, PNG বা WebP, অথবা সর্বোচ্চ ৪ এমবির PDF। |
| `verification.accountNumber` | Account number | অ্যাকাউন্ট নম্বর |
| `verification.skillsPlaceholder` | What kind of tasks are you good at? | কোন ধরনের টাস্কে আপনি দক্ষ? |
| `verification.save` | Save | সংরক্ষণ করুন |
| `verification.send` | Send for review | রিভিউয়ের জন্য পাঠান |

## taskForm

24 strings, 686 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `taskForm.validation.title` | Title must be at least 5 characters | শিরোনাম কমপক্ষে ৫ অক্ষরের হতে হবে |
| `taskForm.validation.details` | Details must be at least 20 characters | বিবরণ কমপক্ষে ২০ অক্ষরের হতে হবে |
| `taskForm.validation.workers` | At least 1 worker required | কমপক্ষে ১ জন কর্মী দরকার |
| `taskForm.validation.wholeCoins` | Payout must be a whole number of coins | পাওনা পূর্ণসংখ্যার কয়েন হতে হবে |
| `taskForm.validation.minPayout` | Minimum payout is 1 coin | সর্বনিম্ন পাওনা ১ কয়েন |
| `taskForm.validation.date` | Completion date is required | শেষ তারিখ দিতে হবে |
| `taskForm.validation.datePassed` | This day has passed. Choose today or a later day. | এই দিনটি চলে গেছে। আজকের বা পরের কোনো দিন বেছে নিন। |
| `taskForm.validation.dateFar` | The deadline can be at most one year away. | শেষ তারিখ আজ থেকে সর্বোচ্চ এক বছর পরে হতে পারে। |
| `taskForm.validation.dateFormat` | Write the deadline as year-month-day: YYYY-MM-DD | শেষ তারিখ বছর-মাস-দিন হিসেবে লিখুন: YYYY-MM-DD |
| `taskForm.validation.workersNumber` | Enter the number of workers | কতজন কর্মী লাগবে তা সংখ্যায় লিখুন |
| `taskForm.validation.wholeWorkers` | The number of workers must be a whole number | কর্মীর সংখ্যা পূর্ণসংখ্যা হতে হবে |
| `taskForm.validation.payoutNumber` | Enter the payout in coins | কত কয়েন দেবেন তা সংখ্যায় লিখুন |
| `taskForm.validation.level` | The level must be 0, 1, 2 or 3 | লেভেল ০, ১, ২ বা ৩ হতে হবে |
| `taskForm.validation.devices` | Write mobile, desktop or both (mobile\|desktop) as the devices | ডিভাইসের ঘরে mobile, desktop অথবা দুটোই (mobile\|desktop) লিখুন |
| `taskForm.validation.seconds` | The minimum time must be 0 to 3600 seconds | সর্বনিম্ন সময় ০ থেকে ৩৬০০ সেকেন্ডের মধ্যে হতে হবে |
| `taskForm.validation.link` | This link is not valid | লিংকটি সঠিক নয় |
| `taskForm.validation.instructions` | Submission instructions required | জমা দেওয়ার নির্দেশনা দিতে হবে |
| `taskForm.categories.social` | Social Media | সোশ্যাল মিডিয়া |
| `taskForm.categories.video` | Video & Audio | ভিডিও ও অডিও |
| `taskForm.categories.writing` | Writing & Reviews | লেখা ও রিভিউ |
| `taskForm.categories.app` | App Testing | অ্যাপ টেস্টিং |
| `taskForm.categories.research` | Research | গবেষণা |
| `taskForm.categories.data` | Data Entry | ডেটা এন্ট্রি |
| `taskForm.categories.other` | Other | অন্যান্য |

## navigator

17 strings, 657 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `navigator.title` | Take me to… | আমাকে নিয়ে যাও… |
| `navigator.placeholder` | Where do you want to go? e.g. “show my withdrawals” | কোথায় যেতে চান? যেমন “আমার উত্তোলন দেখাও” |
| `navigator.go` | Go | যান |
| `navigator.voice` | Speak | বলুন |
| `navigator.hint` | Press Ctrl+K any time. This only takes you to pages. It never submits, pays or changes anything. | যেকোনো সময় Ctrl+K চাপুন। এটি শুধু পাতায় নিয়ে যায়। কিছু জমা, পেমেন্ট বা পরিবর্তন করে না। |
| `navigator.closest` | Did you mean one of these? | এগুলোর কোনোটি কি বোঝাতে চেয়েছেন? |
| `navigator.noMatch` | I couldn't tell where you want to go. Try naming a page, like “earnings” or “leaderboard”. | কোথায় যেতে চান বুঝতে পারিনি। “আয়” বা “লিডারবোর্ড”-এর মতো কোনো পাতার নাম বলুন। |
| `navigator.doing` | Doing: {step} ({index}/{total}) | করছি: {step} ({index}/{total}) |
| `navigator.cancel` | Cancel | বাতিল |
| `navigator.stopped` | I couldn't finish that. You can go there yourself from the menu. | এটি শেষ করতে পারিনি। মেনু থেকে নিজে সেখানে যেতে পারেন। |
| `navigator.noVoice` | Voice input isn't available in this browser. | এই ব্রাউজারে ভয়েস ইনপুট নেই। |
| `navigator.helpTitle` | What can I ask? | কী জিজ্ঞাসা করতে পারি? |
| `navigator.example1` | “Show my pending withdrawals” | “আমার অপেক্ষমাণ উত্তোলন দেখাও” |
| `navigator.example2` | “Go to the leaderboard and scroll to the top ten” | “লিডারবোর্ডে গিয়ে প্রথম দশে স্ক্রল করো” |
| `navigator.example3` | “Open the task form” | “টাস্ক ফর্ম খোলো” |
| `navigator.safe` | The navigator only moves you around. Anything that moves money or changes data stays a button you press yourself. | নেভিগেটর শুধু আপনাকে ঘুরিয়ে দেখায়। টাকা বা তথ্য বদলায় এমন কাজ আপনার নিজের চাপা বাটনেই থাকে। |
| `navigator.close` | Close | বন্ধ করুন |

## workerWithdrawals

28 strings, 640 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `workerWithdrawals.insufficient` | Insufficient balance. Your balance is {coins} coins. | ব্যালেন্স যথেষ্ট নয়। আপনার ব্যালেন্স {coins} কয়েন। |
| `workerWithdrawals.confirmTitle` | Confirm Withdrawal | উত্তোলন নিশ্চিত করুন |
| `workerWithdrawals.confirmBody` | Withdraw {coins} coins (≈ {usd} USD) via {system}? | {system} মাধ্যমে {coins} কয়েন (≈ {usd} ডলার) উত্তোলন করবেন? |
| `workerWithdrawals.confirmYes` | Yes, withdraw | হ্যাঁ, উত্তোলন করুন |
| `workerWithdrawals.cancel` | Cancel | বাতিল |
| `workerWithdrawals.submitted` | Withdrawal request submitted! | উত্তোলনের অনুরোধ জমা হয়েছে! |
| `workerWithdrawals.title` | Withdrawals | উত্তোলন |
| `workerWithdrawals.subtitle` | Request withdrawals and view your payout history. | উত্তোলনের অনুরোধ করুন এবং পাওনার ইতিহাস দেখুন। |
| `workerWithdrawals.available` | Available Balance | ব্যবহারযোগ্য ব্যালেন্স |
| `workerWithdrawals.coins` | coins | কয়েন |
| `workerWithdrawals.needMore` | Need {n} more coins | আরও {n} কয়েন দরকার |
| `workerWithdrawals.toRequest` | to request a withdrawal | উত্তোলনের অনুরোধ করতে |
| `workerWithdrawals.requestTitle` | Request Withdrawal | উত্তোলনের অনুরোধ |
| `workerWithdrawals.coinsToWithdraw` | Coins to Withdraw | উত্তোলনের কয়েন |
| `workerWithdrawals.usdAmount` | USD Amount | ডলারের পরিমাণ |
| `workerWithdrawals.method` | Payment Method | পেমেন্ট পদ্ধতি |
| `workerWithdrawals.account` | Account / Number | অ্যাকাউন্ট / নম্বর |
| `workerWithdrawals.submitting` | Submitting… | জমা হচ্ছে… |
| `workerWithdrawals.needAtLeast` | You need at least {n} coins to withdraw. | উত্তোলনের জন্য কমপক্ষে {n} কয়েন দরকার। |
| `workerWithdrawals.earnMore` | Complete more tasks to earn coins! | কয়েন আয় করতে আরও টাস্ক সম্পন্ন করুন! |
| `workerWithdrawals.history` | Withdrawal History | উত্তোলনের ইতিহাস |
| `workerWithdrawals.requests` | {count, plural, one {# request} other {# requests}} | {count, plural, one {#টি অনুরোধ} other {#টি অনুরোধ}} |
| `workerWithdrawals.none` | No withdrawal requests yet | এখনও কোনো উত্তোলনের অনুরোধ নেই |
| `workerWithdrawals.coinsLabel` | Coins | কয়েন |
| `workerWithdrawals.amount` | Amount | পরিমাণ |
| `workerWithdrawals.rejectedReason` | Reason: {reason} | কারণ: {reason} |
| `workerWithdrawals.codeLabel` | Code from your authenticator app (or a recovery code) | আপনার অথেন্টিকেটর অ্যাপের কোড (অথবা একটি রিকভারি কোড) |
| `workerWithdrawals.codeMissing` | Type the code | কোডটি লিখুন |

## publicTasks

27 strings, 609 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `publicTasks.eyebrow` | Explore the marketplace | মার্কেটপ্লেস ঘুরে দেখুন |
| `publicTasks.title` | Find your next task | আপনার পরবর্তী টাস্ক খুঁজুন |
| `publicTasks.subtitle` | Search, filter, and sort through open tasks posted by verified buyers. Every reward is shown before you apply — no surprises. | যাচাইকৃত ক্রেতাদের পোস্ট করা খোলা টাস্ক খুঁজুন, ফিল্টার ও সাজিয়ে নিন। আবেদনের আগেই প্রতিটি পুরস্কার দেখানো হয় — কোনো চমক নেই। |
| `publicTasks.searchPlaceholder` | Search by task title… | টাস্কের শিরোনাম দিয়ে খুঁজুন… |
| `publicTasks.searchLabel` | Search tasks | টাস্ক খুঁজুন |
| `publicTasks.categoryLabel` | Filter by category | ক্যাটেগরি অনুযায়ী ফিল্টার |
| `publicTasks.allCategories` | All categories | সব ক্যাটেগরি |
| `publicTasks.payoutLabel` | Filter by minimum payout | সর্বনিম্ন পাওনা অনুযায়ী ফিল্টার |
| `publicTasks.anyPayout` | Any payout | যেকোনো পাওনা |
| `publicTasks.atLeast` | ≥ {n} coins | ≥ {n} কয়েন |
| `publicTasks.sortLabel` | Sort tasks | টাস্ক সাজান |
| `publicTasks.sort.newest` | Newest first | নতুন আগে |
| `publicTasks.sort.highest` | Highest payout | সর্বোচ্চ পাওনা |
| `publicTasks.sort.lowest` | Lowest payout | সর্বনিম্ন পাওনা |
| `publicTasks.sort.deadline` | Earliest deadline | সবচেয়ে কাছের শেষ তারিখ |
| `publicTasks.active` | Active: | সক্রিয়: |
| `publicTasks.clearAll` | Clear all | সব মুছুন |
| `publicTasks.loading` | Loading tasks… | টাস্ক লোড হচ্ছে… |
| `publicTasks.count` | {count, plural, one {{n} open task} other {{n} open tasks}} | {count, plural, one {{n}টি খোলা টাস্ক} other {{n}টি খোলা টাস্ক}} |
| `publicTasks.updating` | Updating… | হালনাগাদ হচ্ছে… |
| `publicTasks.noneTitle` | No tasks found | কোনো টাস্ক পাওয়া যায়নি |
| `publicTasks.noneBody` | Try adjusting your search or filters. | আপনার খোঁজ বা ফিল্টার বদলে দেখুন। |
| `publicTasks.by` | by {name} | {name}-এর পোস্ট |
| `publicTasks.coins` | <n></n> coins | <n></n> কয়েন |
| `publicTasks.slots` | {count, plural, one {<n></n> slot left} other {<n></n> slots left}} | {count, plural, one {<n></n>টি জায়গা বাকি} other {<n></n>টি জায়গা বাকি}} |
| `publicTasks.deadline` | Deadline: {date} | শেষ তারিখ: {date} |
| `publicTasks.view` | View Details | বিস্তারিত দেখুন |

## badgesCard

18 strings, 605 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `badgesCard.label` | Badges and weekly leaderboard | ব্যাজ ও সাপ্তাহিক লিডারবোর্ড |
| `badgesCard.badges` | Badges | ব্যাজ |
| `badgesCard.streak` | longest streak: {count, plural, one {# day} other {# days}} | দীর্ঘতম ধারা: {count, plural, one {# দিন} other {# দিন}} |
| `badgesCard.top` | This week's top earners | এই সপ্তাহের সেরা আয়কারীরা |
| `badgesCard.noOne` | No one has earned this week yet. | এই সপ্তাহে এখনও কেউ আয় করেননি। |
| `badgesCard.coins` | {n} coins | {n} কয়েন |
| `badgesCard.yourRank` | Your rank: {rank} of {total} ({coins} coins). | আপনার অবস্থান: {total} জনের মধ্যে {rank} ({coins} কয়েন)। |
| `badgesCard.notOnBoard` | You are not on the board yet. It lists workers at level Regular or above who earned this week. | আপনি এখনও তালিকায় নেই। এতে এই সপ্তাহে আয় করা নিয়মিত বা তার উপরের স্তরের কর্মীরা থাকেন। |
| `badgesCard.items.first_task.name` | First Task | প্রথম টাস্ক |
| `badgesCard.items.first_task.description` | Your first approved submission. | আপনার প্রথম অনুমোদিত সাবমিশন। |
| `badgesCard.items.approved_100.name` | 100 Approved | ১০০টি অনুমোদিত |
| `badgesCard.items.approved_100.description` | 100 approved submissions. | ১০০টি অনুমোদিত সাবমিশন। |
| `badgesCard.items.streak_30.name` | 30-Day Streak | ৩০ দিনের ধারা |
| `badgesCard.items.streak_30.description` | An approved submission on 30 days in a row (Dhaka time). | টানা ৩০ দিন অনুমোদিত সাবমিশন (ঢাকার সময়)। |
| `badgesCard.items.zero_disputes_90.name` | Zero Disputes in 90 Days | ৯০ দিনে কোনো বিরোধ নেই |
| `badgesCard.items.zero_disputes_90.description` | At least 10 approved submissions in the last 90 days and no appeals opened. | গত ৯০ দিনে অন্তত ১০টি অনুমোদিত সাবমিশন এবং কোনো আপিল খোলা হয়নি। |
| `badgesCard.items.top10_week.name` | Top 10 This Week | এই সপ্তাহের সেরা ১০ |
| `badgesCard.items.top10_week.description` | Among the ten top earners of the current week. | চলতি সপ্তাহের সেরা দশ আয়কারীর একজন। |

## buyerDisputes

26 strings, 592 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `buyerDisputes.replyAdded` | Your reply was added | আপনার উত্তর যোগ হয়েছে |
| `buyerDisputes.yourSide` | Your side | আপনার পক্ষ |
| `buyerDisputes.placeholder` | Explain why you rejected it (at least 30 characters) | কেন বাতিল করেছিলেন তা লিখুন (কমপক্ষে ৩০ অক্ষর) |
| `buyerDisputes.cancel` | Cancel | বাতিল |
| `buyerDisputes.minChars` | Write at least 30 characters | কমপক্ষে ৩০ অক্ষর লিখুন |
| `buyerDisputes.title` | Disputes | বিরোধ |
| `buyerDisputes.subtitle` | Workers can appeal a rejection. You have 48 hours to add your side before an admin decides. | কর্মীরা বাতিলের বিরুদ্ধে আপিল করতে পারেন। অ্যাডমিন সিদ্ধান্ত নেওয়ার আগে নিজের কথা জানাতে আপনার হাতে ৪৮ ঘণ্টা আছে। |
| `buyerDisputes.loading` | Loading… | লোড হচ্ছে… |
| `buyerDisputes.none` | No disputes | কোনো বিরোধ নেই |
| `buyerDisputes.task` | Task | টাস্ক |
| `buyerDisputes.status.open` | Waiting for an admin | অ্যাডমিনের অপেক্ষায় |
| `buyerDisputes.status.under_review` | Under review | রিভিউ চলছে |
| `buyerDisputes.status.resolved_worker` | Decided for the worker | কর্মীর পক্ষে সিদ্ধান্ত |
| `buyerDisputes.status.resolved_buyer` | Decided for you | আপনার পক্ষে সিদ্ধান্ত |
| `buyerDisputes.status.withdrawn` | Withdrawn by the worker | কর্মী প্রত্যাহার করেছেন |
| `buyerDisputes.appealed` | Appealed {when} | আপিল করা হয়েছে {when} |
| `buyerDisputes.coins` | {n} coins | {n} কয়েন |
| `buyerDisputes.yourReason` | Your reason: | আপনার কারণ: |
| `buyerDisputes.workerSays` | Worker says: | কর্মী বলছেন: |
| `buyerDisputes.yourReply` | Your reply: | আপনার উত্তর: |
| `buyerDisputes.adminNote` | Admin note: | অ্যাডমিনের নোট: |
| `buyerDisputes.add` | Add your side | আপনার পক্ষ যোগ করুন |
| `buyerDisputes.sentToAdmin` | Sent to an admin automatically {when} | স্বয়ংক্রিয়ভাবে অ্যাডমিনের কাছে পাঠানো হয়েছে {when} |
| `buyerDisputes.whyChecked` | Many of your earlier rejections were overturned, so an admin checks each new one. | আপনার আগের অনেক বাতিল উল্টে গেছে, তাই প্রতিটি নতুন বাতিল একজন অ্যাডমিন যাচাই করেন। |
| `buyerDisputes.workerSilent` | The worker has not added their side yet. | কর্মী এখনো নিজের কথা জানাননি। |
| `buyerDisputes.acceptedByWorker` | Accepted by the worker | কর্মী মেনে নিয়েছেন |

## rejection

23 strings, 582 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `rejection.accepted` | Rejection accepted | বাতিল মেনে নেওয়া হয়েছে |
| `rejection.appealSent` | Appeal sent. An admin will review it. | আপিল পাঠানো হয়েছে। একজন অ্যাডমিন এটি দেখবেন। |
| `rejection.withdrawn` | Appeal withdrawn | আপিল প্রত্যাহার করা হয়েছে |
| `rejection.appealTitle` | Appeal this rejection | এই বাতিলের বিরুদ্ধে আপিল করুন |
| `rejection.statementPlaceholder` | Explain why the rejection is unfair (at least 30 characters) | বাতিলটি কেন অন্যায্য তা লিখুন (কমপক্ষে ৩০ অক্ষর) |
| `rejection.evidencePlaceholder` | Optional: link to an extra screenshot (https://…) | ঐচ্ছিক: অতিরিক্ত স্ক্রিনশটের লিংক (https://…) |
| `rejection.sendAppeal` | Send appeal | আপিল পাঠান |
| `rejection.cancel` | Cancel | বাতিল |
| `rejection.minChars` | Write at least 30 characters | কমপক্ষে ৩০ অক্ষর লিখুন |
| `rejection.underReview` | Appeal under review | আপিল রিভিউয়ের অপেক্ষায় |
| `rejection.withdrawHint` | Drop the appeal and accept the rejection | আপিল তুলে নিয়ে বাতিল মেনে নিন |
| `rejection.withdraw` | Withdraw appeal | আপিল প্রত্যাহার |
| `rejection.finalOn` | Final on {when} | চূড়ান্ত হবে {when} |
| `rejection.appealHint` | Ask an admin to review this rejection | একজন অ্যাডমিনকে এই বাতিল রিভিউ করতে বলুন |
| `rejection.appeal` | Appeal | আপিল |
| `rejection.acceptHint` | Accept this rejection now | এখনই এই বাতিল মেনে নিন |
| `rejection.accept` | Accept rejection | বাতিল মেনে নিন |
| `rejection.adminChecks` | An admin checks this rejection | একজন অ্যাডমিন এই বাতিলটি যাচাই করছেন |
| `rejection.sideUntil` | Time for your side: until {when} | আপনার পক্ষ জানানোর সময়: {when} পর্যন্ত |
| `rejection.addSide` | Add your side | আপনার পক্ষ যোগ করুন |
| `rejection.addSideHint` | Tell the admin why the rejection is unfair | বাতিলটি কেন অন্যায্য তা অ্যাডমিনকে জানান |
| `rejection.sendSide` | Send to the admin | অ্যাডমিনকে পাঠান |
| `rejection.sideSent` | Sent. The admin will read it. | পাঠানো হয়েছে। অ্যাডমিন এটি পড়বেন। |

## push

12 strings, 529 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `push.denied` | Notifications are blocked in your browser settings. | আপনার ব্রাউজারের সেটিংসে নোটিফিকেশন বন্ধ করা আছে। |
| `push.notConfigured` | Push notifications are not set up on this server yet. | এই সার্ভারে এখনও পুশ নোটিফিকেশন চালু করা হয়নি। |
| `push.failed` | Could not turn on notifications on this device. | এই ডিভাইসে নোটিফিকেশন চালু করা যায়নি। |
| `push.saveFailed` | Could not save that setting. | সেটিংটি সংরক্ষণ করা যায়নি। |
| `push.iosHint` | On iPhone and iPad, tap Share, then <b>Add to Home Screen</b>, open TaskHub from the home screen, and come back here to turn on notifications (iOS 16.4 or later). | আইফোন ও আইপ্যাডে শেয়ারে ট্যাপ করুন, তারপর <b>হোম স্ক্রিনে যোগ করুন</b> বেছে নিন, হোম স্ক্রিন থেকে TaskHub খুলুন এবং নোটিফিকেশন চালু করতে এখানে ফিরে আসুন (iOS ১৬.৪ বা তার পরের সংস্করণ)। |
| `push.unsupported` | This browser does not support push notifications. | এই ব্রাউজার পুশ নোটিফিকেশন সমর্থন করে না। |
| `push.turnOff` | Turn off notifications on this device | এই ডিভাইসে নোটিফিকেশন বন্ধ করুন |
| `push.turnOn` | Enable notifications | নোটিফিকেশন চালু করুন |
| `push.kinds.chat` | New chat messages | নতুন চ্যাট বার্তা |
| `push.kinds.approvals` | Approvals and task updates | অনুমোদন ও টাস্কের খবর |
| `push.kinds.payouts` | Payments and withdrawals | পেমেন্ট ও উত্তোলন |
| `push.kinds.promotions` | Offers and news | অফার ও খবর |

## workerTask

28 strings, 529 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `workerTask.sent` | Submission sent! Waiting for buyer review. | সাবমিশন পাঠানো হয়েছে! ক্রেতার রিভিউয়ের অপেক্ষায়। |
| `workerTask.failed` | Submission failed | সাবমিশন ব্যর্থ হয়েছে |
| `workerTask.notFound` | Task not found | টাস্ক পাওয়া যায়নি |
| `workerTask.payout` | Payout | পাওনা |
| `workerTask.slotsLeft` | Slots Left | জায়গা বাকি |
| `workerTask.deadline` | Deadline | শেষ তারিখ |
| `workerTask.timeLeft` | Time Left | বাকি সময় |
| `workerTask.ended` | Ended | শেষ হয়ে গেছে |
| `workerTask.description` | Description | বিবরণ |
| `workerTask.instructions` | Submission Instructions | জমা দেওয়ার নির্দেশনা |
| `workerTask.postedBy` | Posted by {name} | পোস্ট করেছেন {name} |
| `workerTask.messageBuyer` | Message Buyer | ক্রেতাকে বার্তা পাঠান |
| `workerTask.closed` | This task is no longer accepting submissions. | এই টাস্কে আর সাবমিশন নেওয়া হচ্ছে না। |
| `workerTask.submitTitle` | Submit Your Work | আপনার কাজ জমা দিন |
| `workerTask.details` | Submission Details | সাবমিশনের বিবরণ |
| `workerTask.detailsPlaceholder` | Describe what you did and provide any relevant details… | আপনি কী করেছেন লিখুন এবং প্রয়োজনীয় তথ্য দিন… |
| `workerTask.proofHelp` | Add a picture, a link, or both. | ছবি, লিংক বা দুটোই দিন। |
| `workerTask.proofLinks` | Proof Links | প্রমাণের লিংক |
| `workerTask.addLink` | Add another link | আরেকটি লিংক যোগ করুন |
| `workerTask.removeLink` | Remove this link | এই লিংকটি সরান |
| `workerTask.badLinks` | Invalid or missing links | লিংক ভুল বা নেই |
| `workerTask.proofImage` | Proof Image | প্রমাণের ছবি |
| `workerTask.previewAlt` | Proof preview | প্রমাণের প্রিভিউ |
| `workerTask.submitting` | Submitting… | জমা হচ্ছে… |
| `workerTask.submit` | Submit Work | কাজ জমা দিন |
| `workerTask.validation.needDetails` | Please provide submission details | অনুগ্রহ করে সাবমিশনের বিবরণ দিন |
| `workerTask.validation.needProof` | Add a picture or a link as proof. | প্রমাণ হিসেবে একটি ছবি বা লিংক দিন। |
| `workerTask.validation.badUrl` | Invalid URL | লিংকটি সঠিক নয় |

## bulkTasks

19 strings, 509 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `bulkTasks.posted` | {created} tasks posted for {cost} coins | {cost} কয়েনে {created}টি টাস্ক পোস্ট হয়েছে |
| `bulkTasks.back` | Back | পেছনে |
| `bulkTasks.title` | Post many tasks | একসাথে অনেক টাস্ক পোস্ট করুন |
| `bulkTasks.subtitle` | Up to 500 rows. Every row is checked first. If one row has an error, nothing is posted. | সর্বোচ্চ ৫০০ সারি। আগে প্রতিটি সারি যাচাই করা হয়। একটি সারিতে ভুল থাকলে কিছুই পোস্ট হবে না। |
| `bulkTasks.template` | Download the CSV template | CSV টেমপ্লেট ডাউনলোড করুন |
| `bulkTasks.summary` | {rows} rows, {bad} with errors. Total cost: <b>{cost} coins</b>. | {rows}টি সারি, {bad}টিতে ভুল আছে। মোট খরচ: <b>{cost} কয়েন</b>। |
| `bulkTasks.line` | Line | লাইন |
| `bulkTasks.rowTitle` | Title | শিরোনাম |
| `bulkTasks.reward` | Reward × workers | পুরস্কার × কর্মী |
| `bulkTasks.problems` | Problems | সমস্যা |
| `bulkTasks.working` | Working… | কাজ চলছে… |
| `bulkTasks.post` | Post {count} tasks for {cost} coins | {cost} কয়েনে {count}টি টাস্ক পোস্ট করুন |
| `bulkTasks.fix` | Fix the errors and upload again | ভুলগুলো ঠিক করে আবার আপলোড করুন |
| `bulkTasks.file` | CSV file | CSV ফাইল |
| `bulkTasks.fileProblems.empty` | The file is empty. | ফাইলটি খালি। |
| `bulkTasks.fileProblems.noRows` | The file has a header but no rows. | ফাইলে শুধু কলামের নাম আছে, কোনো সারি নেই। |
| `bulkTasks.fileProblems.missingColumns` | Missing columns: <c>{columns}</c> | এই কলামগুলো নেই: <c>{columns}</c> |
| `bulkTasks.fileProblems.unknownColumns` | Unknown columns: <c>{columns}</c> | এই কলামগুলো অচেনা: <c>{columns}</c> |
| `bulkTasks.fileProblems.tooManyRows` | Too many rows: {rows}. The limit is {max}. | সারি বেশি হয়ে গেছে: {rows}টি। সর্বোচ্চ সীমা {max}টি। |

## taskSuccess

20 strings, 489 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `taskSuccess.title` | Your task is live! | আপনার টাস্ক চালু হয়েছে! |
| `taskSuccess.subtitle` | Workers have been notified. You've successfully posted a new opportunity on TaskHub. | কর্মীদের জানানো হয়েছে। আপনি TaskHub-এ সফলভাবে একটি নতুন কাজ পোস্ট করেছেন। |
| `taskSuccess.identification` | Task Identification | টাস্কের পরিচিতি |
| `taskSuccess.status` | Status | অবস্থা |
| `taskSuccess.active` | Active & Visible | সক্রিয় ও দৃশ্যমান |
| `taskSuccess.category` | Category | ক্যাটেগরি |
| `taskSuccess.general` | General | সাধারণ |
| `taskSuccess.budget` | Project Budget | প্রকল্পের বাজেট |
| `taskSuccess.perWorker` | coins / worker | কয়েন / কর্মী |
| `taskSuccess.desired` | Desired Workers | প্রয়োজনীয় কর্মী |
| `taskSuccess.milestones` | Next Milestones | পরবর্তী ধাপ |
| `taskSuccess.reviewTitle` | Review Submissions | সাবমিশন রিভিউ করুন |
| `taskSuccess.reviewBody` | Workers will start submitting soon. Review them from your submissions page. | কর্মীরা শিগগিরই জমা দেওয়া শুরু করবেন। সাবমিশন পেজ থেকে রিভিউ করুন। |
| `taskSuccess.approveTitle` | Approve or Reject | অনুমোদন বা বাতিল |
| `taskSuccess.approveBody` | Approve quality work to release coins, or reject with a reason to maintain standards. | ভালো কাজ অনুমোদন করে কয়েন ছাড়ুন, অথবা মান ধরে রাখতে কারণসহ বাতিল করুন। |
| `taskSuccess.viewLive` | View Live Task | চালু টাস্ক দেখুন |
| `taskSuccess.another` | Create Another Task | আরেকটি টাস্ক তৈরি করুন |
| `taskSuccess.copy` | Copy Task Link | টাস্কের লিংক কপি করুন |
| `taskSuccess.mode` | Task Mode: Live | টাস্কের অবস্থা: চালু |
| `taskSuccess.notified` | Workers Notified | কর্মীদের জানানো হয়েছে |

## workerTasks

23 strings, 480 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `workerTasks.title` | Browse Tasks | টাস্ক দেখুন |
| `workerTasks.subtitle` | Find tasks that match your skills | আপনার দক্ষতার সাথে মানানসই টাস্ক খুঁজুন |
| `workerTasks.search` | Search tasks… | টাস্ক খুঁজুন… |
| `workerTasks.allCategories` | All Categories | সব ক্যাটেগরি |
| `workerTasks.minPayout` | Min payout | সর্বনিম্ন পাওনা |
| `workerTasks.sort.-createdAt` | Newest | নতুন |
| `workerTasks.sort.-payableAmount` | Highest Payout | সর্বোচ্চ পাওনা |
| `workerTasks.sort.completionDate` | Deadline Soon | শেষ তারিখ কাছে |
| `workerTasks.none` | No tasks found | কোনো টাস্ক পাওয়া যায়নি |
| `workerTasks.by` | by {name} | {name}-এর |
| `workerTasks.coins` | coins | কয়েন |
| `workerTasks.slotsLeft` | slots left | জায়গা বাকি |
| `workerTasks.deadline` | Deadline: {date} | শেষ তারিখ: {date} |
| `workerTasks.viewDetails` | View Details | বিস্তারিত দেখুন |
| `workerTasks.smart.label` | Smart search | স্মার্ট সার্চ |
| `workerTasks.smart.placeholder` | Describe what you want to do, for example: write short product descriptions | আপনি কী কাজ করতে চান লিখুন, যেমন: পণ্যের ছোট বর্ণনা লেখা |
| `workerTasks.smart.go` | Search | খুঁজুন |
| `workerTasks.smart.searching` | Searching… | খোঁজা হচ্ছে… |
| `workerTasks.smart.tooShort` | Write at least 2 characters. | কমপক্ষে ২টি অক্ষর লিখুন। |
| `workerTasks.smart.modeSemantic` | Matched by meaning and by words. | অর্থ ও শব্দ দিয়ে মেলানো হয়েছে। |
| `workerTasks.smart.modeKeywords` | Matched by words in the title and category. Matching by meaning is not switched on for this site yet. | টাইটেল ও ক্যাটাগরির শব্দ দিয়ে মেলানো হয়েছে। অর্থ দিয়ে মেলানো এখনও এই সাইটে চালু নেই। |
| `workerTasks.smart.none` | No open tasks match "{q}". | "{q}"-এর সঙ্গে মেলে এমন কোনো খোলা টাস্ক নেই। |
| `workerTasks.smart.coins` | {n} coins | {n} কয়েন |

## coinActivity

30 strings, 441 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `coinActivity.title` | Recent coin activity | সাম্প্রতিক কয়েন লেনদেন |
| `coinActivity.loading` | Loading… | লোড হচ্ছে… |
| `coinActivity.error` | Could not load your coin activity. | আপনার কয়েন লেনদেন লোড করা যায়নি। |
| `coinActivity.none` | No coin activity yet. | এখনও কোনো কয়েন লেনদেন নেই। |
| `coinActivity.coins` | coins | কয়েন |
| `coinActivity.refWithdrawal` | WDR #{id} | উত্তোলন #{id} |
| `coinActivity.refPayment` | PAY #{id} | পেমেন্ট #{id} |
| `coinActivity.refTask` | Task #{id} | টাস্ক #{id} |
| `coinActivity.showMore` | Show more | আরও দেখুন |
| `coinActivity.reason` | Reason: {reason} | কারণ: {reason} |
| `coinActivity.types.topup` | Coins purchased | কয়েন কেনা |
| `coinActivity.types.signup_bonus` | Welcome bonus | স্বাগত বোনাস |
| `coinActivity.types.referral_reward` | Referral reward | রেফারেল পুরস্কার |
| `coinActivity.types.weekly_prize` | Weekly leaderboard prize | সাপ্তাহিক লিডারবোর্ড পুরস্কার |
| `coinActivity.types.task_fund` | Task funded | টাস্কে কয়েন রাখা |
| `coinActivity.types.task_adjust` | Task budget changed | টাস্কের বাজেট বদলেছে |
| `coinActivity.types.task_reprice` | Task budget changed | টাস্কের বাজেট বদলেছে |
| `coinActivity.types.task_refund` | Task refund | টাস্কের টাকা ফেরত |
| `coinActivity.types.submission_payout` | Task payout | টাস্কের পাওনা |
| `coinActivity.types.submission_reject_refund` | Task refund | টাস্কের টাকা ফেরত |
| `coinActivity.types.withdrawal` | Withdrawal | উত্তোলন |
| `coinActivity.types.admin_adjustment` | Balance adjustment | ব্যালেন্স সমন্বয় |
| `coinActivity.types.forfeit` | Balance removed | ব্যালেন্স কেটে নেওয়া |
| `coinActivity.types.reversal` | Correction | সংশোধন |
| `coinActivity.types.dispute_won` | Payout after an appeal | আপিলের পর পাওনা |
| `coinActivity.types.withdrawal_request` | Withdrawal | উত্তোলন |
| `coinActivity.types.withdrawal_return` | Withdrawal returned | উত্তোলনের কয়েন ফেরত |
| `coinActivity.types.withdrawal_paid` | Withdrawal paid out | উত্তোলন পরিশোধ |
| `coinActivity.types.opening` | Opening balance | শুরুর ব্যালেন্স |
| `coinActivity.types.other` | Coin movement | কয়েন লেনদেন |

## editTask

20 strings, 409 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `editTask.saveTitle` | Save changes? | পরিবর্তন সংরক্ষণ করবেন? |
| `editTask.saveText` | Your task will be updated with the new details. | আপনার টাস্ক নতুন বিবরণ দিয়ে হালনাগাদ হবে। |
| `editTask.saveYes` | Yes, save | হ্যাঁ, সংরক্ষণ করুন |
| `editTask.cancel` | Cancel | বাতিল |
| `editTask.updated` | Task updated! | টাস্ক হালনাগাদ হয়েছে! |
| `editTask.title` | Edit Task | টাস্ক সম্পাদনা |
| `editTask.taskTitle` | Task Title | টাস্কের শিরোনাম |
| `editTask.description` | Description | বিবরণ |
| `editTask.instructions` | Submission Instructions | জমা দেওয়ার নির্দেশনা |
| `editTask.category` | Category | ক্যাটেগরি |
| `editTask.selectCategory` | Select category | ক্যাটেগরি বেছে নিন |
| `editTask.deadline` | Completion Deadline | সম্পন্ন করার শেষ তারিখ |
| `editTask.workers` | Required Workers | প্রয়োজনীয় কর্মী |
| `editTask.payout` | Payout per Worker | প্রতি কর্মীর পাওনা |
| `editTask.imageUrl` | Task Image URL | টাস্কের ছবির URL |
| `editTask.saving` | Saving… | সংরক্ষণ হচ্ছে… |
| `editTask.save` | Save Changes | পরিবর্তন সংরক্ষণ করুন |
| `editTask.minSeconds` | Minimum time on the task (seconds, optional) | টাস্কে ন্যূনতম সময় (সেকেন্ড, ঐচ্ছিক) |
| `editTask.minSecondsHelp` | For example 120 for a 2-minute video. Workers cannot submit sooner than this after opening the task. | যেমন ২ মিনিটের ভিডিওর জন্য ১২০। টাস্ক খোলার পর এর আগে কর্মীরা জমা দিতে পারবেন না। |
| `editTask.back` | Back to my tasks | আমার টাস্কে ফিরে যান |

## blog

20 strings, 402 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `blog.badge` | TaskHub Blog | টাস্কহাব ব্লগ |
| `blog.title` | Insights for the modern task economy | আধুনিক টাস্ক অর্থনীতির জন্য কিছু কথা |
| `blog.subtitle` | Practical guides for workers, buyers, and anyone building a career around flexible digital work. | কর্মী, ক্রেতা এবং নমনীয় ডিজিটাল কাজকে ঘিরে ক্যারিয়ার গড়তে চান এমন সবার জন্য ব্যবহারিক নির্দেশিকা। |
| `blog.englishOnly` | The articles are written in English. | লেখাগুলো এখনো শুধু ইংরেজিতে পাওয়া যায়। |
| `blog.featured` | Featured | বিশেষ লেখা |
| `blog.readTime` | {minutes} min read | পড়তে {minutes} মিনিট |
| `blog.readArticle` | Read article | লেখাটি পড়ুন |
| `blog.read` | Read | পড়ুন |
| `blog.by` | By the TaskHub team | টাস্কহাব দল |
| `blog.allArticles` | All articles | সব লেখা |
| `blog.keyTakeaways` | Key takeaways | মূল কথা |
| `blog.ctaTitle` | Ready to put this into practice? | এটি কাজে লাগাতে প্রস্তুত? |
| `blog.ctaBody` | Create a free TaskHub account and start today. | বিনামূল্যে একটি টাস্কহাব অ্যাকাউন্ট খুলুন এবং আজই শুরু করুন। |
| `blog.getStarted` | Get Started | শুরু করুন |
| `blog.moreToRead` | More to read | আরও পড়ুন |
| `blog.tags.Workers` | Workers | কর্মী |
| `blog.tags.Guides` | Guides | নির্দেশিকা |
| `blog.tags.Buyers` | Buyers | ক্রেতা |
| `blog.tags.Finance` | Finance | অর্থ |
| `blog.tags.Community` | Community | কমিউনিটি |

## leaderboard

17 strings, 396 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `leaderboard.eyebrow` | Hall of Fame | হল অফ ফেম |
| `leaderboard.title` | Top Earners | সেরা আয়কারীরা |
| `leaderboard.titleAccent` | All Time | সর্বকালের |
| `leaderboard.subtitle` | The highest-earning workers on TaskHub, ranked by total coins earned through approved submissions. Could your name be here? | TaskHub-এর সবচেয়ে বেশি আয় করা কর্মীরা, অনুমোদিত সাবমিশন থেকে মোট অর্জিত কয়েনের ভিত্তিতে সাজানো। আপনার নামও কি এখানে থাকতে পারে? |
| `leaderboard.tasks` | {n} tasks | {n}টি টাস্ক |
| `leaderboard.coins` | {n} coins | {n} কয়েন |
| `leaderboard.topEarner` | Top Earner | সেরা আয়কারী |
| `leaderboard.full` | Full Rankings | পূর্ণ র‍্যাঙ্কিং |
| `leaderboard.topCount` | Top {n} workers | সেরা {n} জন কর্মী |
| `leaderboard.worker` | Worker | কর্মী |
| `leaderboard.earned` | Earned | আয় |
| `leaderboard.approved` | {n} approved tasks | {n}টি অনুমোদিত টাস্ক |
| `leaderboard.empty` | No data yet. Complete tasks to appear on the leaderboard. | এখনও কোনো তথ্য নেই। লিডারবোর্ডে আসতে টাস্ক সম্পন্ন করুন। |
| `leaderboard.cta` | Want to be on this list? | এই তালিকায় থাকতে চান? |
| `leaderboard.ctaBody` | Start completing tasks today and climb the ranks. | আজই টাস্ক সম্পন্ন করা শুরু করুন এবং র‍্যাঙ্কে উঠুন। |
| `leaderboard.join` | Join as Worker | কর্মী হিসেবে যোগ দিন |
| `leaderboard.browse` | Browse Tasks | টাস্ক দেখুন |

## messages

17 strings, 372 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `messages.tick.sent` | Sent | পাঠানো হয়েছে |
| `messages.tick.delivered` | Delivered | পৌঁছেছে |
| `messages.tick.read` | Read | পড়া হয়েছে |
| `messages.online` | Online | অনলাইন |
| `messages.lastSeen` | Last seen {when} | সর্বশেষ দেখা {when} |
| `messages.title` | Messages | বার্তা |
| `messages.buyerSubtitle` | Worker conversations | কর্মীদের সাথে কথোপকথন |
| `messages.workerSubtitle` | Task-related conversations | টাস্ক-সংক্রান্ত কথোপকথন |
| `messages.hideLastSeen` | Hide my last seen | আমার সর্বশেষ দেখা লুকান |
| `messages.none` | No conversations yet | এখনও কোনো কথোপকথন নেই |
| `messages.buyerHint` | Workers will message you about your tasks | আপনার টাস্ক নিয়ে কর্মীরা আপনাকে বার্তা পাঠাবেন |
| `messages.workerEmptyHint` | Start by messaging a buyer from a task page | টাস্কের পেজ থেকে একজন ক্রেতাকে বার্তা পাঠিয়ে শুরু করুন |
| `messages.workerSelectHint` | Or start one from a task page | অথবা টাস্কের পেজ থেকে নতুন কথোপকথন শুরু করুন |
| `messages.reconnecting` | Reconnecting… messages sent in the meantime will appear when you are back. | আবার সংযোগ হচ্ছে… এর মধ্যে পাঠানো বার্তা সংযোগ ফিরলে দেখা যাবে। |
| `messages.placeholder` | Message {name}… | {name}-কে বার্তা লিখুন… |
| `messages.enterToSend` | Press Enter to send | পাঠাতে Enter চাপুন |
| `messages.select` | Select a conversation | একটি কথোপকথন বেছে নিন |

## sidebar

35 strings, 372 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `sidebar.activityLog` | Activity Log | কার্যকলাপের লগ |
| `sidebar.analytics` | Analytics | বিশ্লেষণ |
| `sidebar.auditLog` | Audit Log | অডিট লগ |
| `sidebar.ledger` | Coin Ledger | কয়েন লেজার |
| `sidebar.browseTasks` | Browse Tasks | টাস্ক খুঁজুন |
| `sidebar.buyCoins` | Buy Coins | কয়েন কিনুন |
| `sidebar.categories` | Categories | ক্যাটাগরি |
| `sidebar.dashboard` | Dashboard | ড্যাশবোর্ড |
| `sidebar.disputes` | Disputes | বিরোধ |
| `sidebar.earnings` | Earnings | আয় |
| `sidebar.fraudFlags` | Fraud flags | জালিয়াতির পতাকা |
| `sidebar.manageTasks` | Manage Tasks | টাস্ক ব্যবস্থাপনা |
| `sidebar.manageUsers` | Manage Users | ব্যবহারকারী ব্যবস্থাপনা |
| `sidebar.messages` | Messages | বার্তা |
| `sidebar.myProfile` | My Profile | আমার প্রোফাইল |
| `sidebar.mySubmissions` | My Submissions | আমার জমা |
| `sidebar.myTasks` | My Tasks | আমার টাস্ক |
| `sidebar.outbox` | Outbox | আউটবক্স |
| `sidebar.paymentEvents` | Payment Events | পেমেন্টের ঘটনা |
| `sidebar.paymentHistory` | Payment History | পেমেন্টের ইতিহাস |
| `sidebar.payments` | Payments | পেমেন্ট |
| `sidebar.postTask` | Post Task | টাস্ক পোস্ট করুন |
| `sidebar.reviewSubmissions` | Review Submissions | জমা পর্যালোচনা |
| `sidebar.settings` | Settings | সেটিংস |
| `sidebar.submissions` | Submissions | জমা |
| `sidebar.verification` | Verification | যাচাইকরণ |
| `sidebar.withdrawals` | Withdrawals | উত্তোলন |
| `sidebar.workerApplications` | Worker applications | ওয়ার্কার আবেদন |
| `sidebar.support` | Support | সাপোর্ট |
| `sidebar.aiSpend` | AI Spend | এআই খরচ |
| `sidebar.economySettings` | Limits and levels | সীমা ও লেভেল |
| `sidebar.home` | Home | হোম |
| `sidebar.signOut` | Sign out | সাইন আউট |
| `sidebar.developer` | API and Webhooks | এপিআই ও ওয়েবহুক |
| `sidebar.referrals` | Referrals | রেফারেল |

## buyerCoins

17 strings, 368 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `buyerCoins.paid` | Payment successful! Coins added. | পেমেন্ট সফল হয়েছে! কয়েন যোগ হয়েছে। |
| `buyerCoins.added` | {coins} coins added to your account! | আপনার অ্যাকাউন্টে {coins} কয়েন যোগ হয়েছে! |
| `buyerCoins.confirming` | Payment is still being confirmed. Your coins will appear shortly. | পেমেন্ট এখনও নিশ্চিত করা হচ্ছে। আপনার কয়েন শিগগিরই দেখা যাবে। |
| `buyerCoins.confirmFailed` | Could not confirm your payment. Check your payment history. | আপনার পেমেন্ট নিশ্চিত করা যায়নি। পেমেন্টের ইতিহাস দেখুন। |
| `buyerCoins.cancelled` | Payment cancelled. | পেমেন্ট বাতিল হয়েছে। |
| `buyerCoins.title` | Purchase Coins | কয়েন কিনুন |
| `buyerCoins.balance` | Current balance: | বর্তমান ব্যালেন্স: |
| `buyerCoins.coinsValue` | {n} coins | {n} কয়েন |
| `buyerCoins.method` | Payment Method | পেমেন্ট পদ্ধতি |
| `buyerCoins.packages.pkg_10` | Starter | স্টার্টার |
| `buyerCoins.packages.pkg_150` | Basic | বেসিক |
| `buyerCoins.packages.pkg_500` | Pro | প্রো |
| `buyerCoins.packages.pkg_1000` | Elite | এলিট |
| `buyerCoins.coins` | coins | কয়েন |
| `buyerCoins.buy` | Buy Now | এখনই কিনুন |
| `buyerCoins.noteLabel` | Note: | নোট: |
| `buyerCoins.note` | 10 coins = $1 USD. Coins are non-refundable once used to post tasks. | ১০ কয়েন = ১ মার্কিন ডলার। টাস্ক পোস্টে খরচ হয়ে গেলে কয়েন ফেরতযোগ্য নয়। |

## workerEarnings

15 strings, 335 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `workerEarnings.title` | Earnings Portal | আয়ের পোর্টাল |
| `workerEarnings.subtitle` | Manage your task payouts and withdrawals | টাস্কের পাওনা ও উত্তোলন সামলান |
| `workerEarnings.available` | Available Balance | ব্যবহারযোগ্য ব্যালেন্স |
| `workerEarnings.coins` | coins | কয়েন |
| `workerEarnings.withdrawNow` | Withdraw Now | এখন উত্তোলন করুন |
| `workerEarnings.pendingClearance` | Pending Clearance | ছাড়ের অপেক্ষায় |
| `workerEarnings.fromPending` | From pending submissions | অপেক্ষমাণ সাবমিশন থেকে |
| `workerEarnings.awaitingApproval` | Awaiting buyer approval | ক্রেতার অনুমোদনের অপেক্ষায় |
| `workerEarnings.lifetime` | Total Lifetime Earned | মোট অর্জিত আয় |
| `workerEarnings.usdTotal` | ≈ {usd} USD total | ≈ মোট {usd} ডলার |
| `workerEarnings.history` | Transaction History | লেনদেনের ইতিহাস |
| `workerEarnings.historyBody` | Detailed log of payouts and withdrawals | পাওনা ও উত্তোলনের বিস্তারিত তালিকা |
| `workerEarnings.none` | No transactions yet. Complete tasks to start earning. | এখনও কোনো লেনদেন নেই। আয় শুরু করতে টাস্ক সম্পন্ন করুন। |
| `workerEarnings.taskRef` | Task #{id} | টাস্ক #{id} |
| `workerEarnings.withdrawalVia` | Withdrawal via {system} | {system} মাধ্যমে উত্তোলন |

## common

21 strings, 316 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `common.language` | Language | ভাষা |
| `common.loading` | Loading… | লোড হচ্ছে… |
| `common.save` | Save | সংরক্ষণ |
| `common.cancel` | Cancel | বাতিল |
| `common.close` | Close | বন্ধ করুন |
| `common.toggleTheme` | Switch between light and dark | লাইট বা ডার্ক মোড বদলান |
| `common.accountMenu` | Account menu | অ্যাকাউন্ট মেনু |
| `common.readOnlyDemo` | Read-only demo: changes are disabled | শুধু দেখার ডেমো: কিছু বদলানো যায় না |
| `common.openCalendar` | Open the calendar | ক্যালেন্ডার খুলুন |
| `common.previousMonth` | Previous month | আগের মাস |
| `common.nextMonth` | Next month | পরের মাস |
| `common.datePart.day` | dd | দিন |
| `common.datePart.month` | mm | মাস |
| `common.datePart.year` | yyyy | বছর |
| `common.picture.choose` | Choose a picture | ছবি বেছে নিন |
| `common.picture.help` | JPEG, PNG, WebP or GIF. Hidden data, such as where a photo was taken, is removed. | JPEG, PNG, WebP বা GIF। ছবির লুকানো তথ্য, যেমন কোথায় তোলা হয়েছে, মুছে ফেলা হয়। |
| `common.picture.uploading` | Uploading… | আপলোড হচ্ছে… |
| `common.picture.uploaded` | Picture uploaded | ছবি আপলোড হয়েছে |
| `common.picture.wait` | Waiting for the picture… | ছবি আপলোড হওয়া পর্যন্ত অপেক্ষা করুন… |
| `common.picture.change` | Change | বদলান |
| `common.picture.remove` | Remove | সরান |

## referral

10 strings, 316 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `referral.label` | Invite friends | বন্ধুদের আমন্ত্রণ |
| `referral.title` | Invite friends, earn {coins} coins each | বন্ধুদের আমন্ত্রণ জানান, প্রত্যেকের জন্য {coins} কয়েন আয় করুন |
| `referral.copied` | Copied | কপি হয়েছে |
| `referral.copy` | Copy link | লিংক কপি করুন |
| `referral.rules` | You both get {coins} coins when your friend has {worker} (a worker) or {buyer} (a buyer), after a {days}-day wait. It does not pay if the two accounts look like the same person. | আপনার বন্ধুর {worker} (কর্মী হলে) অথবা {buyer} (ক্রেতা হলে) হলে {days} দিন অপেক্ষার পর আপনারা দুজনেই {coins} কয়েন পাবেন। দুটি অ্যাকাউন্ট একই ব্যক্তির মনে হলে কয়েন দেওয়া হয় না। |
| `referral.workerNeeds` | {n} approved submissions | {n}টি অনুমোদিত সাবমিশন |
| `referral.buyerNeeds` | a first paid top-up | প্রথম পেইড টপ-আপ |
| `referral.invited` | Invited | আমন্ত্রিত |
| `referral.qualified` | Qualified | যোগ্য |
| `referral.earned` | Coins earned | অর্জিত কয়েন |

## verifyBanner

4 strings, 316 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `verifyBanner.pending` | Your application is being reviewed. You can browse tasks, but you cannot submit work or withdraw until it is approved. | আপনার আবেদন রিভিউ করা হচ্ছে। আপনি টাস্ক দেখতে পারবেন, কিন্তু অনুমোদনের আগে কাজ জমা দিতে বা উত্তোলন করতে পারবেন না। |
| `verifyBanner.rejected` | Your application was not approved. Open Verification to fix it and apply again. | আপনার আবেদন অনুমোদিত হয়নি। ঠিক করে আবার আবেদন করতে যাচাইকরণ খুলুন। |
| `verifyBanner.unverified` | Finish your verification to start earning. Until then you can browse tasks but not submit work or withdraw. | আয় শুরু করতে যাচাইকরণ শেষ করুন। তার আগে আপনি টাস্ক দেখতে পারবেন, কিন্তু কাজ জমা দিতে বা উত্তোলন করতে পারবেন না। |
| `verifyBanner.link` | Verification | যাচাইকরণ |

## buyerTasks

23 strings, 315 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `buyerTasks.deleted` | Task deleted. Coins refunded. | টাস্ক মুছে ফেলা হয়েছে। কয়েন ফেরত দেওয়া হয়েছে। |
| `buyerTasks.deleteTitle` | Delete Task? | টাস্ক মুছবেন? |
| `buyerTasks.deleteText` | "{title}" will be permanently deleted and coins refunded. | "{title}" স্থায়ীভাবে মুছে যাবে এবং কয়েন ফেরত দেওয়া হবে। |
| `buyerTasks.deleteYes` | Yes, delete | হ্যাঁ, মুছুন |
| `buyerTasks.cancel` | Cancel | বাতিল |
| `buyerTasks.title` | My Tasks | আমার টাস্ক |
| `buyerTasks.subtitle` | Manage all your posted tasks | আপনার পোস্ট করা সব টাস্ক সামলান |
| `buyerTasks.bulk` | Bulk upload | একসাথে আপলোড |
| `buyerTasks.newTask` | New Task | নতুন টাস্ক |
| `buyerTasks.new` | New | নতুন |
| `buyerTasks.colTitle` | Title | শিরোনাম |
| `buyerTasks.colStatus` | Status | অবস্থা |
| `buyerTasks.colWorkers` | Workers | কর্মী |
| `buyerTasks.colPayout` | Payout | পাওনা |
| `buyerTasks.colDeadline` | Deadline | শেষ তারিখ |
| `buyerTasks.colActions` | Actions | কাজ |
| `buyerTasks.emptyTitle` | No tasks yet | এখনও কোনো টাস্ক নেই |
| `buyerTasks.emptyBody` | Post your first task to get work done. | কাজ করিয়ে নিতে আপনার প্রথম টাস্ক পোস্ট করুন। |
| `buyerTasks.post` | Post a Task | টাস্ক পোস্ট করুন |
| `buyerTasks.workersCount` | {filled}/{required} workers | {filled}/{required} জন কর্মী |
| `buyerTasks.coins` | coins | কয়েন |
| `buyerTasks.edit` | Edit | সম্পাদনা |
| `buyerTasks.delete` | Delete | মুছুন |

## withdrawalConfirm

7 strings, 303 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `withdrawalConfirm.incomplete` | This confirmation link is incomplete. Open the link from your email again. | এই নিশ্চিতকরণ লিংকটি অসম্পূর্ণ। ইমেইল থেকে লিংকটি আবার খুলুন। |
| `withdrawalConfirm.title` | Confirm your withdrawal | আপনার উত্তোলন নিশ্চিত করুন |
| `withdrawalConfirm.done` | Confirmed. An admin will review it and pay you. | নিশ্চিত হয়েছে। একজন অ্যাডমিন এটি দেখে আপনাকে পরিশোধ করবেন। |
| `withdrawalConfirm.see` | See my withdrawals | আমার উত্তোলনগুলো দেখুন |
| `withdrawalConfirm.warning` | Only confirm if you asked for this withdrawal. If you did not, do not press the button and change your password. | উত্তোলনটি আপনি চেয়ে থাকলেই কেবল নিশ্চিত করুন। না চেয়ে থাকলে বোতাম চাপবেন না এবং পাসওয়ার্ড বদলে ফেলুন। |
| `withdrawalConfirm.busy` | Confirming… | নিশ্চিত হচ্ছে… |
| `withdrawalConfirm.confirm` | Confirm withdrawal | উত্তোলন নিশ্চিত করুন |

## footer

16 strings, 295 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `footer.tagline` | A marketplace for small online tasks, made as a portfolio project. | ছোট ছোট অনলাইন কাজের মার্কেটপ্লেস, পোর্টফোলিও প্রকল্প হিসেবে তৈরি। |
| `footer.platform` | Platform | প্ল্যাটফর্ম |
| `footer.company` | Company | প্রতিষ্ঠান |
| `footer.contact` | Contact | যোগাযোগ |
| `footer.links.how` | How it works | কীভাবে কাজ করে |
| `footer.links.tasks` | Browse Tasks | টাস্ক খুঁজুন |
| `footer.links.post` | Post a Task | টাস্ক পোস্ট করুন |
| `footer.links.about` | About | আমাদের সম্পর্কে |
| `footer.links.faq` | FAQ | সাধারণ প্রশ্ন |
| `footer.links.privacy` | Privacy Policy | গোপনীয়তা নীতি |
| `footer.links.terms` | Terms of Service | সেবার শর্তাবলি |
| `footer.links.form` | Write to us | আমাদের লিখুন |
| `footer.links.support` | Support center | সাপোর্ট সেন্টার |
| `footer.rights` | © {year} TaskHub. All rights reserved. | © {year} TaskHub। সর্বস্বত্ব সংরক্ষিত। |
| `footer.testMode` | Payments run in test mode, so no real money moves. | পেমেন্ট চলছে টেস্ট মোডে, তাই এখানে আসল টাকার কোনো লেনদেন হয় না। |
| `footer.source` | Source code on GitHub | গিটহাবে সোর্স কোড |

## buyerTask

20 strings, 292 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `buyerTask.posted` | Posted {date} | পোস্ট করা হয়েছে {date} |
| `buyerTask.deadlineOn` | Deadline {date} | শেষ তারিখ {date} |
| `buyerTask.edit` | Edit Task | টাস্ক সম্পাদনা |
| `buyerTask.total` | Total Submissions | মোট সাবমিশন |
| `buyerTask.pending` | Pending Review | রিভিউয়ের অপেক্ষায় |
| `buyerTask.approved` | Approved | অনুমোদিত |
| `buyerTask.slots` | Slots Remaining | বাকি জায়গা |
| `buyerTask.details` | Task Details | টাস্কের বিবরণ |
| `buyerTask.category` | Category | ক্যাটেগরি |
| `buyerTask.general` | General | সাধারণ |
| `buyerTask.payoutPer` | Payout per Worker | প্রতি কর্মীর পাওনা |
| `buyerTask.coinsValue` | {n} coins | {n} কয়েন |
| `buyerTask.required` | Required Workers | প্রয়োজনীয় কর্মী |
| `buyerTask.filled` | Filled Workers | ভর্তি হওয়া কর্মী |
| `buyerTask.deadline` | Deadline | শেষ তারিখ |
| `buyerTask.description` | Description | বিবরণ |
| `buyerTask.instructions` | Submission Instructions | জমা দেওয়ার নির্দেশনা |
| `buyerTask.submissions` | Submissions | সাবমিশন |
| `buyerTask.reviewAll` | Review all | সব রিভিউ করুন |
| `buyerTask.none` | No submissions yet. Workers will start submitting soon. | এখনও কোনো সাবমিশন নেই। কর্মীরা শিগগিরই জমা দেওয়া শুরু করবেন। |

## withdrawalActions

11 strings, 277 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `withdrawalActions.resent` | A new confirmation email is on its way | নতুন নিশ্চিতকরণ ইমেইল পাঠানো হচ্ছে |
| `withdrawalActions.cancelled` | Withdrawal cancelled, your coins are back | উত্তোলন বাতিল হয়েছে, আপনার কয়েন ফেরত এসেছে |
| `withdrawalActions.cancelTitle` | Cancel this withdrawal? | এই উত্তোলন বাতিল করবেন? |
| `withdrawalActions.cancelText` | Your coins will be returned. | আপনার কয়েন ফেরত দেওয়া হবে। |
| `withdrawalActions.cancelConfirm` | Cancel withdrawal | উত্তোলন বাতিল করুন |
| `withdrawalActions.keep` | Keep it | রেখে দিন |
| `withdrawalActions.checkEmail` | Check your email and confirm within 30 minutes | ইমেইল দেখুন এবং ৩০ মিনিটের মধ্যে নিশ্চিত করুন |
| `withdrawalActions.resendHint` | Send a new confirmation email | নতুন নিশ্চিতকরণ ইমেইল পাঠান |
| `withdrawalActions.resend` | Resend email | ইমেইল আবার পাঠান |
| `withdrawalActions.cancelHint` | Cancel and get your coins back | বাতিল করে কয়েন ফেরত নিন |
| `withdrawalActions.cancel` | Cancel | বাতিল |

## workerProfile

20 strings, 276 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `workerProfile.approvedTasks` | Approved Tasks | অনুমোদিত টাস্ক |
| `workerProfile.currentCoins` | Current Coins | বর্তমান কয়েন |
| `workerProfile.totalEarned` | Total Earned | মোট আয় |
| `workerProfile.portfolio` | Worker Portfolio | কর্মীর পোর্টফোলিও |
| `workerProfile.portfolioLine` | {total} total submissions · {approved} approved · {other} pending or rejected | মোট {total}টি সাবমিশন · {approved}টি অনুমোদিত · {other}টি অপেক্ষমাণ বা বাতিল |
| `workerProfile.viewAll` | View All | সব দেখুন |
| `workerProfile.recent` | Recent Commissions | সাম্প্রতিক কাজ |
| `workerProfile.noApproved` | No approved tasks yet | এখনও কোনো অনুমোদিত টাস্ক নেই |
| `workerProfile.by` | by {name} | {name}-এর |
| `workerProfile.approved` | Approved | অনুমোদিত |
| `workerProfile.photoAlt` | Profile | প্রোফাইল |
| `workerProfile.edit` | Edit Profile | প্রোফাইল সম্পাদনা |
| `workerProfile.fullName` | Full Name | পূর্ণ নাম |
| `workerProfile.email` | Email | ইমেইল |
| `workerProfile.photo` | Photo | ছবি |
| `workerProfile.upload` | Upload image | ছবি আপলোড করুন |
| `workerProfile.saving` | Saving… | সংরক্ষণ হচ্ছে… |
| `workerProfile.saved` | Saved | সংরক্ষিত |
| `workerProfile.saveChanges` | Save Changes | পরিবর্তন সংরক্ষণ করুন |
| `workerProfile.cancel` | Cancel | বাতিল |

## validation

8 strings, 243 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `validation.invalidEmail` | Enter a valid email address | একটি সঠিক ইমেইল ঠিকানা লিখুন |
| `validation.passwordMin` | Password must be at least 6 characters | পাসওয়ার্ড অন্তত ৬ অক্ষরের হতে হবে |
| `validation.nameMin` | Name must be at least 2 characters | নাম অন্তত ২ অক্ষরের হতে হবে |
| `validation.passwordMismatch` | Passwords do not match | পাসওয়ার্ড দুটি মেলেনি |
| `validation.minCoins` | Minimum 200 coins required | কমপক্ষে ২০০ কয়েন দরকার |
| `validation.needMethod` | Select a payment method | একটি পেমেন্ট পদ্ধতি বেছে নিন |
| `validation.needAccount` | Account number is required | অ্যাকাউন্ট নম্বর দিতে হবে |
| `validation.walletNumber` | Enter the 11-digit mobile number of the account | অ্যাকাউন্টের ১১ সংখ্যার মোবাইল নম্বরটি লিখুন |

## buyerProfile

21 strings, 240 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `buyerProfile.photoAlt` | Profile | প্রোফাইল |
| `buyerProfile.buyer` | Buyer | ক্রেতা |
| `buyerProfile.edit` | Edit Profile | প্রোফাইল সম্পাদনা |
| `buyerProfile.tasksPosted` | Tasks Posted | পোস্ট করা টাস্ক |
| `buyerProfile.coinBalance` | Coin Balance | কয়েন ব্যালেন্স |
| `buyerProfile.workersHired` | Workers Hired | নিয়োগ দেওয়া কর্মী |
| `buyerProfile.fullName` | Full Name | পূর্ণ নাম |
| `buyerProfile.email` | Email | ইমেইল |
| `buyerProfile.photo` | Photo | ছবি |
| `buyerProfile.upload` | Upload image | ছবি আপলোড করুন |
| `buyerProfile.about` | About | পরিচিতি |
| `buyerProfile.aboutPlaceholder` | Tell workers about your projects... | আপনার প্রকল্প সম্পর্কে কর্মীদের জানান... |
| `buyerProfile.saving` | Saving... | সংরক্ষণ হচ্ছে... |
| `buyerProfile.saved` | Saved | সংরক্ষিত |
| `buyerProfile.saveChanges` | Save Changes | পরিবর্তন সংরক্ষণ করুন |
| `buyerProfile.cancel` | Cancel | বাতিল |
| `buyerProfile.buyCoins` | Buy Coins | কয়েন কিনুন |
| `buyerProfile.topUp` | Top up to post more tasks | আরও টাস্ক পোস্ট করতে কয়েন কিনুন |
| `buyerProfile.postTask` | Post a Task | টাস্ক পোস্ট করুন |
| `buyerProfile.postTaskBody` | Get work done fast | দ্রুত কাজ করিয়ে নিন |
| `buyerProfile.notifications` | Notifications | নোটিফিকেশন |

## emailBanner

4 strings, 214 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `emailBanner.text` | Confirm your email address to earn, withdraw or top up, and to receive your starter coins. We sent you a link; check your inbox and spam folder. | আয় করতে, উত্তোলন করতে বা কয়েন কিনতে এবং শুরুর কয়েন পেতে আপনার ইমেইল ঠিকানা নিশ্চিত করুন। আমরা একটি লিংক পাঠিয়েছি; ইনবক্স ও স্প্যাম ফোল্ডার দেখুন। |
| `emailBanner.resend` | Send the link again | লিংকটি আবার পাঠান |
| `emailBanner.sending` | Sending… | পাঠানো হচ্ছে… |
| `emailBanner.sent` | A new link is on its way. Check your inbox. | নতুন লিংক পাঠানো হচ্ছে। ইনবক্স দেখুন। |

## workerSubmissions

12 strings, 196 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `workerSubmissions.title` | My Submissions | আমার সাবমিশন |
| `workerSubmissions.subtitle` | Track the status of all your submitted work | জমা দেওয়া সব কাজের অবস্থা দেখুন |
| `workerSubmissions.task` | Task | টাস্ক |
| `workerSubmissions.buyer` | Buyer | ক্রেতা |
| `workerSubmissions.payout` | Payout | পাওনা |
| `workerSubmissions.status` | Status | অবস্থা |
| `workerSubmissions.date` | Date | তারিখ |
| `workerSubmissions.emptyTitle` | No submissions yet | এখনও কোনো সাবমিশন নেই |
| `workerSubmissions.emptyBody` | Browse tasks and submit your work to start earning coins. | টাস্ক দেখুন এবং কাজ জমা দিয়ে কয়েন আয় শুরু করুন। |
| `workerSubmissions.browse` | Browse Tasks | টাস্ক দেখুন |
| `workerSubmissions.approvedAuto` | Approved automatically | স্বয়ংক্রিয়ভাবে অনুমোদিত |
| `workerSubmissions.coins` | coins | কয়েন |

## offline

2 strings, 162 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `offline.title` | You are offline | আপনি অফলাইনে আছেন |
| `offline.body` | TaskHub needs a connection to show your tasks and balance. For your safety, money information is never kept on the device. Reconnect and try again. | আপনার টাস্ক আর ব্যালেন্স দেখাতে TaskHub-এর ইন্টারনেট সংযোগ লাগে। আপনার নিরাপত্তার জন্য টাকাপয়সার তথ্য কখনো ডিভাইসে রাখা হয় না। সংযোগ ফিরে এলে আবার চেষ্টা করুন। |

## notFound

5 strings, 161 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `notFound.title` | This page does not exist | এই পেজটি নেই |
| `notFound.body` | There may be a typing mistake in the address, or the page has been moved or deleted. | ঠিকানায় হয়তো টাইপের ভুল আছে, অথবা পেজটি সরানো বা মুছে ফেলা হয়েছে। |
| `notFound.home` | Go to the home page | হোম পেজে যান |
| `notFound.tasks` | See the open tasks | খোলা টাস্ক দেখুন |
| `notFound.support` | Write to support | সহায়তা চেয়ে লিখুন |

## status

20 strings, 146 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `status.all` | All | সব |
| `status.pending` | Pending | অপেক্ষমাণ |
| `status.approved` | Approved | অনুমোদিত |
| `status.rejected` | Rejected | বাতিল |
| `status.awaiting_confirmation` | Awaiting confirmation | নিশ্চিতকরণের অপেক্ষায় |
| `status.paid` | Paid | পরিশোধিত |
| `status.cancelled` | Cancelled | বাতিল করা হয়েছে |
| `status.open` | Open | খোলা |
| `status.closed` | Closed | বন্ধ |
| `status.blocked` | Blocked | ব্লক করা |
| `status.archived` | Archived | আর্কাইভ করা |
| `status.success` | Success | সফল |
| `status.failed` | Failed | ব্যর্থ |
| `status.active` | Active | সক্রিয় |
| `status.suspended` | Suspended | স্থগিত |
| `status.worker` | Worker | কর্মী |
| `status.buyer` | Buyer | ক্রেতা |
| `status.admin` | Admin | অ্যাডমিন |
| `status.demo_admin` | Demo Admin | ডেমো অ্যাডমিন |
| `status.qualified` | On hold | হোল্ডে আছে |

## errorPage

5 strings, 142 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `errorPage.title` | Something went wrong | কিছু একটা সমস্যা হয়েছে |
| `errorPage.body` | The page could not be shown. Please try again. | পেজটি দেখানো যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন। |
| `errorPage.retry` | Try again | আবার চেষ্টা করুন |
| `errorPage.home` | Go to the home page | হোম পেজে যান |
| `errorPage.reference` | If it keeps happening, send us this number: {id} | বারবার এমন হলে এই নম্বরটি আমাদের পাঠান: {id} |

## translate

5 strings, 125 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `translate.button` | Translate | অনুবাদ করুন |
| `translate.busy` | Translating… | অনুবাদ হচ্ছে… |
| `translate.original` | Show the original | মূল লেখা দেখুন |
| `translate.note` | Translated by AI. The buyer's own words are what counts. | AI-এর করা অনুবাদ। ক্রেতার নিজের লেখাটিই গ্রহণযোগ্য। |
| `translate.failed` | Could not translate. Try again. | অনুবাদ করা যায়নি। আবার চেষ্টা করুন। |

## buyerPayments

9 strings, 123 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `buyerPayments.title` | Payment History | পেমেন্টের ইতিহাস |
| `buyerPayments.subtitle` | All your coin purchase transactions | আপনার কয়েন কেনার সব লেনদেন |
| `buyerPayments.date` | Date | তারিখ |
| `buyerPayments.coins` | Coins | কয়েন |
| `buyerPayments.amount` | Amount | পরিমাণ |
| `buyerPayments.gateway` | Gateway | গেটওয়ে |
| `buyerPayments.status` | Status | অবস্থা |
| `buyerPayments.emptyTitle` | No payments yet | এখনও কোনো পেমেন্ট নেই |
| `buyerPayments.emptyBody` | Purchase coins to get started. | শুরু করতে কয়েন কিনুন। |

## countdown

4 strings, 118 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `countdown.soon` | Auto-approves any moment now | যেকোনো মুহূর্তে স্বয়ংক্রিয়ভাবে অনুমোদিত হবে |
| `countdown.days` | Auto-approves in {days}d {hours}h | {days} দিন {hours} ঘণ্টা পরে স্বয়ংক্রিয়ভাবে অনুমোদিত হবে |
| `countdown.hours` | Auto-approves in {hours}h {mins}m | {hours} ঘণ্টা {mins} মিনিট পরে স্বয়ংক্রিয়ভাবে অনুমোদিত হবে |
| `countdown.mins` | Auto-approves in {mins}m | {mins} মিনিট পরে স্বয়ংক্রিয়ভাবে অনুমোদিত হবে |

## nav

13 strings, 104 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `nav.howItWorks` | How it Works | কীভাবে কাজ করে |
| `nav.browseTasks` | Browse Tasks | টাস্ক খুঁজুন |
| `nav.leaderboard` | Leaderboard | লিডারবোর্ড |
| `nav.blog` | Blog | ব্লগ |
| `nav.faq` | FAQ | সাধারণ প্রশ্ন |
| `nav.contact` | Contact | যোগাযোগ |
| `nav.support` | Support | সহায়তা |
| `nav.dashboard` | Dashboard | ড্যাশবোর্ড |
| `nav.myProfile` | My Profile | আমার প্রোফাইল |
| `nav.settings` | Settings | সেটিংস |
| `nav.signOut` | Sign out | সাইন আউট |
| `nav.logIn` | Log in | লগ ইন |
| `nav.signUp` | Sign up | সাইন আপ |

## bell

4 strings, 67 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `bell.title` | Notifications | নোটিফিকেশন |
| `bell.markAll` | Mark all read | সব পড়া হয়েছে চিহ্নিত করুন |
| `bell.none` | No notifications | কোনো নোটিফিকেশন নেই |
| `bell.titleUnread` | Notifications, {n} unread | নোটিফিকেশন, {n}টি পড়া হয়নি |

## recommended

4 strings, 59 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `recommended.label` | Recommended for you | আপনার জন্য প্রস্তাবিত |
| `recommended.forYou` | Recommended for you | আপনার জন্য প্রস্তাবিত |
| `recommended.newest` | Newest tasks | নতুন টাস্ক |
| `recommended.coins` | {n} coins | {n} কয়েন |

## paymentReturn

1 strings, 41 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `paymentReturn.wait` | One moment, we are checking your payment… | একটু অপেক্ষা করুন, আপনার পেমেন্ট যাচাই করা হচ্ছে… |

## payoutMethods

5 strings, 39 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `payoutMethods.bkash` | bKash | বিকাশ |
| `payoutMethods.nagad` | Nagad | নগদ |
| `payoutMethods.bank` | Bank transfer | ব্যাংক ট্রান্সফার |
| `payoutMethods.stripe` | Stripe | স্ট্রাইপ |
| `payoutMethods.sslcommerz` | SSLCommerz | এসএসএলকমার্জ |

## adminFraud

70 strings, 2455 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `adminFraud.title` | Fraud flags | জালিয়াতির পতাকা |
| `adminFraud.subtitle` | Reused screenshots, accounts sharing a device, and workers on the same device as a buyer they worked for. Highest severity first. A flag is a lead, not a verdict. | আবার ব্যবহার করা স্ক্রিনশট, একই ডিভাইস ব্যবহার করা অ্যাকাউন্ট, এবং যে ক্রেতার কাজ করেছেন সেই ক্রেতার ডিভাইসেই থাকা ওয়ার্কার। সবচেয়ে গুরুতরটি আগে। পতাকা একটি সূত্র মাত্র, রায় নয়। |
| `adminFraud.loading` | Loading… | লোড হচ্ছে… |
| `adminFraud.empty` | No open flags | কোনো খোলা পতাকা নেই |
| `adminFraud.saved` | Saved | সংরক্ষিত হয়েছে |
| `adminFraud.colSeverity` | Severity | গুরুত্ব |
| `adminFraud.colType` | Type | ধরন |
| `adminFraud.colAccount` | Account | অ্যাকাউন্ট |
| `adminFraud.colTask` | Task | টাস্ক |
| `adminFraud.colMatches` | Matches | মিল |
| `adminFraud.colScreenshots` | Screenshots | স্ক্রিনশট |
| `adminFraud.colWhen` | When | কখন |
| `adminFraud.severity.high` | high | উচ্চ |
| `adminFraud.severity.medium` | medium | মাঝারি |
| `adminFraud.severity.low` | low | নিম্ন |
| `adminFraud.type.duplicate_proof` | Duplicate proof | একই প্রমাণ আবার |
| `adminFraud.type.shared_device` | Shared device | একই ডিভাইস |
| `adminFraud.type.self_dealing` | Self-dealing | নিজের ক্রেতার সঙ্গে লেনদেন |
| `adminFraud.type.task_policy` | Task policy | টাস্ক নীতি |
| `adminFraud.earlier` | earlier submission | আগের জমা |
| `adminFraud.later` | later submission | পরের জমা |
| `adminFraud.ownEarlier` | their own earlier proof | তাঁর নিজেরই আগের প্রমাণ |
| `adminFraud.accounts` | {count, plural, one {# account} other {# accounts}} on one device | একই ডিভাইসে {count, number}টি অ্যাকাউন্ট |
| `adminFraud.selfDealing` | worker and buyer on one device | একই ডিভাইসে ওয়ার্কার ও ক্রেতা |
| `adminFraud.identical` | identical file | হুবহু একই ফাইল |
| `adminFraud.bitsDiffer` | {distance} of {bits} bits differ | {bits} বিটের মধ্যে {distance}টি আলাদা |
| `adminFraud.this` | this | এটি |
| `adminFraud.other` | other | অন্যটি |
| `adminFraud.dismiss` | Dismiss | খারিজ করুন |
| `adminFraud.confirm` | Confirm | নিশ্চিত করুন |
| `adminFraud.filter` | Show | দেখান |
| `adminFraud.status.open` | Open | খোলা |
| `adminFraud.status.confirmed` | Confirmed | নিশ্চিত |
| `adminFraud.status.dismissed` | Dismissed | খারিজ |
| `adminFraud.none` | No flags here | এখানে কোনো পতাকা নেই |
| `adminFraud.reviewed` | Reviewed {when} | পর্যালোচনা: {when} |
| `adminFraud.group.open` | See linked accounts | যুক্ত অ্যাকাউন্টগুলো দেখুন |
| `adminFraud.group.title` | Linked accounts | যুক্ত অ্যাকাউন্ট |
| `adminFraud.group.subtitle` | Fraud flags link these accounts. That is a lead, not a proof: a family or a shop can share one device. | জালিয়াতির পতাকা এই অ্যাকাউন্টগুলোকে একে অন্যের সঙ্গে যুক্ত করেছে। এটি একটি সূত্র মাত্র, প্রমাণ নয়: একটি পরিবার বা দোকান একই ডিভাইস ব্যবহার করতে পারে। |
| `adminFraud.group.devices` | {count, plural, one {# device was} other {# devices were}} used by more than one of them, last on {when}. | {count, number}টি ডিভাইস এদের একাধিক অ্যাকাউন্ট ব্যবহার করেছে, শেষবার {when}। |
| `adminFraud.group.noDevice` | No shared device is on record now. Device records are deleted after 90 days. | এখন কোনো একই ডিভাইসের রেকর্ড নেই। ডিভাইসের রেকর্ড ৯০ দিন পর মুছে ফেলা হয়। |
| `adminFraud.group.work` | Work between them: {sent, plural, one {# submission} other {# submissions}}, {approved, number} approved. | নিজেদের মধ্যে কাজ: {sent, number}টি সাবমিশন, {approved, number}টি অনুমোদিত। |
| `adminFraud.group.joined` | Joined {when} | যোগ দিয়েছেন {when} |
| `adminFraud.group.coins` | {count, plural, one {# coin} other {# coins}} | {count, number}টি কয়েন |
| `adminFraud.group.withdrawals` | {count, plural, one {# open withdrawal} other {# open withdrawals}} ({coins} coins) | {count, number}টি চলমান উত্তোলন ({coins}টি কয়েন) |
| `adminFraud.group.warnedOn` | Warned {when} | সতর্ক করা হয়েছে {when} |
| `adminFraud.group.admin` | Admin accounts are never warned or suspended here | এখান থেকে অ্যাডমিন অ্যাকাউন্টকে সতর্ক বা স্থগিত করা হয় না |
| `adminFraud.group.yours` | One of these accounts is yours, so you can only dismiss the group. Another admin can warn or suspend it. | এই অ্যাকাউন্টগুলোর একটি আপনার, তাই আপনি কেবল দলটি খারিজ করতে পারবেন। অন্য কোনো অ্যাডমিন সতর্ক বা স্থগিত করতে পারবেন। |
| `adminFraud.group.dismiss.button` | Dismiss all | সব খারিজ করুন |
| `adminFraud.group.dismiss.title` | Dismiss these flags? | পতাকাগুলো খারিজ করবেন? |
| `adminFraud.group.dismiss.text` | The flags between these accounts no longer count, and they do not come back for the same accounts. | এই অ্যাকাউন্টগুলোর মধ্যকার পতাকাগুলো আর গণনা করা হবে না, এবং একই অ্যাকাউন্টের জন্য আর ফিরে আসবে না। |
| `adminFraud.group.dismiss.yes` | Yes, dismiss | হ্যাঁ, খারিজ করুন |
| `adminFraud.group.dismiss.done` | Dismissed | খারিজ করা হয়েছে |
| `adminFraud.group.warn.button` | Send a warning | সতর্কবার্তা পাঠান |
| `adminFraud.group.warn.title` | {count, plural, one {Warn # account} other {Warn # accounts}}? | {count, number}টি অ্যাকাউন্টকে সতর্ক করবেন? |
| `adminFraud.group.warn.text` | Each one gets a notice: only one account per person is allowed, and extra accounts can be suspended. It does not name the other accounts. The flags are confirmed: until you dismiss them, a trust score is 20 at most. | প্রত্যেকে একটি নোটিফিকেশন পাবেন: একজন ব্যক্তি কেবল একটি অ্যাকাউন্ট রাখতে পারেন, বাড়তি অ্যাকাউন্ট স্থগিত করা হতে পারে। এতে অন্য অ্যাকাউন্টগুলোর নাম থাকবে না। পতাকাগুলো নিশ্চিত হয়ে যাবে: আপনি খারিজ না করা পর্যন্ত ট্রাস্ট স্কোর সর্বোচ্চ ২০ থাকবে। |
| `adminFraud.group.warn.yes` | Yes, warn | হ্যাঁ, সতর্ক করুন |
| `adminFraud.group.warn.done` | {count, plural, one {# account} other {# accounts}} warned | {count, number}টি অ্যাকাউন্টকে সতর্ক করা হয়েছে |
| `adminFraud.group.ban.button` | Suspend and freeze withdrawals | স্থগিত করুন ও উত্তোলন আটকে দিন |
| `adminFraud.group.ban.title` | {count, plural, one {Suspend # account} other {Suspend # accounts}}? | {count, number}টি অ্যাকাউন্ট স্থগিত করবেন? |
| `adminFraud.group.ban.text` | They can no longer sign in, and their open withdrawals are frozen. No coins move: they stay reserved until an admin rejects the withdrawal. This is recorded in the audit log. | তাঁরা আর সাইন ইন করতে পারবেন না, এবং তাঁদের চলমান উত্তোলন আটকে যাবে। কোনো কয়েন সরবে না: অ্যাডমিন উত্তোলন বাতিল না করা পর্যন্ত কয়েন সংরক্ষিত থাকবে। এটি অডিট লগে লেখা হবে। |
| `adminFraud.group.ban.yes` | Yes, suspend | হ্যাঁ, স্থগিত করুন |
| `adminFraud.group.ban.done` | {suspended, plural, one {# account} other {# accounts}} suspended, {frozen, plural, one {# withdrawal} other {# withdrawals}} frozen | {suspended, number}টি অ্যাকাউন্ট স্থগিত, {frozen, number}টি উত্তোলন আটকে দেওয়া হয়েছে |
| `adminFraud.usernamesDiffer` | The two screenshots show different usernames, so this may be an honest look-alike (severity lowered) | দুটি স্ক্রিনশটে আলাদা ইউজারনেম দেখা যাচ্ছে, তাই এটি সৎ কাজের মিলও হতে পারে (গুরুত্ব কমানো হয়েছে) |
| `adminFraud.policyCategory.fake_reviews` | Fake reviews or ratings | ভুয়া রিভিউ বা রেটিং |
| `adminFraud.policyCategory.account_farming` | Creating or farming accounts | অ্যাকাউন্ট খোলা বা ফার্মিং |
| `adminFraud.policyCategory.illegal` | Illegal | বেআইনি |
| `adminFraud.policyCategory.harassment` | Harassment | হয়রানি |
| `adminFraud.policyCategory.platform_tos` | Breaks another platform's terms | অন্য প্ল্যাটফর্মের শর্ত ভঙ্গ |
| `adminFraud.policyCategory.other` | Other policy concern | অন্য নীতিগত উদ্বেগ |

## adminSettings

36 strings, 1776 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `adminSettings.title` | Limits and levels | সীমা ও লেভেল |
| `adminSettings.subtitle` | The daily earning caps, withdrawal limits and trust-level thresholds. A change takes effect within about 10 seconds on every server. Every save is written to the audit log. | দৈনিক আয়ের সীমা, উত্তোলনের সীমা এবং ট্রাস্ট লেভেলের স্কোর। পরিবর্তন প্রতিটি সার্ভারে প্রায় ১০ সেকেন্ডের মধ্যে কার্যকর হয়। প্রতিটি সেভ অডিট লগে লেখা হয়। |
| `adminSettings.loading` | Loading… | লোড হচ্ছে… |
| `adminSettings.sourceSaved` | Saved settings in force, last changed {when}. | সংরক্ষিত সেটিং চালু আছে, সর্বশেষ বদল: {when}। |
| `adminSettings.sourceDefault` | Nothing saved: the built-in defaults are in force. | কিছু সংরক্ষিত নেই: ডিফল্ট মান চালু আছে। |
| `adminSettings.level` | Level {n} | লেভেল {n} |
| `adminSettings.caps.title` | Daily earning caps | দৈনিক আয়ের সীমা |
| `adminSettings.caps.help` | The most coins a worker of each trust level may earn, or have waiting for review, in one Dhaka day. A higher level cannot have a lower cap. | ঢাকার একটি দিনে প্রতিটি ট্রাস্ট লেভেলের ওয়ার্কার সর্বোচ্চ কত কয়েন আয় করতে পারেন (বা রিভিউয়ের অপেক্ষায় রাখতে পারেন)। উচ্চ লেভেলের সীমা নিচের লেভেলের চেয়ে কম হতে পারবে না। |
| `adminSettings.withdrawal.title` | Withdrawal limits | উত্তোলনের সীমা |
| `adminSettings.withdrawal.help` | The base limits per worker in coins, before the multiplier of their level. The weekly limit cannot be lower than the daily one. | লেভেলের গুণক প্রয়োগের আগে প্রতি ওয়ার্কারের মূল সীমা (কয়েনে)। সাপ্তাহিক সীমা দৈনিক সীমার চেয়ে কম হতে পারবে না। |
| `adminSettings.withdrawal.daily` | Daily limit (coins) | দৈনিক সীমা (কয়েন) |
| `adminSettings.withdrawal.weekly` | Weekly limit (coins) | সাপ্তাহিক সীমা (কয়েন) |
| `adminSettings.multipliers.title` | Multiplier by level | লেভেল অনুযায়ী গুণক |
| `adminSettings.levels.title` | Trust level thresholds | ট্রাস্ট লেভেলের স্কোর |
| `adminSettings.levels.help` | The trust score at which each level starts (level 0 starts at 0). A worker's level changes the next time their score is computed, within a day. | যে ট্রাস্ট স্কোরে প্রতিটি লেভেল শুরু হয় (লেভেল ০ শুরু হয় ০ থেকে)। ওয়ার্কারের লেভেল পরের বার স্কোর হিসাব করার সময়, এক দিনের মধ্যে বদলায়। |
| `adminSettings.levels.starts` | Level {n} starts at score | লেভেল {n} শুরু হয় স্কোর |
| `adminSettings.prizes.title` | Weekly leaderboard prizes | সাপ্তাহিক লিডারবোর্ড পুরস্কার |
| `adminSettings.prizes.help` | Pays coins from the promotions account to the top workers of the week that just ended (Monday to Sunday, Dhaka time). The job runs on Monday just after midnight; a week is paid once. A worker must be approved, active, have a confirmed email and be on the leaderboard (level 1 or above, no fraud flag). | সদ্য শেষ হওয়া সপ্তাহের (সোমবার থেকে রবিবার, ঢাকার সময়) সেরা ওয়ার্কারদের প্রোমোশন অ্যাকাউন্ট থেকে কয়েন দেওয়া হয়। কাজটি সোমবার মধ্যরাতের ঠিক পরে চলে এবং একটি সপ্তাহের পুরস্কার একবারই দেওয়া হয়। ওয়ার্কারকে অনুমোদিত, সক্রিয়, নিশ্চিত ইমেইলসহ এবং লিডারবোর্ডে থাকতে হবে (লেভেল ১ বা তার ওপরে, কোনো ফ্রড ফ্ল্যাগ নেই)। |
| `adminSettings.prizes.enabled` | Pay weekly prizes | সাপ্তাহিক পুরস্কার দিন |
| `adminSettings.prizes.list` | Prizes by place, in coins (comma separated, highest first, up to 10) | স্থান অনুযায়ী পুরস্কার, কয়েনে (কমা দিয়ে, বেশি থেকে কম, সর্বোচ্চ ১০টি) |
| `adminSettings.prizes.listHint` | The number of values is how many workers are paid. Example: 50, 30, 20 | মানের সংখ্যাই বলে কতজন ওয়ার্কার পুরস্কার পাবেন। উদাহরণ: ৫০, ৩০, ২০ |
| `adminSettings.prizes.minCoins` | Least coins earned in the week to win a prize | পুরস্কারের জন্য সপ্তাহে ন্যূনতম আয় (কয়েন) |
| `adminSettings.prizes.save` | Save prize settings | পুরস্কারের সেটিং সংরক্ষণ করুন |
| `adminSettings.prizes.reset` | Reset prizes to defaults | পুরস্কার ডিফল্টে ফিরুন |
| `adminSettings.prizes.saved` | Prize settings saved | পুরস্কারের সেটিং সংরক্ষিত হয়েছে |
| `adminSettings.prizes.resetDone` | Prize settings reset to the defaults | পুরস্কারের সেটিং ডিফল্টে ফিরেছে |
| `adminSettings.prizes.off` | Prizes are off. | পুরস্কার বন্ধ আছে। |
| `adminSettings.prizes.on` | Prizes are on. | পুরস্কার চালু আছে। |
| `adminSettings.reason.label` | Reason for the change | পরিবর্তনের কারণ |
| `adminSettings.reason.help` | At least 5 characters. It is written to the audit log. | কমপক্ষে ৫টি অক্ষর। এটি অডিট লগে লেখা হয়। |
| `adminSettings.save` | Save changes | পরিবর্তন সংরক্ষণ করুন |
| `adminSettings.reset` | Reset to defaults | ডিফল্টে ফিরুন |
| `adminSettings.saved` | Settings saved | সেটিং সংরক্ষিত হয়েছে |
| `adminSettings.resetDone` | Settings reset to the defaults | সেটিং ডিফল্টে ফিরেছে |
| `adminSettings.stepUpNote` | Saving asks for your two-factor code if you have not entered one in the last 15 minutes. | গত ১৫ মিনিটে টু-ফ্যাক্টর কোড না দিয়ে থাকলে সংরক্ষণের সময় কোড চাওয়া হবে। |
| `adminSettings.readOnlyTitle` | Read-only demo: changes are disabled | শুধু দেখার ডেমো: পরিবর্তন বন্ধ |

## adminLedger

61 strings, 1606 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `adminLedger.title` | Coin Ledger | কয়েন লেজার |
| `adminLedger.subtitle` | Every coin movement. Coins only move between accounts, so all balances together are always 0. | কয়েনের প্রতিটি লেনদেন। কয়েন শুধু এক হিসাব থেকে আরেক হিসাবে যায়, তাই সব ব্যালেন্সের যোগফল সবসময় ০। |
| `adminLedger.loading` | Loading… | লোড হচ্ছে… |
| `adminLedger.books.title` | Do the books balance? | হিসাব কি মিলছে? |
| `adminLedger.books.balanced` | Yes, every balance matches the movements | হ্যাঁ, প্রতিটি ব্যালেন্স লেনদেনের সঙ্গে মিলছে |
| `adminLedger.books.mismatch` | No, {count, plural, one {# difference was found} other {# differences were found}} | না, {count, number}টি গরমিল পাওয়া গেছে |
| `adminLedger.books.never` | Not checked yet | এখনো যাচাই করা হয়নি |
| `adminLedger.books.lastCheck` | Last check: {date} | শেষ যাচাই: {date} |
| `adminLedger.books.lookAt` | Look at these accounts first: | আগে এই হিসাবগুলো দেখুন: |
| `adminLedger.books.checkNow` | Check now | এখনই যাচাই করুন |
| `adminLedger.books.checking` | Checking… | যাচাই হচ্ছে… |
| `adminLedger.books.hint` | A check runs every day. It only compares and never changes a balance. | প্রতিদিন একবার যাচাই হয়। এতে শুধু মিলিয়ে দেখা হয়, কোনো ব্যালেন্স বদলায় না। |
| `adminLedger.books.balances` | Balance of every account | প্রতিটি হিসাবের ব্যালেন্স |
| `adminLedger.books.colAccount` | Account | হিসাব |
| `adminLedger.books.colCoins` | Coins | কয়েন |
| `adminLedger.books.total` | Together | মোট |
| `adminLedger.books.minus` | A minus means that the platform gave out these coins. | বিয়োগ চিহ্ন মানে এই কয়েনগুলো প্ল্যাটফর্ম দিয়েছে। |
| `adminLedger.books.waiting` | {users, plural, one {# older user} other {# older users}} with {coins, number} coins in all join the ledger with their next movement. | {users, number} জন পুরোনো ব্যবহারকারীর মোট {coins, number}টি কয়েন তাঁদের পরের লেনদেনের সময় লেজারে যোগ হবে। |
| `adminLedger.accounts.users` | Coins of all users | সব ব্যবহারকারীর কয়েন |
| `adminLedger.accounts.escrow` | Held for open tasks | খোলা টাস্কের জন্য রাখা |
| `adminLedger.accounts.payouts_pending` | Withdrawals not paid out yet | যে উত্তোলন এখনো পরিশোধ হয়নি |
| `adminLedger.accounts.issuance` | Sold coins, less paid withdrawals | বিক্রি হওয়া কয়েন, পরিশোধিত উত্তোলন বাদে |
| `adminLedger.accounts.promotions` | Bonuses and prizes | বোনাস ও পুরস্কার |
| `adminLedger.accounts.adjustments` | Corrections by admins | অ্যাডমিনের সংশোধন |
| `adminLedger.accounts.forfeited` | Coins of removed users | মুছে ফেলা ব্যবহারকারীদের কয়েন |
| `adminLedger.accounts.migration` | Coins from before the ledger | লেজার চালুর আগের কয়েন |
| `adminLedger.accounts.removedUser` | Removed user | মুছে ফেলা ব্যবহারকারী |
| `adminLedger.accounts.task` | Held for “{title}” | “{title}” টাস্কের জন্য রাখা |
| `adminLedger.accounts.removedTask` | Held for a removed task | মুছে ফেলা টাস্কের জন্য রাখা |
| `adminLedger.search.who` | Email address or user ID | ইমেইল ঠিকানা বা ব্যবহারকারীর আইডি |
| `adminLedger.search.kind` | Kind | ধরন |
| `adminLedger.search.allKinds` | All kinds | সব ধরন |
| `adminLedger.search.from` | From | শুরুর তারিখ |
| `adminLedger.search.to` | To | শেষ তারিখ |
| `adminLedger.search.submit` | Search | খুঁজুন |
| `adminLedger.search.clear` | Clear | মুছুন |
| `adminLedger.search.invalid` | Enter the whole email address or the user ID. | পুরো ইমেইল ঠিকানা বা ব্যবহারকারীর আইডি লিখুন। |
| `adminLedger.search.unknown` | Nobody has an account with this email address. | এই ইমেইল ঠিকানায় কারও অ্যাকাউন্ট নেই। |
| `adminLedger.list.title` | Movements | লেনদেন |
| `adminLedger.list.of` | Movements: {name} | লেনদেন: {name} |
| `adminLedger.list.empty` | No movements found | কোনো লেনদেন পাওয়া যায়নি |
| `adminLedger.list.older` | Show older | আরও পুরোনো দেখুন |
| `adminLedger.list.by` | by {name} | করেছেন {name} |
| `adminLedger.user.balance` | {coins} coins | {coins}টি কয়েন |
| `adminLedger.user.change` | Change balance | ব্যালেন্স বদলান |
| `adminLedger.user.own` | You cannot change your own balance. | আপনি নিজের ব্যালেন্স বদলাতে পারবেন না। |
| `adminLedger.adjust.direction` | What should happen? | কী করতে চান? |
| `adminLedger.adjust.add` | Add coins | কয়েন যোগ করুন |
| `adminLedger.adjust.take` | Take coins away | কয়েন কেটে নিন |
| `adminLedger.adjust.amount` | Coins | কয়েন |
| `adminLedger.adjust.reason` | Reason | কারণ |
| `adminLedger.adjust.reasonHint` | {name} gets a message with this reason. | {name} এই কারণসহ একটি বার্তা পাবেন। |
| `adminLedger.adjust.after` | New balance: {coins} | নতুন ব্যালেন্স: {coins} |
| `adminLedger.adjust.confirmAdd` | Add {coins} coins to the balance of {name}? | {name}-এর ব্যালেন্সে {coins}টি কয়েন যোগ করবেন? |
| `adminLedger.adjust.confirmTake` | Take {coins} coins from the balance of {name}? | {name}-এর ব্যালেন্স থেকে {coins}টি কয়েন কেটে নেবেন? |
| `adminLedger.adjust.confirmText` | The new balance will be {coins}. The change stays in the ledger and can only be corrected with another one. | নতুন ব্যালেন্স হবে {coins}। পরিবর্তনটি লেজারে থেকে যাবে, পরে শুধু আরেকটি পরিবর্তন করে ঠিক করা যাবে। |
| `adminLedger.adjust.confirmYes` | Yes, change it | হ্যাঁ, বদলান |
| `adminLedger.adjust.done` | {name} now has {coins} coins | {name}-এর এখন {coins}টি কয়েন আছে |
| `adminLedger.adjust.amountInvalid` | Enter a whole number from 1 to {max}. | ১ থেকে {max} পর্যন্ত একটি পূর্ণ সংখ্যা লিখুন। |
| `adminLedger.adjust.tooMany` | {name} has only {coins} coins. | {name}-এর কাছে মাত্র {coins}টি কয়েন আছে। |
| `adminLedger.adjust.reasonShort` | Write a reason of at least {min} characters. | অন্তত {min}টি অক্ষরের একটি কারণ লিখুন। |

## adminDisputes

63 strings, 1466 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `adminDisputes.title` | Disputes | বিরোধ |
| `adminDisputes.subtitle` | Oldest first. Anything older than {hours} hours is marked overdue. | সবচেয়ে পুরনোটি আগে। {hours} ঘণ্টার বেশি পুরনো যেকোনোটিকে বিলম্বিত হিসেবে চিহ্নিত করা হয়। |
| `adminDisputes.loading` | Loading… | লোড হচ্ছে… |
| `adminDisputes.empty` | No open disputes | কোনো খোলা বিরোধ নেই |
| `adminDisputes.colTask` | Task | টাস্ক |
| `adminDisputes.colWorker` | Worker | কর্মী |
| `adminDisputes.colBuyer` | Buyer | ক্রেতা |
| `adminDisputes.colCoins` | Coins | কয়েন |
| `adminDisputes.colAge` | Age | বয়স |
| `adminDisputes.colStatus` | Status | অবস্থা |
| `adminDisputes.age` | {hours}h | {hours} ঘণ্টা |
| `adminDisputes.ageOverdue` | {hours}h overdue | {hours} ঘণ্টা, বিলম্বিত |
| `adminDisputes.status.open` | Open | খোলা |
| `adminDisputes.status.under_review` | Under review | পর্যালোচনাধীন |
| `adminDisputes.status.resolved_worker` | Decided for the worker | কর্মীর পক্ষে রায় |
| `adminDisputes.status.resolved_buyer` | Decided for the buyer | ক্রেতার পক্ষে রায় |
| `adminDisputes.status.withdrawn` | Withdrawn by the worker | কর্মী প্রত্যাহার করেছেন |
| `adminDisputes.review` | Review | পর্যালোচনা |
| `adminDisputes.close` | Close | বন্ধ করুন |
| `adminDisputes.appealedLine` | Appealed {when} · {coins} coins held | আপিল করা হয়েছে {when} · {coins} কয়েন আটকে আছে |
| `adminDisputes.taskRequirements` | Task requirements | টাস্কের শর্ত |
| `adminDisputes.proofAsked` | Proof asked: | চাওয়া প্রমাণ: |
| `adminDisputes.workerProof` | Worker's proof | কর্মীর প্রমাণ |
| `adminDisputes.proofImage` | Proof image | প্রমাণের ছবি |
| `adminDisputes.buyerHeading` | Buyer: {name} | ক্রেতা: {name} |
| `adminDisputes.rejectedBecause` | Rejected because: | বাতিলের কারণ: |
| `adminDisputes.noReason` | No reason given | কোনো কারণ দেওয়া হয়নি |
| `adminDisputes.reply` | Reply: | উত্তর: |
| `adminDisputes.noneYet` | None yet | এখনো নেই |
| `adminDisputes.buyerStats` | Rejection rate {rejection} · overturned on appeal {overturned} | বাতিলের হার {rejection} · আপিলে উল্টে গেছে {overturned} |
| `adminDisputes.flagged` | flagged: often overturned | চিহ্নিত: প্রায়ই উল্টে যায় |
| `adminDisputes.workerHeading` | Worker: {name} | কর্মী: {name} |
| `adminDisputes.appeal` | Appeal: | আপিল: |
| `adminDisputes.workerStats` | Approval rate {approval} · disputes won {won}, lost {lost} | অনুমোদনের হার {approval} · বিরোধে জিতেছেন {won}, হেরেছেন {lost} |
| `adminDisputes.notAvailable` | n/a | প্রযোজ্য নয় |
| `adminDisputes.startReview` | Start review | পর্যালোচনা শুরু করুন |
| `adminDisputes.workerWins` | Worker wins | কর্মী জিতেছেন |
| `adminDisputes.buyerWins` | Buyer wins | ক্রেতা জিতেছেন |
| `adminDisputes.decideWorkerTitle` | Decide for the worker | কর্মীর পক্ষে রায় দিন |
| `adminDisputes.decideBuyerTitle` | Decide for the buyer | ক্রেতার পক্ষে রায় দিন |
| `adminDisputes.decideWorkerText` | The held reward is paid to the worker. | আটকে রাখা পুরস্কার কর্মীকে দেওয়া হবে। |
| `adminDisputes.decideBuyerText` | The rejection stands. The slot reopens, or the buyer is refunded if it cannot. | বাতিল বহাল থাকবে। স্লট আবার খুলবে, না খুললে ক্রেতাকে ফেরত দেওয়া হবে। |
| `adminDisputes.notePlaceholder` | Note for the record (at least {min} characters) | রেকর্ডের জন্য নোট (অন্তত {min}টি অক্ষর) |
| `adminDisputes.noteTooShort` | Write at least {min} characters | অন্তত {min}টি অক্ষর লিখুন |
| `adminDisputes.saveDecision` | Save decision | রায় সংরক্ষণ করুন |
| `adminDisputes.cancel` | Cancel | বাতিল |
| `adminDisputes.decided` | Decision saved | রায় সংরক্ষিত হয়েছে |
| `adminDisputes.flags` | Fraud flags: {open, number} open, {confirmed, number} confirmed | জালিয়াতির পতাকা: {open, number}টি খোলা, {confirmed, number}টি নিশ্চিত |
| `adminDisputes.copied` | Possible copy of another screenshot | অন্য একটি স্ক্রিনশটের নকল হতে পারে |
| `adminDisputes.copiedLink` | See the fraud flags | জালিয়াতির পতাকাগুলো দেখুন |
| `adminDisputes.ai.title` | AI check: | এআই যাচাই: |
| `adminDisputes.ai.pass` | looks good ({sure} sure) | ঠিক আছে ({sure} নিশ্চিত) |
| `adminDisputes.ai.fail` | possible problem ({sure} sure) | সম্ভাব্য সমস্যা ({sure} নিশ্চিত) |
| `adminDisputes.ai.unsure` | could not decide | সিদ্ধান্ত নিতে পারেনি |
| `adminDisputes.ai.none` | The AI did not check this proof. | এআই এই প্রমাণটি যাচাই করেনি। |
| `adminDisputes.ai.met` | Met: | পূরণ হয়েছে: |
| `adminDisputes.ai.notMet` | Not met: | পূরণ হয়নি: |
| `adminDisputes.ai.username` | The screenshot seems to show “{visible}”, but the worker wrote “{stated}”. | স্ক্রিনশটে “{visible}” দেখা যাচ্ছে বলে মনে হচ্ছে, কিন্তু কর্মী লিখেছেন “{stated}”। |
| `adminDisputes.ai.note` | An AI read the screenshot and can be wrong. You decide. | একটি এআই স্ক্রিনশটটি পড়েছে, এতে ভুল হতে পারে। সিদ্ধান্ত আপনার। |
| `adminDisputes.automatic` | Sent automatically | স্বয়ংক্রিয়ভাবে পাঠানো |
| `adminDisputes.checkedLine` | Sent automatically {when}, because many earlier rejections of this buyer were overturned · {coins} coins held | স্বয়ংক্রিয়ভাবে পাঠানো হয়েছে {when}, কারণ এই ক্রেতার আগের অনেক বাতিল উল্টে গেছে · {coins} কয়েন আটকে আছে |
| `adminDisputes.workerSide` | Worker's side: | কর্মীর কথা: |
| `adminDisputes.waitForWorker` | The worker has until {when} to add their side. Until then you can only decide for the worker. | নিজের পক্ষ যোগ করতে কর্মীর হাতে {when} পর্যন্ত সময় আছে। তার আগে আপনি শুধু কর্মীর পক্ষে সিদ্ধান্ত দিতে পারবেন। |

## adminStats

71 strings, 1366 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `adminStats.overview` | Performance Overview | কার্যকারিতার সারসংক্ষেপ |
| `adminStats.title` | Advanced Analytics | বিস্তারিত বিশ্লেষণ |
| `adminStats.inPeriod` | In Period | এই সময়ে |
| `adminStats.noData` | No data yet | এখনও কোনো তথ্য নেই |
| `adminStats.other` | Other | অন্যান্য |
| `adminStats.tasks` | {count, plural, one {# task} other {# tasks}} | {count, plural, one {#টি টাস্ক} other {#টি টাস্ক}} |
| `adminStats.cards.revenue` | Total Revenue | মোট আয় |
| `adminStats.cards.payments` | {count, plural, one {# payment} other {# payments}} | {count, plural, one {#টি পেমেন্ট} other {#টি পেমেন্ট}} |
| `adminStats.cards.activeTasks` | Active Tasks | সক্রিয় টাস্ক |
| `adminStats.cards.created` | {count} created | {count}টি তৈরি |
| `adminStats.cards.closed` | {count} closed | {count}টি বন্ধ |
| `adminStats.cards.newUsers` | New Users | নতুন ব্যবহারকারী |
| `adminStats.cards.vsPrev` | {pct}% vs previous period | আগের সময়ের তুলনায় {pct}% |
| `adminStats.cards.usersTotal` | {count} total | মোট {count} জন |
| `adminStats.cards.approvalRate` | Approval Rate | অনুমোদনের হার |
| `adminStats.cards.approved` | {count} approved | {count}টি অনুমোদিত |
| `adminStats.cards.submissionsTotal` | {count} total | মোট {count}টি |
| `adminStats.revenueTrend.title` | Revenue Trend | আয়ের ধারা |
| `adminStats.revenueTrend.sub` | Monthly revenue, last {count, plural, one {# month} other {# months}} | শেষ {count, plural, one {# মাসের} other {# মাসের}} মাসভিত্তিক আয় |
| `adminStats.health.title` | Platform Health | প্ল্যাটফর্মের অবস্থা |
| `adminStats.health.sub` | Live counts; the withdrawal total is for the selected period | বর্তমান সংখ্যা; উত্তোলনের মোট অংশ নির্বাচিত সময়ের |
| `adminStats.health.coins` | Coin Circulation | প্রচলিত কয়েন |
| `adminStats.health.pendingWithdrawals` | Pending Withdrawals | অপেক্ষমাণ উত্তোলন |
| `adminStats.health.pendingSubmissions` | Pending Submissions | অপেক্ষমাণ জমা |
| `adminStats.health.withdrawn` | Approved and Paid Withdrawals | অনুমোদিত ও পরিশোধিত উত্তোলন |
| `adminStats.health.workers` | Workers | কর্মী |
| `adminStats.health.buyers` | Buyers | ক্রেতা |
| `adminStats.volume.title` | Task Volume | টাস্কের পরিমাণ |
| `adminStats.volume.sub` | Tasks created per month, last {count, plural, one {# month} other {# months}} | শেষ {count, plural, one {# মাসে} other {# মাসে}} প্রতি মাসে তৈরি টাস্ক |
| `adminStats.category.title` | Category Split | ক্যাটাগরির ভাগ |
| `adminStats.category.sub` | Top four categories in the selected period | নির্বাচিত সময়ের শীর্ষ চারটি ক্যাটাগরি |
| `adminStats.funnel.title` | Submission Funnel | জমার ধাপ |
| `adminStats.funnel.sub` | From submitted to outcome | জমা থেকে ফলাফল পর্যন্ত |
| `adminStats.funnel.submitted` | Submitted | জমা দেওয়া |
| `adminStats.funnel.approved` | Approved | অনুমোদিত |
| `adminStats.funnel.rejected` | Rejected | বাতিল |
| `adminStats.funnel.pending` | Pending Review | পর্যালোচনার অপেক্ষায় |
| `adminStats.funnel.pctOfTotal` | {pct}% of total | মোটের {pct}% |
| `adminStats.gateways.title` | Payment Gateways | পেমেন্ট গেটওয়ে |
| `adminStats.gateways.sub` | Revenue split by payment method | পেমেন্ট পদ্ধতি অনুযায়ী আয়ের ভাগ |
| `adminStats.gateways.empty` | No payment data yet | এখনও কোনো পেমেন্টের তথ্য নেই |
| `adminStats.gateways.txns` | {count, plural, one {# transaction} other {# transactions}} | {count, plural, one {#টি লেনদেন} other {#টি লেনদেন}} |
| `adminStats.gateways.pctOfRevenue` | {pct}% of revenue | আয়ের {pct}% |
| `adminStats.topWorkers.title` | Top Workers | সেরা কর্মী |
| `adminStats.topWorkers.sub` | Highest earners in period | এই সময়ে সবচেয়ে বেশি আয়কারী |
| `adminStats.recent.title` | Recent Payments | সাম্প্রতিক পেমেন্ট |
| `adminStats.recent.sub` | Latest successful transactions | সর্বশেষ সফল লেনদেন |
| `adminStats.recent.empty` | No payments yet | এখনও কোনো পেমেন্ট নেই |
| `adminStats.recent.coins` | {count, plural, one {# coin} other {# coins}} | {count, plural, one {#টি কয়েন} other {#টি কয়েন}} |
| `adminStats.topTasks.title` | Top Performing Tasks | সবচেয়ে সফল টাস্ক |
| `adminStats.topTasks.sub` | Most completed tasks by approval count | অনুমোদনের সংখ্যা অনুযায়ী সবচেয়ে বেশি সম্পন্ন টাস্ক |
| `adminStats.topTasks.task` | Task | টাস্ক |
| `adminStats.topTasks.completions` | Completions | সম্পন্ন |
| `adminStats.topTasks.payout` | Total Payout | মোট পরিশোধ |
| `adminStats.topTasks.avg` | Avg per completion | প্রতি সম্পন্নে গড় |
| `adminStats.chart.payments` | {count, plural, one {# payment} other {# payments}} | {count, plural, one {#টি পেমেন্ট} other {#টি পেমেন্ট}} |
| `adminStats.filter.today` | Today | আজ |
| `adminStats.filter.yesterday` | Yesterday | গতকাল |
| `adminStats.filter.7d` | Last 7 days | শেষ ৭ দিন |
| `adminStats.filter.30d` | Last 30 days | শেষ ৩০ দিন |
| `adminStats.filter.90d` | Last 90 days | শেষ ৯০ দিন |
| `adminStats.filter.12m` | Last 12 months | শেষ ১২ মাস |
| `adminStats.filter.mtd` | Month to date | মাসের শুরু থেকে আজ পর্যন্ত |
| `adminStats.filter.ytd` | Year to date | বছরের শুরু থেকে আজ পর্যন্ত |
| `adminStats.filter.custom` | Custom range | নিজের মতো সময় |
| `adminStats.filter.from` | From | শুরু |
| `adminStats.filter.to` | To | শেষ |
| `adminStats.filter.apply` | Apply | প্রয়োগ করুন |
| `adminStats.filter.startDate` | Start date | শুরুর তারিখ |
| `adminStats.filter.endDate` | End date | শেষের তারিখ |
| `adminStats.taskUnit` | Tasks | টাস্ক |

## adminSecurity

31 strings, 1186 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `adminSecurity.title` | Two-factor sign-in | টু-ফ্যাক্টর সাইন-ইন |
| `adminSecurity.demoBody` | The read-only demo admin does not use two-factor. | শুধু দেখার ডেমো অ্যাডমিনের টু-ফ্যাক্টর লাগে না। |
| `adminSecurity.continue` | Continue | এগিয়ে যান |
| `adminSecurity.setupTitle` | Set up two-factor | টু-ফ্যাক্টর চালু করুন |
| `adminSecurity.setupBody` | Admins must use an authenticator app (Google Authenticator, Authy, 1Password…) before using the admin area. | অ্যাডমিন এলাকা ব্যবহারের আগে অ্যাডমিনদের একটি অথেনটিকেটর অ্যাপ (Google Authenticator, Authy, 1Password…) যুক্ত করতে হয়। |
| `adminSecurity.start` | Start setup | সেট আপ শুরু করুন |
| `adminSecurity.openApp` | Open in my authenticator app | আমার অথেনটিকেটর অ্যাপে খুলুন |
| `adminSecurity.openAppHint` | This adds TaskHub to the app on this phone. Then come back here and enter the code. If nothing opens, install an authenticator app first. | এতে এই ফোনের অ্যাপে TaskHub যুক্ত হবে। তারপর এখানে ফিরে এসে কোডটি লিখুন। কিছু না খুললে আগে একটি অথেনটিকেটর অ্যাপ ইনস্টল করুন। |
| `adminSecurity.scan` | Scan this code with the app on your phone: | ফোনের অ্যাপ দিয়ে এই কোডটি স্ক্যান করুন: |
| `adminSecurity.scanOther` | Or scan this code with another phone: | অথবা অন্য ফোন দিয়ে এই কোডটি স্ক্যান করুন: |
| `adminSecurity.qrAlt` | QR code for your authenticator app | অথেনটিকেটর অ্যাপের জন্য কিউআর কোড |
| `adminSecurity.manual` | Cannot scan it? Enter this key by hand: | স্ক্যান করা যাচ্ছে না? অ্যাপে এই গোপন কী-টি লিখুন: |
| `adminSecurity.copyKey` | Copy the key | গোপন কী কপি করুন |
| `adminSecurity.copied` | Copied | কপি হয়েছে |
| `adminSecurity.codeLabel` | 6-digit code from the app | অ্যাপে দেখানো ৬ সংখ্যার কোড |
| `adminSecurity.confirm` | Confirm and turn on | নিশ্চিত করে চালু করুন |
| `adminSecurity.recoveryTitle` | Save your recovery codes | রিকভারি কোডগুলো রেখে দিন |
| `adminSecurity.recoveryBody` | Each code works once if you lose your phone. They are shown only now: write them down or keep them in a password manager. | ফোন হারিয়ে গেলে প্রতিটি কোড একবার করে কাজ করবে। এগুলো শুধু এখনই দেখানো হচ্ছে: লিখে রাখুন অথবা পাসওয়ার্ড ম্যানেজারে রাখুন। |
| `adminSecurity.copyCodes` | Copy all codes | সব কোড কপি করুন |
| `adminSecurity.download` | Save as a file | ফাইল হিসেবে রাখুন |
| `adminSecurity.fileHeader` | TaskHub recovery codes. Each code works once. | TaskHub রিকভারি কোড। প্রতিটি কোড একবার কাজ করে। |
| `adminSecurity.saved` | I saved them, continue | রেখে দিয়েছি, এগিয়ে যান |
| `adminSecurity.verifyTitle` | Enter your code | আপনার কোড লিখুন |
| `adminSecurity.verifyBody` | Open your authenticator app and enter the 6-digit code, or use a recovery code. | অথেনটিকেটর অ্যাপ খুলে ৬ সংখ্যার কোডটি লিখুন, অথবা একটি রিকভারি কোড ব্যবহার করুন। |
| `adminSecurity.verifyLabel` | 6-digit code or recovery code | ৬ সংখ্যার কোড বা রিকভারি কোড |
| `adminSecurity.verify` | Verify | যাচাই করুন |
| `adminSecurity.startedBody` | You have already started. If TaskHub is in your authenticator app, enter its code here. | আপনি আগেই শুরু করেছেন। অথেনটিকেটর অ্যাপে TaskHub যুক্ত হয়ে থাকলে সেখানে দেখানো কোডটি এখানে লিখুন। |
| `adminSecurity.startAgain` | Start again with a new key | নতুন কী দিয়ে আবার শুরু করুন |
| `adminSecurity.startAgainHint` | The TaskHub entry that is in your app now will then stop working. Delete it there. | তখন অ্যাপে এখন যে TaskHub আছে সেটি আর কাজ করবে না। অ্যাপ থেকে সেটি মুছে দিন। |
| `adminSecurity.usePasskey` | Use a passkey | পাসকি ব্যবহার করুন |
| `adminSecurity.passkeyCancelled` | No passkey was used. | কোনো পাসকি ব্যবহার হয়নি। |

## adminWithdrawals

40 strings, 1109 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `adminWithdrawals.title` | Manage Withdrawals | উত্তোলন ব্যবস্থাপনা |
| `adminWithdrawals.subtitle` | Review withdrawal requests, approve or reject pending ones, and mark approved ones as paid once you have sent the money. | উত্তোলনের অনুরোধ দেখুন, অপেক্ষমাণগুলো অনুমোদন বা প্রত্যাখ্যান করুন, আর টাকা পাঠানোর পর অনুমোদিতগুলো পরিশোধিত হিসেবে চিহ্নিত করুন। |
| `adminWithdrawals.emptyTitle` | No withdrawal requests | কোনো উত্তোলনের অনুরোধ নেই |
| `adminWithdrawals.emptyBody` | Pending requests will appear here. | অপেক্ষমাণ অনুরোধ এখানে দেখা যাবে। |
| `adminWithdrawals.col.worker` | Worker | কর্মী |
| `adminWithdrawals.col.coins` | Coins | কয়েন |
| `adminWithdrawals.col.amount` | Amount | পরিমাণ |
| `adminWithdrawals.col.method` | Method | মাধ্যম |
| `adminWithdrawals.col.account` | Account | অ্যাকাউন্ট |
| `adminWithdrawals.col.status` | Status | অবস্থা |
| `adminWithdrawals.col.date` | Date | তারিখ |
| `adminWithdrawals.col.actions` | Actions | কাজ |
| `adminWithdrawals.approve` | Approve | অনুমোদন |
| `adminWithdrawals.reject` | Reject | প্রত্যাখ্যান |
| `adminWithdrawals.markPaid` | Mark paid | পরিশোধিত করুন |
| `adminWithdrawals.ref` | Ref {id} | রেফারেন্স {id} |
| `adminWithdrawals.approved` | Withdrawal approved! | উত্তোলন অনুমোদিত হয়েছে! |
| `adminWithdrawals.rejected` | Withdrawal rejected | উত্তোলন প্রত্যাখ্যান করা হয়েছে |
| `adminWithdrawals.paid` | Marked as paid | পরিশোধিত হিসেবে চিহ্নিত হয়েছে |
| `adminWithdrawals.rejectTitle` | Reject withdrawal | উত্তোলন প্রত্যাখ্যান |
| `adminWithdrawals.rejectLabel` | Reason for rejection (required) | প্রত্যাখ্যানের কারণ (আবশ্যক) |
| `adminWithdrawals.rejectPlaceholder` | Tell the worker why their withdrawal was rejected… | কর্মীকে জানান কেন তাঁর উত্তোলন প্রত্যাখ্যান করা হলো… |
| `adminWithdrawals.rejectShort` | Write a reason of at least {min} characters | অন্তত {min}টি অক্ষরের একটি কারণ লিখুন |
| `adminWithdrawals.cancel` | Cancel | বাতিল |
| `adminWithdrawals.payTitle` | Mark as paid | পরিশোধিত হিসেবে চিহ্নিত করুন |
| `adminWithdrawals.payText` | Pay {system} {account} the amount of {amount}, then enter the transaction ID. | {system} {account} নম্বরে {amount} পাঠান, তারপর লেনদেনের আইডি লিখুন। |
| `adminWithdrawals.payPlaceholder` | bKash, Nagad or bank transaction ID | বিকাশ, নগদ বা ব্যাংকের লেনদেনের আইডি |
| `adminWithdrawals.payValidation` | Enter the transaction ID | লেনদেনের আইডি লিখুন |
| `adminWithdrawals.payConfirm` | Mark paid | পরিশোধিত করুন |
| `adminWithdrawals.readOnly` | Read-only demo: changes are disabled | শুধু দেখার ডেমো: পরিবর্তন বন্ধ আছে |
| `adminWithdrawals.riskScore` | Risk score {score} | ঝুঁকির স্কোর {score} |
| `adminWithdrawals.noRiskFlags` | No risk flags | কোনো ঝুঁকির চিহ্ন নেই |
| `adminWithdrawals.previous` | Previous page | আগের পৃষ্ঠা |
| `adminWithdrawals.next` | Next page | পরের পৃষ্ঠা |
| `adminWithdrawals.risk.new_account` | The account is less than {a} days old. | অ্যাকাউন্টটির বয়স {a} দিনের কম। |
| `adminWithdrawals.risk.number_changed` | The payout number was first used in the last {a} hours, and the worker used a different one before. | পেমেন্ট নম্বরটি গত {a} ঘণ্টার মধ্যে প্রথম ব্যবহার হয়েছে; আগে এই কর্মী অন্য নম্বর ব্যবহার করতেন। |
| `adminWithdrawals.risk.number_shared` | The same payout number is used by other accounts too ({a}). | একই পেমেন্ট নম্বর অন্য অ্যাকাউন্টেও ব্যবহার হচ্ছে ({a}টি)। |
| `adminWithdrawals.risk.earnings_spike` | Earned {a} coins in the last {b} hours, more than {c} times the daily average of {d} over the past month. | গত {b} ঘণ্টায় {a} কয়েন আয় করেছেন, যা গত এক মাসের দৈনিক গড় {d}-এর {c} গুণেরও বেশি। |
| `adminWithdrawals.risk.lost_disputes` | Lost {a} disputes in the last {b} days. | গত {b} দিনে {a}টি বিরোধে হেরেছেন। |
| `adminWithdrawals.risk.fraud_flags` | Fraud flags on this account, open or confirmed: {a}. | এই অ্যাকাউন্টে খোলা বা নিশ্চিত করা জালিয়াতির পতাকা: {a}টি। |

## adminUsers

44 strings, 1060 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `adminUsers.title` | Manage Users | ব্যবহারকারী ব্যবস্থাপনা |
| `adminUsers.subtitle` | View and manage all platform users | প্ল্যাটফর্মের সব ব্যবহারকারীকে দেখুন ও পরিচালনা করুন |
| `adminUsers.allRoles` | All Roles | সব ভূমিকা |
| `adminUsers.allStatus` | All Status | সব অবস্থা |
| `adminUsers.clear` | Clear | মুছুন |
| `adminUsers.cols.user` | User | ব্যবহারকারী |
| `adminUsers.cols.role` | Role | ভূমিকা |
| `adminUsers.cols.coins` | Coins | কয়েন |
| `adminUsers.cols.status` | Status | অবস্থা |
| `adminUsers.cols.joined` | Joined | যোগদান |
| `adminUsers.cols.actions` | Actions | কার্যক্রম |
| `adminUsers.empty` | No users found | কোনো ব্যবহারকারী পাওয়া যায়নি |
| `adminUsers.joinedOn` | Joined {date} | যোগ দিয়েছেন {date} |
| `adminUsers.suspend` | Suspend | স্থগিত করুন |
| `adminUsers.activate` | Activate | সক্রিয় করুন |
| `adminUsers.delete` | Delete | মুছে ফেলুন |
| `adminUsers.readOnly` | Read-only demo: changes are disabled | শুধু দেখার ডেমো: পরিবর্তন বন্ধ আছে |
| `adminUsers.ownRole` | You cannot change your own role | আপনি নিজের ভূমিকা বদলাতে পারবেন না |
| `adminUsers.ownStatus` | You cannot change your own status | আপনি নিজের অবস্থা বদলাতে পারবেন না |
| `adminUsers.ownDelete` | You cannot delete your own account | আপনি নিজের অ্যাকাউন্ট মুছে ফেলতে পারবেন না |
| `adminUsers.prev` | Previous page | আগের পৃষ্ঠা |
| `adminUsers.next` | Next page | পরের পৃষ্ঠা |
| `adminUsers.toast.updated` | User updated | ব্যবহারকারী হালনাগাদ হয়েছে |
| `adminUsers.toast.deleted` | User deleted | ব্যবহারকারীকে মুছে ফেলা হয়েছে |
| `adminUsers.toast.mfaReset` | Two-factor reset. They must set it up again at their next sign-in. | টু-ফ্যাক্টর রিসেট হয়েছে। পরের সাইন-ইনে তাকে আবার সেট আপ করতে হবে। |
| `adminUsers.swal.roleTitle` | Change Role? | ভূমিকা বদলাবেন? |
| `adminUsers.swal.roleText` | Change {name}'s role to "{role}"? | {name}-এর ভূমিকা বদলে "{role}" করবেন? |
| `adminUsers.swal.roleConfirm` | Yes, change it | হ্যাঁ, বদলান |
| `adminUsers.swal.suspendTitle` | Suspend User? | ব্যবহারকারীকে স্থগিত করবেন? |
| `adminUsers.swal.suspendText` | {name} will lose access to the platform. | {name} আর প্ল্যাটফর্মে ঢুকতে পারবেন না। |
| `adminUsers.swal.suspendConfirm` | Yes, suspend | হ্যাঁ, স্থগিত করুন |
| `adminUsers.swal.activateTitle` | Activate User? | ব্যবহারকারীকে সক্রিয় করবেন? |
| `adminUsers.swal.activateText` | {name} will regain access to the platform. | {name} আবার প্ল্যাটফর্মে ঢুকতে পারবেন। |
| `adminUsers.swal.activateConfirm` | Yes, activate | হ্যাঁ, সক্রিয় করুন |
| `adminUsers.swal.deleteTitle` | Delete User? | ব্যবহারকারীকে মুছে ফেলবেন? |
| `adminUsers.swal.deleteText` | This will permanently delete {name}, and any coins they still hold are forfeited. This cannot be undone. | {name}-কে স্থায়ীভাবে মুছে ফেলা হবে এবং তাঁর হাতে থাকা কয়েন বাজেয়াপ্ত হবে। এটি আর ফেরানো যাবে না। |
| `adminUsers.swal.deleteConfirm` | Yes, delete | হ্যাঁ, মুছে ফেলুন |
| `adminUsers.swal.mfaTitle` | Reset two-factor? | টু-ফ্যাক্টর রিসেট করবেন? |
| `adminUsers.swal.mfaText` | {name}'s authenticator is removed. Use this when they lost their phone. An admin sets it up again at the next sign-in; a worker can turn it on again in the settings. | {name}-এর অথেন্টিকেটর মুছে ফেলা হবে। ফোন হারালে এটি ব্যবহার করুন। অ্যাডমিনকে পরের বার সাইন ইন করার সময় আবার সেট আপ করতে হবে; কর্মী সেটিংস থেকে আবার চালু করতে পারবেন। |
| `adminUsers.swal.mfaConfirm` | Yes, reset | হ্যাঁ, রিসেট করুন |
| `adminUsers.resetMfa` | Reset two-factor | টু-ফ্যাক্টর রিসেট |
| `adminUsers.resetMfaHint` | Clears this account's authenticator, for when its owner lost the phone | ফোন হারালে এই অ্যাকাউন্টের অথেন্টিকেটর মুছে দেয় |
| `adminUsers.movements` | {coins} coins, show the movements of {name} | {coins}টি কয়েন, {name}-এর লেনদেন দেখুন |
| `adminUsers.search` | Search by name or email | নাম বা ইমেইল দিয়ে খুঁজুন |

## adminReferrals

31 strings, 964 characters of English, 1 ⚠ untranslated.

| Key | English | Bangla |
| --- | --- | --- |
| `adminReferrals.title` | Referrals | রেফারেল |
| `adminReferrals.subtitle` | People who signed up with a friend's link, and what the programme costs. | বন্ধুর লিংক দিয়ে যাঁরা সাইন আপ করেছেন, এবং এতে কত কয়েন খরচ হয়। |
| `adminReferrals.loading` | Loading… | লোড হচ্ছে… |
| `adminReferrals.rules` | Both people get {coins} coins once the invited one has {approvals} approved submissions (a worker) or a first paid top-up (a buyer). The coins are on hold for {days} days first. At most {cap} rewards per inviter and month. | আমন্ত্রিত ব্যক্তির {approvals}টি অনুমোদিত সাবমিশন (কর্মী হলে) অথবা প্রথম পেইড টপ-আপ (ক্রেতা হলে) হলে দুজনেই {coins}টি করে কয়েন পান। তার আগে কয়েন {days} দিন হোল্ডে থাকে। একজন আমন্ত্রণকারী মাসে সর্বোচ্চ {cap}টি পুরস্কার পেতে পারেন। |
| `adminReferrals.tiles.invited` | People invited | আমন্ত্রিত ব্যক্তি |
| `adminReferrals.tiles.paid` | Coins paid in all | মোট দেওয়া কয়েন |
| `adminReferrals.tiles.month` | Coins paid this month | এই মাসে দেওয়া কয়েন |
| `adminReferrals.tiles.onHold` | Coins on hold | হোল্ডে থাকা কয়েন |
| `adminReferrals.reasons.title` | Why rewards were blocked | কেন পুরস্কার ব্লক করা হয়েছে |
| `adminReferrals.reasons.none` | No reward was blocked | কোনো পুরস্কার ব্লক করা হয়নি |
| `adminReferrals.reasons.account_missing` | One of the accounts was deleted | দুটির একটি অ্যাকাউন্ট মুছে ফেলা হয়েছে |
| `adminReferrals.reasons.account_suspended` | One of the accounts is suspended | দুটির একটি অ্যাকাউন্ট স্থগিত |
| `adminReferrals.reasons.fraud_flag` | Open or confirmed fraud flag | জালিয়াতির খোলা বা নিশ্চিত পতাকা আছে |
| `adminReferrals.reasons.linked_accounts` | A flag links the two accounts | একটি পতাকা অনুযায়ী অ্যাকাউন্ট দুটি পরস্পর যুক্ত |
| `adminReferrals.reasons.shared_device` | Both accounts used the same device | দুটি অ্যাকাউন্ট একই ডিভাইস ব্যবহার করেছে |
| `adminReferrals.reasons.shared_payout` | Both accounts use the same payout number | দুটি অ্যাকাউন্টের টাকা তোলার নম্বর একই |
| `adminReferrals.reasons.monthly_cap` | The inviter reached the monthly limit | আমন্ত্রণকারী মাসের সীমায় পৌঁছে গেছেন |
| `adminReferrals.reasons.unknown` | No reason stored | কোনো কারণ লেখা নেই |
| `adminReferrals.list.title` | Invitations | আমন্ত্রণ |
| `adminReferrals.list.filter` | Show | দেখান |
| `adminReferrals.list.option` | {status} ({count}) | ⚠ {status} ({count}) |
| `adminReferrals.list.empty` | No invitations found | কোনো আমন্ত্রণ পাওয়া যায়নি |
| `adminReferrals.list.invited` | <from>{referrer}</from> invited <to>{referred}</to> | <from>{referrer}</from>-এর আমন্ত্রণে এসেছেন <to>{referred}</to> |
| `adminReferrals.list.removed` | Removed user | মুছে ফেলা ব্যবহারকারী |
| `adminReferrals.list.pendingWorker` | Waits for {approvals} approved submissions | {approvals}টি অনুমোদিত সাবমিশনের অপেক্ষায় |
| `adminReferrals.list.pendingBuyer` | Waits for a first paid top-up | প্রথম পেইড টপ-আপের অপেক্ষায় |
| `adminReferrals.list.qualified` | Coins on {date}, if nothing speaks against it | সব ঠিক থাকলে {date} তারিখে কয়েন পাবেন |
| `adminReferrals.list.paid` | Coins paid on {date} | {date} তারিখে কয়েন দেওয়া হয়েছে |
| `adminReferrals.list.prev` | Previous page | আগের পৃষ্ঠা |
| `adminReferrals.list.next` | Next page | পরের পৃষ্ঠা |
| `adminReferrals.list.pageOf` | Page {page} of {pages} | পৃষ্ঠা {page} / {pages} |

## adminAiSpend

27 strings, 817 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `adminAiSpend.title` | AI spend | এআই খরচ |
| `adminAiSpend.subtitle` | Calls logged in ai_usage over the last 30 days (Dhaka days), per feature and per day. Costs are the amounts recorded with each call. | ai_usage-এ লগ হওয়া শেষ ৩০ দিনের (ঢাকার দিন) কল, ফিচার ও দিন অনুযায়ী। খরচ প্রতিটি কলের সঙ্গে রেকর্ড করা অঙ্ক। |
| `adminAiSpend.loading` | Loading… | লোড হচ্ছে… |
| `adminAiSpend.budgetTitle` | Today's budget | আজকের বাজেট |
| `adminAiSpend.budgetUnset` | No daily budget is set (AI_DAILY_BUDGET_USD), so AI calls are switched off. | দৈনিক বাজেট ঠিক করা নেই (AI_DAILY_BUDGET_USD), তাই এআই কল বন্ধ আছে। |
| `adminAiSpend.budgetLine` | {spent} of {budget} used today ({percent}%) | আজ {budget} এর মধ্যে {spent} ব্যবহার হয়েছে ({percent}%) |
| `adminAiSpend.noPrices` | No token prices are configured (AI_PRICE_INPUT_PER_MTOK and AI_PRICE_OUTPUT_PER_MTOK), so recorded costs are zero and AI calls are skipped. | টোকেনের দাম ঠিক করা নেই (AI_PRICE_INPUT_PER_MTOK ও AI_PRICE_OUTPUT_PER_MTOK), তাই রেকর্ড করা খরচ শূন্য এবং এআই কল বাদ যায়। |
| `adminAiSpend.budgetNote` | The budget counts a UTC day (it resets at 6:00 in the morning in Dhaka); the chart and table use Dhaka days. | বাজেট UTC দিন ধরে গোনা হয় (ঢাকায় সকাল ৬টায় নতুন হয়); চার্ট ও টেবিলে ঢাকার দিন ব্যবহার হয়েছে। |
| `adminAiSpend.empty` | No AI calls have been logged in the last 30 days. | শেষ ৩০ দিনে কোনো এআই কল লগ হয়নি। |
| `adminAiSpend.chartTitle` | Last 30 days | শেষ ৩০ দিন |
| `adminAiSpend.chartMax` | Highest: {value} | সর্বোচ্চ: {value} |
| `adminAiSpend.chartNote` | One bar per Dhaka day, oldest on the left. | ঢাকার প্রতি দিনের জন্য একটি করে দণ্ড, সবচেয়ে পুরোনো দিন বাঁয়ে। |
| `adminAiSpend.byFeature` | By feature | ফিচার অনুযায়ী |
| `adminAiSpend.byDay` | By day (days with calls) | দিন অনুযায়ী (যেসব দিনে কল হয়েছে) |
| `adminAiSpend.colFeature` | Feature | ফিচার |
| `adminAiSpend.colDay` | Day | দিন |
| `adminAiSpend.colRequests` | Requests | অনুরোধ |
| `adminAiSpend.colInput` | Input tokens | ইনপুট টোকেন |
| `adminAiSpend.colOutput` | Output tokens | আউটপুট টোকেন |
| `adminAiSpend.colCost` | Cost (USD) | খরচ (মার্কিন ডলার) |
| `adminAiSpend.feature.proof-check` | Proof check | প্রমাণ যাচাই |
| `adminAiSpend.feature.task-writer` | Task writer | টাস্ক লেখক |
| `adminAiSpend.feature.worker-prereview` | Worker pre-review | ওয়ার্কার প্রাথমিক পর্যালোচনা |
| `adminAiSpend.feature.help-bot` | Help bot | হেল্প বট |
| `adminAiSpend.feature.navigator` | Navigator | নেভিগেটর |
| `adminAiSpend.feature.task-policy` | Task policy check | টাস্ক নীতি যাচাই |
| `adminAiSpend.feature.translate` | Translation | অনুবাদ |

## adminAudit

31 strings, 760 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `adminAudit.title` | Audit Log | অডিট লগ |
| `adminAudit.subtitle` | Who did what, when and why. Entries are written with the action itself, and the app cannot edit or delete them. | কে, কখন, কী করেছেন এবং কেন। কাজটির সঙ্গেই এন্ট্রি লেখা হয়, আর অ্যাপ থেকে তা বদলানো বা মুছে ফেলা যায় না। |
| `adminAudit.export` | Export CSV | CSV এক্সপোর্ট |
| `adminAudit.fieldActor` | Actor ID | যিনি করেছেন (আইডি) |
| `adminAudit.fieldAction` | Action (e.g. withdrawal) | কাজ (যেমন withdrawal) |
| `adminAudit.fieldTarget` | Target ID | লক্ষ্যের আইডি |
| `adminAudit.fieldFrom` | From | শুরুর তারিখ |
| `adminAudit.fieldTo` | To | শেষ তারিখ |
| `adminAudit.filter` | Filter | ফিল্টার |
| `adminAudit.clear` | Clear | পরিষ্কার করুন |
| `adminAudit.loading` | Loading… | লোড হচ্ছে… |
| `adminAudit.empty` | No entries found | কোনো এন্ট্রি পাওয়া যায়নি |
| `adminAudit.colTime` | Time | সময় |
| `adminAudit.colActor` | Actor | যিনি করেছেন |
| `adminAudit.colAction` | Action | কাজ |
| `adminAudit.colTarget` | Target | লক্ষ্য |
| `adminAudit.colChange` | Change | পরিবর্তন |
| `adminAudit.before` | before: <v></v> | আগে: <v></v> |
| `adminAudit.after` | after: <v></v> | পরে: <v></v> |
| `adminAudit.reason` | reason: {value} | কারণ: {value} |
| `adminAudit.previous` | Previous page | আগের পৃষ্ঠা |
| `adminAudit.next` | Next page | পরের পৃষ্ঠা |
| `adminAudit.pageOf` | Page {page} of {pages} | পৃষ্ঠা {page} / {pages} |
| `adminAudit.verify.button` | Check for changes | পরিবর্তন পরীক্ষা করুন |
| `adminAudit.verify.busy` | Checking… | পরীক্ষা হচ্ছে… |
| `adminAudit.verify.none` | No day has been sealed yet. A day is sealed about an hour after midnight (Dhaka time). | এখনো কোনো দিন সিল করা হয়নি। মধ্যরাতের (ঢাকার সময়) প্রায় এক ঘণ্টা পরে একটি দিন সিল করা হয়। |
| `adminAudit.verify.ok` | No changes. {days, plural, one {# day} other {# days}} compared, {from} to {to}. | কোনো পরিবর্তন নেই। {days, number}টি দিন মিলিয়ে দেখা হয়েছে, {from} থেকে {to}। |
| `adminAudit.verify.bad` | The log no longer matches what was sealed. | সিল করার সময়কার রেকর্ডের সঙ্গে লগটি আর মিলছে না। |
| `adminAudit.verify.changed` | {date}: the entries changed ({sealed} when sealed, {now} now). | {date}: এন্ট্রি বদলেছে (সিল করার সময় {sealed}টি, এখন {now}টি)। |
| `adminAudit.verify.lost` | {date}: the fingerprint of this day is missing. | {date}: এই দিনের আঙুলের ছাপটি পাওয়া যাচ্ছে না। |
| `adminAudit.verify.older` | {count, plural, one {# entry is} other {# entries are}} dated before the first sealed day. | প্রথম সিল করা দিনের আগের তারিখের {count, number}টি এন্ট্রি আছে। |

## adminTasks

36 strings, 706 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `adminTasks.title` | Manage Tasks | টাস্ক ব্যবস্থাপনা |
| `adminTasks.subtitle` | Review every task on the platform, and block or end the ones that break the rules. | প্ল্যাটফর্মের সব টাস্ক দেখুন, আর নিয়ম ভাঙলে ব্লক বা আর্কাইভ করুন। |
| `adminTasks.allStatus` | All Status | সব অবস্থা |
| `adminTasks.clear` | Clear | মুছুন |
| `adminTasks.empty` | No tasks found | কোনো টাস্ক পাওয়া যায়নি |
| `adminTasks.by` | by {name} · {date} | ক্রেতা: {name} · {date} |
| `adminTasks.details` | Details | বিস্তারিত |
| `adminTasks.hide` | Hide | লুকান |
| `adminTasks.block` | Block | ব্লক |
| `adminTasks.unblock` | Unblock | আনব্লক |
| `adminTasks.archive` | Archive | আর্কাইভ |
| `adminTasks.blockTitle` | Block task? | টাস্ক ব্লক করবেন? |
| `adminTasks.unblockTitle` | Unblock task? | টাস্ক আনব্লক করবেন? |
| `adminTasks.blockText` | Workers will no longer see this task until you unblock it. The buyer can still edit or delete it. | আনব্লক না করা পর্যন্ত কর্মীরা এই টাস্ক দেখতে পাবেন না। ক্রেতা এটি সম্পাদনা করতে বা মুছতে পারবেন। |
| `adminTasks.unblockText` | Workers will see this task again. | কর্মীরা আবার এই টাস্ক দেখতে পাবেন। |
| `adminTasks.archiveTitle` | Archive task? | টাস্ক আর্কাইভ করবেন? |
| `adminTasks.archiveText` | This ends the task for good. The coins for unfilled slots go back to the buyer. | টাস্কটি স্থায়ীভাবে শেষ হয়ে যাবে। অপূর্ণ স্লটের কয়েন ক্রেতার কাছে ফেরত যাবে। |
| `adminTasks.reason` | Reason (the buyer will see it) | কারণ (ক্রেতা এটি দেখবেন) |
| `adminTasks.reasonExample` | For example: it asks workers for a password | যেমন: কর্মীদের কাছে পাসওয়ার্ড চাওয়া হয়েছে |
| `adminTasks.reasonShort` | Write at least {min} characters | অন্তত {min}টি অক্ষর লিখুন |
| `adminTasks.yesBlock` | Yes, block | হ্যাঁ, ব্লক করুন |
| `adminTasks.yesUnblock` | Yes, unblock | হ্যাঁ, আনব্লক করুন |
| `adminTasks.yesArchive` | Yes, archive | হ্যাঁ, আর্কাইভ করুন |
| `adminTasks.cancel` | Cancel | বাতিল |
| `adminTasks.buyer` | Buyer | ক্রেতা |
| `adminTasks.reward` | Reward | পুরস্কার |
| `adminTasks.rewardValue` | {count} coins per worker | প্রতি কর্মীর জন্য {count}টি কয়েন |
| `adminTasks.workers` | Workers | কর্মী |
| `adminTasks.deadline` | Deadline | শেষ তারিখ |
| `adminTasks.category` | Category | বিভাগ |
| `adminTasks.created` | Created | তৈরি হয়েছে |
| `adminTasks.detailsLabel` | Details | বিবরণ |
| `adminTasks.submissionInfo` | Submission Info | জমা দেওয়ার নির্দেশনা |
| `adminTasks.readOnly` | Read-only demo: changes are disabled | শুধু দেখার ডেমো: পরিবর্তন বন্ধ আছে |
| `adminTasks.previous` | Previous page | আগের পৃষ্ঠা |
| `adminTasks.next` | Next page | পরের পৃষ্ঠা |

## adminSupport

46 strings, 667 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `adminSupport.title` | Support | সাপোর্ট |
| `adminSupport.subtitle` | Tickets from the help chat and contact form, and thumbs up or down on help-bot answers. Newest first. | হেল্প চ্যাট ও যোগাযোগ ফর্ম থেকে আসা টিকিট, এবং হেল্প বটের উত্তরে পছন্দ বা অপছন্দ। নতুনগুলো আগে। |
| `adminSupport.tabTickets` | Tickets | টিকিট |
| `adminSupport.tabFeedback` | Help-bot feedback | হেল্প বটের মতামত |
| `adminSupport.loading` | Loading… | লোড হচ্ছে… |
| `adminSupport.previous` | Previous page | আগের পাতা |
| `adminSupport.next` | Next page | পরের পাতা |
| `adminSupport.pageOf` | Page {page} of {pages} | পাতা {page} / {pages} |
| `adminSupport.allStatuses` | All statuses | সব অবস্থা |
| `adminSupport.status.open` | Open | খোলা |
| `adminSupport.status.closed` | Resolved | সমাধান হয়েছে |
| `adminSupport.ticketCounts` | {open} open · {closed} resolved | {open}টি খোলা · {closed}টি সমাধান হয়েছে |
| `adminSupport.emptyTickets` | No tickets | কোনো টিকিট নেই |
| `adminSupport.colTime` | Time | সময় |
| `adminSupport.colEmail` | Email | ইমেইল |
| `adminSupport.colMessage` | Message | বার্তা |
| `adminSupport.colStatus` | Status | অবস্থা |
| `adminSupport.view` | View | দেখুন |
| `adminSupport.hide` | Hide | লুকান |
| `adminSupport.detailTitle` | Ticket | টিকিট |
| `adminSupport.conversation` | Help chat attached to the ticket | টিকিটের সঙ্গে যুক্ত হেল্প চ্যাট |
| `adminSupport.noConversation` | No chat was attached. | কোনো চ্যাট যুক্ত করা হয়নি। |
| `adminSupport.role.user` | User | ব্যবহারকারী |
| `adminSupport.role.assistant` | Help bot | হেল্প বট |
| `adminSupport.replyLabel` | Reply to the user | ব্যবহারকারীকে উত্তর |
| `adminSupport.replyPlaceholder` | Write your answer. The user gets it as a notification. | আপনার উত্তর লিখুন। ব্যবহারকারী এটি নোটিফিকেশন হিসেবে পাবেন। |
| `adminSupport.sendReply` | Send reply | উত্তর পাঠান |
| `adminSupport.replySent` | Reply sent | উত্তর পাঠানো হয়েছে |
| `adminSupport.earlierReplies` | Earlier replies | আগের উত্তর |
| `adminSupport.markResolved` | Mark resolved | সমাধান হয়েছে বলে চিহ্নিত করুন |
| `adminSupport.reopen` | Reopen | আবার খুলুন |
| `adminSupport.updated` | Ticket updated | টিকিট হালনাগাদ হয়েছে |
| `adminSupport.anyHelpful` | Helpful or not | সহায়ক কি না |
| `adminSupport.helpfulYes` | Helpful | সহায়ক |
| `adminSupport.helpfulNo` | Not helpful | সহায়ক নয় |
| `adminSupport.anyAnswered` | Answered or declined | উত্তর দিয়েছে বা দেয়নি |
| `adminSupport.botAnswered` | Bot answered | বট উত্তর দিয়েছে |
| `adminSupport.botDeclined` | Bot declined | বট উত্তর দিতে চায়নি |
| `adminSupport.feedbackCounts` | {up} helpful · {down} not helpful | {up}টি সহায়ক · {down}টি সহায়ক নয় |
| `adminSupport.emptyFeedback` | No feedback | কোনো মতামত নেই |
| `adminSupport.colQuestion` | Question | প্রশ্ন |
| `adminSupport.colAnswer` | Answer | উত্তর |
| `adminSupport.colHelpful` | Helpful | সহায়ক |
| `adminSupport.colBot` | Bot | বট |
| `adminSupport.userFollowUps` | Messages from the user | ব্যবহারকারীর বার্তা |
| `adminSupport.userReplied` | User replied | ব্যবহারকারী উত্তর দিয়েছেন |

## adminProfile

31 strings, 553 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `adminProfile.photoAlt` | Profile | প্রোফাইল |
| `adminProfile.fallbackName` | Admin | অ্যাডমিন |
| `adminProfile.administrator` | Administrator | প্রশাসক |
| `adminProfile.readOnlyTitle` | Read-only demo: changes are disabled | শুধু দেখার ডেমো: পরিবর্তন বন্ধ আছে |
| `adminProfile.editProfile` | Edit Profile | প্রোফাইল সম্পাদনা |
| `adminProfile.statUsers` | Workers and Buyers | কর্মী ও ক্রেতা |
| `adminProfile.statPending` | Pending Withdrawals | অপেক্ষমাণ উত্তোলন |
| `adminProfile.statCoins` | Coins in User Balances | ব্যবহারকারীদের ব্যালেন্সে কয়েন |
| `adminProfile.fullName` | Full Name | পূর্ণ নাম |
| `adminProfile.email` | Email | ইমেইল |
| `adminProfile.photo` | Photo | ছবি |
| `adminProfile.uploadImage` | Upload image | ছবি আপলোড করুন |
| `adminProfile.about` | About | পরিচিতি |
| `adminProfile.aboutPlaceholder` | Anything you'd like your profile to reflect… | আপনার প্রোফাইলে যা দেখাতে চান, লিখুন… |
| `adminProfile.save` | Save Changes | পরিবর্তন সংরক্ষণ করুন |
| `adminProfile.saving` | Saving... | সংরক্ষণ হচ্ছে... |
| `adminProfile.saved` | Saved | সংরক্ষিত হয়েছে |
| `adminProfile.cancel` | Cancel | বাতিল |
| `adminProfile.passkeys.title` | Passkeys | পাসকি |
| `adminProfile.passkeys.body` | Pass the two-factor step with your fingerprint, face or screen lock instead of typing a code. The authenticator app keeps working. | কোড টাইপ না করে আঙুলের ছাপ, মুখ বা স্ক্রিন লক দিয়ে টু-ফ্যাক্টর ধাপ পার হোন। অথেন্টিকেটর অ্যাপও আগের মতোই কাজ করবে। |
| `adminProfile.passkeys.loading` | Loading… | লোড হচ্ছে… |
| `adminProfile.passkeys.none` | No passkey added yet. | এখনো কোনো পাসকি যোগ করা হয়নি। |
| `adminProfile.passkeys.name` | Name for this device | এই ডিভাইসের নাম |
| `adminProfile.passkeys.namePlaceholder` | My phone | আমার ফোন |
| `adminProfile.passkeys.add` | Add a passkey | পাসকি যোগ করুন |
| `adminProfile.passkeys.added` | Passkey added | পাসকি যোগ হয়েছে |
| `adminProfile.passkeys.remove` | Remove | সরান |
| `adminProfile.passkeys.addedOn` | Added {date} | যোগ হয়েছে {date} |
| `adminProfile.passkeys.lastUsed` | Last used {date} | শেষ ব্যবহার {date} |
| `adminProfile.passkeys.unsupported` | This browser cannot use passkeys. | এই ব্রাউজারে পাসকি ব্যবহার করা যায় না। |
| `adminProfile.passkeys.cancelled` | No passkey was added. | কোনো পাসকি যোগ হয়নি। |

## adminWorkerApplications

24 strings, 504 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `adminWorkerApplications.title` | Worker applications | ওয়ার্কার আবেদন |
| `adminWorkerApplications.subtitle` | Longest waiting first. These hold personal documents: opening a document is logged. | যে আবেদন সবচেয়ে বেশি সময় ধরে অপেক্ষায়, সেটি আগে। এগুলোতে ব্যক্তিগত নথি আছে: কোনো নথি খুললে তা লগে লেখা হয়। |
| `adminWorkerApplications.loading` | Loading… | লোড হচ্ছে… |
| `adminWorkerApplications.empty` | No applications waiting | কোনো আবেদন অপেক্ষায় নেই |
| `adminWorkerApplications.colWorker` | Worker | ওয়ার্কার |
| `adminWorkerApplications.colWaiting` | Waiting | অপেক্ষার সময় |
| `adminWorkerApplications.colAttempt` | Attempt | চেষ্টা |
| `adminWorkerApplications.hours` | {hours}h | {hours} ঘণ্টা |
| `adminWorkerApplications.review` | Review | পর্যালোচনা |
| `adminWorkerApplications.formName` | Name on the form: {name} ({country}) | ফর্মে লেখা নাম: {name} ({country}) |
| `adminWorkerApplications.formNameBorn` | Name on the form: {name} ({country}, born {year}) | ফর্মে লেখা নাম: {name} ({country}, জন্মসাল {year}) |
| `adminWorkerApplications.payout` | Payout: {system} {account} | পেআউট: {system} {account} |
| `adminWorkerApplications.skills` | Skills: {note} | দক্ষতা: {note} |
| `adminWorkerApplications.aiSummary` | AI summary (a draft, not a decision): {summary} | এআই-এর সারসংক্ষেপ (একটি খসড়া, সিদ্ধান্ত নয়): {summary} |
| `adminWorkerApplications.openId` | Open ID document | পরিচয়পত্র খুলুন |
| `adminWorkerApplications.openSelfie` | Open selfie | সেলফি খুলুন |
| `adminWorkerApplications.approve` | Approve | অনুমোদন করুন |
| `adminWorkerApplications.reject` | Reject | প্রত্যাখ্যান করুন |
| `adminWorkerApplications.close` | Close | বন্ধ করুন |
| `adminWorkerApplications.cancel` | Cancel | বাতিল |
| `adminWorkerApplications.saved` | Decision saved | সিদ্ধান্ত সংরক্ষিত হয়েছে |
| `adminWorkerApplications.rejectTitle` | Reject this application | এই আবেদন প্রত্যাখ্যান করুন |
| `adminWorkerApplications.rejectPlaceholder` | Reason shown to the worker (at least 5 characters) | ওয়ার্কারকে যে কারণ দেখানো হবে (কমপক্ষে ৫ অক্ষর) |
| `adminWorkerApplications.rejectMin` | Write at least 5 characters | কমপক্ষে ৫ অক্ষর লিখুন |

## adminCategories

26 strings, 496 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `adminCategories.title` | Category Management | ক্যাটাগরি ব্যবস্থাপনা |
| `adminCategories.subtitle` | Manage task categories and their performance | টাস্কের ক্যাটাগরি ও তাদের কার্যকারিতা পরিচালনা করুন |
| `adminCategories.add` | Add Category | ক্যাটাগরি যোগ করুন |
| `adminCategories.statCategories` | Total Categories | মোট ক্যাটাগরি |
| `adminCategories.statTasks` | Total Tasks | মোট টাস্ক |
| `adminCategories.statTop` | Top Category | শীর্ষ ক্যাটাগরি |
| `adminCategories.statOpen` | Open Tasks | খোলা টাস্ক |
| `adminCategories.allCategories` | All Categories | সব ক্যাটাগরি |
| `adminCategories.categoryCount` | {count, plural, one {# category} other {# categories}} | {count, plural, one {#টি ক্যাটাগরি} other {#টি ক্যাটাগরি}} |
| `adminCategories.loading` | Loading... | লোড হচ্ছে... |
| `adminCategories.tasks` | {count, plural, one {# task} other {# tasks}} | {count, plural, one {#টি টাস্ক} other {#টি টাস্ক}} |
| `adminCategories.open` | {count} open | {count}টি খোলা |
| `adminCategories.pctOfAll` | {pct}% of all tasks | সব টাস্কের {pct}% |
| `adminCategories.readOnlyTitle` | Read-only demo: changes are disabled | শুধু দেখার ডেমো: পরিবর্তন বন্ধ আছে |
| `adminCategories.editAria` | Edit {name} | {name} সম্পাদনা করুন |
| `adminCategories.deleteAria` | Delete {name} | {name} মুছুন |
| `adminCategories.editTitle` | Edit Category | ক্যাটাগরি সম্পাদনা |
| `adminCategories.name` | Name | নাম |
| `adminCategories.namePlaceholder` | e.g. Graphic Design | যেমন: গ্রাফিক ডিজাইন |
| `adminCategories.icon` | Icon | আইকন |
| `adminCategories.cancel` | Cancel | বাতিল |
| `adminCategories.saving` | Saving... | সংরক্ষণ হচ্ছে... |
| `adminCategories.saveChanges` | Save Changes | পরিবর্তন সংরক্ষণ করুন |
| `adminCategories.nameRequired` | Name is required | নাম আবশ্যক |
| `adminCategories.confirmDelete` | Delete "{name}"? This won't delete existing tasks. | "{name}" মুছবেন? এতে বিদ্যমান টাস্ক মুছে যাবে না। |
| `adminCategories.deleteFailed` | Failed to delete category | ক্যাটাগরি মুছতে ব্যর্থ হয়েছে |

## adminActivity

22 strings, 443 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `adminActivity.title` | Activity Log | কার্যকলাপের লগ |
| `adminActivity.subtitle` | The newest users, tasks, submissions and withdrawals: up to {perKind} of each kind are loaded and the newest {shown} events are shown. | সর্বশেষ ব্যবহারকারী, টাস্ক, জমা ও উত্তোলন: প্রতিটি ধরনের সর্বোচ্চ {perKind}টি লোড হয় এবং সবচেয়ে নতুন {shown}টি ঘটনা দেখানো হয়। |
| `adminActivity.recent` | {label} (recent) | {label} (সাম্প্রতিক) |
| `adminActivity.statUsers` | New Users | নতুন ব্যবহারকারী |
| `adminActivity.statTasks` | New Tasks | নতুন টাস্ক |
| `adminActivity.statSubmissions` | Submissions | জমা |
| `adminActivity.statWithdrawals` | Withdrawals | উত্তোলন |
| `adminActivity.recentActivity` | Recent Activity | সাম্প্রতিক কার্যকলাপ |
| `adminActivity.empty` | No activity yet | এখনও কোনো কার্যকলাপ নেই |
| `adminActivity.registered` | New {role} registered | নতুন {role} নিবন্ধন করেছেন |
| `adminActivity.taskCreated` | Task created | টাস্ক তৈরি হয়েছে |
| `adminActivity.submission.approved` | Submission approved | জমা অনুমোদিত হয়েছে |
| `adminActivity.submission.rejected` | Submission rejected | জমা বাতিল হয়েছে |
| `adminActivity.submission.pending` | Submission pending | জমা অপেক্ষমাণ |
| `adminActivity.withdrawalRequested` | Withdrawal requested | উত্তোলনের অনুরোধ করা হয়েছে |
| `adminActivity.withdrawalDetail` | {name} · {coins} coins via {system} | {name} · {system}-এর মাধ্যমে {coins} কয়েন |
| `adminActivity.filter.aria` | Filter activity | কার্যকলাপ ফিল্টার করুন |
| `adminActivity.filter.all` | All Events | সব ঘটনা |
| `adminActivity.filter.users` | New Users | নতুন ব্যবহারকারী |
| `adminActivity.filter.tasks` | Task Events | টাস্কের ঘটনা |
| `adminActivity.filter.submissions` | Submissions | জমা |
| `adminActivity.filter.withdrawals` | Withdrawals | উত্তোলন |

## adminDashboard

13 strings, 420 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `adminDashboard.title` | Admin Dashboard | অ্যাডমিন ড্যাশবোর্ড |
| `adminDashboard.subtitle` | Platform overview and key metrics | প্ল্যাটফর্মের সারসংক্ষেপ ও প্রধান মেট্রিক |
| `adminDashboard.workers` | Total Workers | মোট কর্মী |
| `adminDashboard.buyers` | Total Buyers | মোট ক্রেতা |
| `adminDashboard.coins` | Coins in System | সিস্টেমে কয়েন |
| `adminDashboard.revenue` | Total Revenue | মোট আয় |
| `adminDashboard.recentUsers` | Recent Users | সাম্প্রতিক ব্যবহারকারী |
| `adminDashboard.viewAll` | View all | সব দেখুন |
| `adminDashboard.pending` | Pending Withdrawals | অপেক্ষমাণ উত্তোলন |
| `adminDashboard.none` | No pending withdrawals | কোনো অপেক্ষমাণ উত্তোলন নেই |
| `adminDashboard.withdrawal` | {coins} coins · ${amount} | {coins} কয়েন · ${amount} |
| `adminDashboard.booksMismatch` | The coin ledger does not balance: {count, plural, one {# difference} other {# differences}}. Open the ledger to see where. | কয়েন লেজারের হিসাব মিলছে না: {count, number}টি গরমিল। কোথায়, তা দেখতে লেজার খুলুন। |
| `adminDashboard.booksStale` | The coin ledger was last checked on {date}, so the daily check is not running. Open the ledger to check it now. | কয়েন লেজার শেষবার যাচাই হয়েছে {date}, অর্থাৎ দৈনিক যাচাই চলছে না। এখনই যাচাই করতে লেজার খুলুন। |

## adminOutbox

16 strings, 402 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `adminOutbox.queued` | Queued again | আবার কিউতে দেওয়া হয়েছে |
| `adminOutbox.title` | Outbox | আউটবক্স |
| `adminOutbox.subtitle` | Notifications, emails and webhooks are queued with the change that causes them and sent by the worker. A notification or an email that fails {tries, number} times stops here until you retry it, a webhook after {webhookTries, number} times. | নোটিফিকেশন, ইমেইল ও ওয়েবহুক যে পরিবর্তনের কারণে হয় তার সাথেই কিউতে রাখা হয় এবং ওয়ার্কার পাঠায়। নোটিফিকেশন বা ইমেইল {tries, number} বার আর ওয়েবহুক {webhookTries, number} বার ব্যর্থ হলে সারিটি এখানে থেমে থাকে, যতক্ষণ না আপনি আবার চেষ্টা করান। |
| `adminOutbox.filterAll` | Failed and waiting | ব্যর্থ ও অপেক্ষমাণ |
| `adminOutbox.state.failed` | Failed | ব্যর্থ |
| `adminOutbox.state.pending` | Waiting to send | পাঠানোর অপেক্ষায় |
| `adminOutbox.state.sent` | Sent | পাঠানো হয়েছে |
| `adminOutbox.counts` | {failed} failed · {pending} waiting · {sent} sent | {failed}টি ব্যর্থ · {pending}টি অপেক্ষমাণ · {sent}টি পাঠানো |
| `adminOutbox.loading` | Loading… | লোড হচ্ছে… |
| `adminOutbox.empty` | Nothing here | এখানে কিছু নেই |
| `adminOutbox.colQueued` | Queued | কিউতে দেওয়া |
| `adminOutbox.colType` | Type | ধরন |
| `adminOutbox.colWhat` | What | কী |
| `adminOutbox.colStatus` | Status | অবস্থা |
| `adminOutbox.colAttempts` | Attempts | চেষ্টা |
| `adminOutbox.retry` | Retry | আবার চেষ্টা করুন |

## adminPaymentEvents

19 strings, 346 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `adminPaymentEvents.title` | Payment Events | পেমেন্ট ইভেন্ট |
| `adminPaymentEvents.subtitle` | Every webhook and callback from Stripe, bKash and SSLCommerz. Replaying one is safe: a payment is never credited twice. | Stripe, bKash ও SSLCommerz থেকে আসা প্রতিটি ওয়েবহুক ও কলব্যাক। আবার চালানো নিরাপদ: একটি পেমেন্ট কখনো দুইবার জমা হয় না। |
| `adminPaymentEvents.allProviders` | All providers | সব প্রোভাইডার |
| `adminPaymentEvents.onlyFailed` | Only events that failed to credit | শুধু যেসব ইভেন্টে জমা হয়নি |
| `adminPaymentEvents.loading` | Loading… | লোড হচ্ছে… |
| `adminPaymentEvents.empty` | No events found | কোনো ইভেন্ট পাওয়া যায়নি |
| `adminPaymentEvents.colReceived` | Received | পাওয়া গেছে |
| `adminPaymentEvents.colProvider` | Provider | প্রোভাইডার |
| `adminPaymentEvents.colType` | Type | ধরন |
| `adminPaymentEvents.colOutcome` | Outcome | ফলাফল |
| `adminPaymentEvents.colDeliveries` | Deliveries | ডেলিভারি |
| `adminPaymentEvents.colReplays` | Replays | পুনরায় চালানো |
| `adminPaymentEvents.pending` | pending | অপেক্ষমাণ |
| `adminPaymentEvents.replay` | Replay | আবার চালান |
| `adminPaymentEvents.replayTitle` | Process this event again | এই ইভেন্টটি আবার প্রক্রিয়া করুন |
| `adminPaymentEvents.replayed` | Replayed: {outcome} | আবার চালানো হয়েছে: {outcome} |
| `adminPaymentEvents.prev` | Previous page | আগের পাতা |
| `adminPaymentEvents.next` | Next page | পরের পাতা |
| `adminPaymentEvents.pageOf` | Page {page} of {pages} | পাতা {page} / {pages} |

## adminSubmissions

15 strings, 215 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `adminSubmissions.title` | All Submissions | সব জমা |
| `adminSubmissions.subtitle` | Every submission on the platform, newest first. The table shows the latest {limit}. | প্ল্যাটফর্মের সব জমা, নতুনটি আগে। টেবিলে সর্বশেষ {limit}টি দেখানো হয়েছে। |
| `adminSubmissions.total` | Total | মোট |
| `adminSubmissions.pendingReview` | Pending Review | পর্যালোচনার অপেক্ষায় |
| `adminSubmissions.approved` | Approved | অনুমোদিত |
| `adminSubmissions.rejected` | Rejected | প্রত্যাখ্যাত |
| `adminSubmissions.recent` | Recent Submissions | সাম্প্রতিক জমা |
| `adminSubmissions.shown` | {count} shown | {count}টি দেখানো হচ্ছে |
| `adminSubmissions.empty` | No submissions found | কোনো জমা পাওয়া যায়নি |
| `adminSubmissions.colWorker` | Worker | ওয়ার্কার |
| `adminSubmissions.colTask` | Task | টাস্ক |
| `adminSubmissions.colBuyer` | Buyer | ক্রেতা |
| `adminSubmissions.colPayout` | Payout | পাওনা |
| `adminSubmissions.colStatus` | Status | অবস্থা |
| `adminSubmissions.colDate` | Date | তারিখ |

## adminLayout

6 strings, 194 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `adminLayout.readOnly` | Read-only demo: you can look around, but changes are disabled. | শুধু দেখার ডেমো: আপনি ঘুরে দেখতে পারেন, তবে কিছু বদলানো যায় না। |
| `adminLayout.stepUpTitle` | Confirm it's you | নিশ্চিত করুন যে এটি আপনি |
| `adminLayout.stepUpText` | Enter the 6-digit code from your authenticator app, or a recovery code. | অথেনটিকেটর অ্যাপের ৬ সংখ্যার কোড অথবা একটি রিকভারি কোড লিখুন। |
| `adminLayout.stepUpConfirm` | Confirm | নিশ্চিত করুন |
| `adminLayout.stepUpPasskey` | Use a passkey | পাসকি ব্যবহার করুন |
| `adminLayout.stepUpPasskeyFailed` | The passkey was not used. | পাসকি ব্যবহার হয়নি। |

## adminPayments

13 strings, 138 characters of English.

| Key | English | Bangla |
| --- | --- | --- |
| `adminPayments.title` | Platform Payments | প্ল্যাটফর্মের পেমেন্ট |
| `adminPayments.total` | {total} total transactions | মোট {total}টি লেনদেন |
| `adminPayments.colUser` | User | ব্যবহারকারী |
| `adminPayments.colCoins` | Coins | কয়েন |
| `adminPayments.colAmount` | Amount | পরিমাণ |
| `adminPayments.colGateway` | Gateway | গেটওয়ে |
| `adminPayments.colStatus` | Status | অবস্থা |
| `adminPayments.colDate` | Date | তারিখ |
| `adminPayments.empty` | No payments found | কোনো পেমেন্ট পাওয়া যায়নি |
| `adminPayments.confirm` | Confirm | নিশ্চিত করুন |
| `adminPayments.confirmed` | Payment confirmed | পেমেন্ট নিশ্চিত হয়েছে |
| `adminPayments.prev` | Previous page | আগের পাতা |
| `adminPayments.next` | Next page | পরের পাতা |
