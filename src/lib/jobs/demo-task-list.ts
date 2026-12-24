/**
 * What the demo buyer posts (see demo-tasks.ts). Every task can be done from its text alone, asks for nothing the
 * platform's rules forbid, and costs little: 5 to 12 coins for each of 2 or 3 people.
 */
export interface DemoTask {
  title: string;
  category: "Social Media" | "Video & Audio" | "Writing & Reviews" | "App Testing" | "Research" | "Data Entry" | "Other";
  details: string;
  submissionInfo: string;
  /** Coins for each worker. */
  reward: number;
  workers: number;
}

const NOTE = "a link to the same text in a shared note or document";

export const DEMO_TASKS: readonly DemoTask[] = [
  {
    title: "Proofread a notice for a community library",
    category: "Writing & Reviews",
    details:
      'Correct the spelling, grammar and punctuation. Keep the friendly tone and change nothing else.\n\n"The libary will be close on friday for repairs. Members who has books due that day can return them untill Monday with out a fine. We are sorry for the inconvinience and thanks you for your patients."',
    submissionInfo: `Your corrected text in the answer, and ${NOTE}.`,
    reward: 8,
    workers: 3,
  },
  {
    title: "Sort twelve shop products into categories",
    category: "Data Entry",
    details:
      "Put each product under one of these headings: Kitchen, Stationery, Garden, Electronics.\n\nProducts: watering can, stapler, phone charger, frying pan, seed tray, notebook, extension cord, wooden spoon, highlighter set, pruning scissors, desk fan, lunch box.\n\nIf a product could go under two headings, pick one and say why in a few words.",
    submissionInfo: `The four lists in the answer, and ${NOTE} or sheet.`,
    reward: 6,
    workers: 3,
  },
  {
    title: "Find the opening hours of three museums in Dhaka",
    category: "Research",
    details:
      "Choose three museums in Dhaka. For each one, write its name, its opening hours on a weekday, the day it is closed, and the entry fee if you can find it. Use the museum's own page or another reliable source, and leave out anything you are not sure of.",
    submissionInfo: "The three entries in the answer, and at least one link to a page you used.",
    reward: 12,
    workers: 2,
  },
  {
    title: "First-click test: where would you look for your withdrawals?",
    category: "App Testing",
    details:
      "Open TaskHub on your phone or computer as if you had never seen it. You have earned some coins and want to know when you will be paid.\n\n1. Which menu item or button would you press first?\n2. Did it take you to the right place?\n3. If not, how did you get there in the end?\n\nThere are no wrong answers. We want to know what was confusing.",
    submissionInfo: "Your three answers, and the address of the page where you ended up.",
    reward: 10,
    workers: 3,
  },
  {
    title: "Suggest five hashtags for a street food photo",
    category: "Social Media",
    details:
      "The photo shows a fuchka stall in the evening, with coloured lights and a short queue of students. Suggest five hashtags for it: two that many people use, two that are specific, and one of your own. Add one sentence on why you chose the last one.",
    submissionInfo: `The hashtags and your sentence in the answer, and ${NOTE}.`,
    reward: 5,
    workers: 3,
  },
  {
    title: "Write a title and description for a one-minute cooking video",
    category: "Video & Audio",
    details:
      "The video shows how to make khichuri with leftover vegetables in one pot. Write a title of at most 60 characters and a description of two or three sentences. Say what the viewer will learn, and avoid exaggeration such as \"the best ever\".",
    submissionInfo: `The title and the description in the answer, and ${NOTE}.`,
    reward: 8,
    workers: 2,
  },
  {
    title: "Write a friendly reply to a late delivery complaint",
    category: "Writing & Reviews",
    details:
      'A customer wrote: "I ordered a lamp nine days ago and it still says out for delivery. Nobody answers the phone. What is going on?"\n\nWrite the shop\'s reply in 60 to 90 words. Say sorry once, say what happens next and by when, and do not blame the courier.',
    submissionInfo: `Your reply in the answer, and ${NOTE}.`,
    reward: 10,
    workers: 3,
  },
  {
    title: "Turn an address list into rows",
    category: "Data Entry",
    details:
      "Rewrite these addresses as rows with four columns: name, street, area, postcode.\n\nRina Akter, House 12 Road 5 Dhanmondi 1205\nMd. Karim / 44 Green Road / Farmgate / 1215\nTania Islam - House 7, Sector 3, Uttara, 1230\nJ. Gomes, 18 Tejkunipara, Tejgaon 1215\n\nThe names and addresses are made up. Keep the spelling as it is.",
    submissionInfo: "The four rows in the answer, separated by commas, and a link to them in a shared sheet or note.",
    reward: 6,
    workers: 3,
  },
  {
    title: "Compare three mobile internet packs",
    category: "Research",
    details:
      "Find three 7-day internet packs from operators in Bangladesh. For each one, note the operator, the amount of data, the price and the price per GB. Then say in one sentence which you would pick for somebody who mostly watches short videos.",
    submissionInfo: "The three packs and your sentence in the answer, and a link to at least one operator's page.",
    reward: 12,
    workers: 2,
  },
  {
    title: "Read one TaskHub help article and tell us what is unclear",
    category: "App Testing",
    details:
      "Open the help page (add /help to the address of this site) and read any one article from start to end. Tell us:\n\n1. Which article you read.\n2. One sentence you had to read twice, if there was one.\n3. One question it left open.",
    submissionInfo: "Your notes in the answer, and the link to the article.",
    reward: 10,
    workers: 3,
  },
  {
    title: "Summarize a short text in three bullet points",
    category: "Writing & Reviews",
    details:
      "Summarize the text in exactly three bullet points of at most 15 words each.\n\n\"Many small shops lose customers not because of their prices but because people cannot find out when they are open. A study of forty shops in one district found that only eleven had correct hours online. Six months after volunteers corrected the listings, the owners reported fewer phone calls and more visits in the last hour before closing. The work had taken two afternoons.\"",
    submissionInfo: `Your three points in the answer, and ${NOTE}.`,
    reward: 8,
    workers: 3,
  },
  {
    title: "Five questions about your morning routine",
    category: "Other",
    details:
      "A student project about daily habits. Please answer in your own words, one or two sentences each:\n\n1. What is the first thing you do after waking up?\n2. When do you first look at your phone?\n3. What do you usually have for breakfast?\n4. What makes a morning feel rushed?\n5. What would you change if you had 30 more minutes?\n\nPlease leave out names and addresses.",
    submissionInfo: `Your five answers, and ${NOTE}.`,
    reward: 6,
    workers: 3,
  },
  {
    title: "Find the mistakes in a small price list",
    category: "Data Entry",
    details:
      "Check the totals. Three of the six lines are wrong. List the wrong lines with the correct total.\n\n1. 4 x 35 = 140\n2. 7 x 18 = 136\n3. 12 x 15 = 180\n4. 9 x 24 = 206\n5. 3 x 125 = 375\n6. 15 x 14 = 220",
    submissionInfo: `The wrong lines with the right totals in the answer, and ${NOTE}.`,
    reward: 5,
    workers: 3,
  },
  {
    title: "Translate six short sentences from English to Bangla",
    category: "Writing & Reviews",
    details:
      "Translate for a clinic's waiting room. Use everyday Bangla and the polite form.\n\n1. Please take a number and sit down.\n2. The doctor will see you soon.\n3. Do you have your old prescriptions with you?\n4. Children under five are seen first.\n5. Please switch your phone to silent.\n6. The pharmacy is on the ground floor.",
    submissionInfo: `The six translations in the answer, and ${NOTE}.`,
    reward: 12,
    workers: 2,
  },
  {
    title: "Write two captions for a bookshop's weekend sale",
    category: "Social Media",
    details:
      "A small bookshop has 20% off used books on Friday and Saturday. Write two captions for its page: one short (under 100 characters) and one of two or three sentences. Mention the days and the discount, and do not use more than one emoji.",
    submissionInfo: `Both captions in the answer, and ${NOTE}.`,
    reward: 7,
    workers: 3,
  },
  {
    title: "List five free tools for making a simple poster",
    category: "Research",
    details:
      "Find five tools with which somebody without design experience can make a poster for free. For each one, write the name, whether it needs an account, and one thing the free version does not allow.",
    submissionInfo: "The list in the answer, and the link to at least one of the tools.",
    reward: 12,
    workers: 2,
  },
  {
    title: "Plan the first 30 seconds of a podcast about trains",
    category: "Video & Audio",
    details:
      "The podcast is about night trains in Bangladesh. Describe what the listener hears in the first 30 seconds: which sounds, in which order, and the first two sentences the host says. No recording is needed.",
    submissionInfo: `Your plan in the answer, and ${NOTE}.`,
    reward: 10,
    workers: 2,
  },
  {
    title: "Rewrite a stiff paragraph in plain English",
    category: "Writing & Reviews",
    details:
      'Rewrite it so that a 12-year-old understands it. Keep all the facts and use at most 50 words.\n\n"Patrons are hereby advised that utilisation of the swimming facility is contingent upon prior completion of the registration procedure, which may be undertaken at the reception desk between the hours of nine and eleven in the forenoon on any weekday."',
    submissionInfo: `Your version in the answer, and ${NOTE}.`,
    reward: 8,
    workers: 3,
  },
  {
    title: "Pick the better of two shop names and say why",
    category: "Other",
    details:
      'A new shop will sell repaired bicycles and offer small repairs while you wait. The owner cannot decide between "Second Spin" and "Pedal Again".\n\nWhich one would you remember a day later? What does each one make you think of? Is there anything about the other name that would put you off?',
    submissionInfo: `Your choice and your reasons in the answer (at least three sentences), and ${NOTE}.`,
    reward: 5,
    workers: 3,
  },
  {
    title: "Convert ten dates to one format",
    category: "Data Entry",
    details:
      "Write each date as YYYY-MM-DD. The day always comes first when only numbers are given.\n\n3/4/2025, 12 May 2024, 07.11.2023, June 1st 2025, 21/2/2026, 5 Jan 2024, 30-9-2025, March 26 1971, 16.12.1971, 1/1/2027",
    submissionInfo: `The ten dates in the answer, in the same order, and ${NOTE}.`,
    reward: 5,
    workers: 3,
  },
  {
    title: "Try the task filters on a phone",
    category: "App Testing",
    details:
      "Open the task list of TaskHub on a phone, or in a narrow browser window. Filter by one category, then search for a word, then clear both.\n\nTell us whether the list changed as you expected each time, whether anything was cut off on the screen, and which phone or browser you used.",
    submissionInfo: "Your notes in the answer, and the address of the page you tested. A screenshot helps.",
    reward: 12,
    workers: 3,
  },
  {
    title: "Find a recipe with rice, eggs and spinach",
    category: "Research",
    details:
      "Find one recipe that uses all three and takes at most 30 minutes. Write its name, the full list of ingredients and the steps in your own words, in at most eight short lines.",
    submissionInfo: "The recipe in the answer, and the link to where you found it.",
    reward: 7,
    workers: 2,
  },
  {
    title: "Plan three posts for a small bakery's first week",
    category: "Social Media",
    details:
      "A bakery with four seats opens next week. Plan one post for the day before opening, one for the first morning and one for the end of the week. For each one, write what the picture shows and the text (one or two sentences).",
    submissionInfo: `The three posts in the answer, and ${NOTE}.`,
    reward: 10,
    workers: 2,
  },
  {
    title: "Suggest three thumbnails for a travel video about Sylhet",
    category: "Video & Audio",
    details:
      "The video is an eight-minute visit to a tea garden and a river crossing by boat. Describe three different thumbnails: what is in the picture, where the text goes, and which three or four words it says. Tell us which one you would click.",
    submissionInfo: `Your three ideas in the answer, and ${NOTE}.`,
    reward: 8,
    workers: 2,
  },
];
