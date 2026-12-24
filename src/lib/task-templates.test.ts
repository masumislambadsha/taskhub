import { describe, expect, it } from "vitest";
import bn from "../../messages/bn.json";
import en from "../../messages/en.json";
import { TASK_CATEGORIES } from "@/lib/constants";
import { PLATFORM_TEMPLATES, templateDataSchema } from "@/lib/task-templates";

const texts = (m: unknown, id: string) => (m as Record<string, Record<string, string>>)[id.replace("platform:", "")];

describe("the ready-made task templates", () => {
  it.each(PLATFORM_TEMPLATES)("$id uses a category of the site, so its task is found by the filter", (tpl) => {
    expect(TASK_CATEGORIES).toContain(tpl.data.category);
  });

  it.each(PLATFORM_TEMPLATES)("$id has the same English text in the messages, and a valid Bangla one", (tpl) => {
    const { title, details, submissionInfo } = tpl.data;
    expect(texts(en.newTask.templates, tpl.id)).toEqual({ name: tpl.name, title, details, submissionInfo });
    const { name, ...bangla } = texts(bn.newTask.templates, tpl.id);
    expect(name).toMatch(/[\u0980-\u09ff]/);
    expect(templateDataSchema.safeParse({ ...tpl.data, ...bangla }).success).toBe(true);
  });
});
