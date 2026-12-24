// @vitest-environment node
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

/** Names, which are the same in both languages. */
const NAMES = new Set(["TaskHub", "Task", "Hub", "HUB", "Stripe", "bKash", "SSLCommerz", "USD"]);
/** The API reference is for developers and in English. The last error page has no messages and shows both languages at once. */
const FILES = new Set(["src/app/api/docs/page.tsx", "src/app/global-error.tsx"]);
/** Attributes and options whose text a visitor sees or hears. */
const SHOWN = /^(label|title|subtitle|heading|placeholder|aria-label|alt|description|text|hint|message|confirmButtonText|cancelButtonText|inputLabel|inputPlaceholder)$/;

function pages(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.posix.join(dir, e.name);
    if (e.isDirectory()) return pages(p);
    return e.name.endsWith(".tsx") && !e.name.includes(".test.") ? [p] : [];
  });
}

/** Every text that is written straight into the code of a page instead of coming from `messages/*.json`. */
function fixedTexts(file: string, code: string): string[] {
  const src = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: string[] = [];
  const add = (node: ts.Node, raw: string) => {
    const text = raw.replace(/&\w+;/g, " ").replace(/\s+/g, " ").trim();
    if (/[A-Za-z]{2,}/.test(text) && !NAMES.has(text)) found.push(`${file}:${src.getLineAndCharacterOfPosition(node.getStart()).line + 1}: ${text.slice(0, 80)}`);
  };
  /** A word like `pending` is a value; a text starts with a capital letter or has a space. */
  const strings = (e: ts.Expression): void => {
    if (ts.isStringLiteralLike(e)) {
      if (/^[A-Z][a-z]|[a-z] [a-z]/.test(e.text)) add(e, e.text);
    } else if (ts.isTemplateExpression(e)) {
      add(e, [e.head.text, ...e.templateSpans.map((s) => s.literal.text)].join(" "));
    } else if (ts.isConditionalExpression(e)) {
      strings(e.whenTrue);
      strings(e.whenFalse);
    } else if (ts.isParenthesizedExpression(e)) {
      strings(e.expression);
    } else if (ts.isBinaryExpression(e) && [ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.PlusToken].includes(e.operatorToken.kind)) {
      strings(e.left);
      strings(e.right);
    }
  };
  const walk = (node: ts.Node): void => {
    // A part that says `lang="en"` is English on purpose.
    if (ts.isJsxElement(node) && /\blang="en"/.test(node.openingElement.attributes.getText())) return;
    if (ts.isCallExpression(node) && node.expression.getText() === "Swal.fire" && ts.isObjectLiteralExpression(node.arguments[0])) {
      const options = node.arguments[0].properties.map((p) => p.name?.getText() ?? "");
      // Without a text of its own the button says "OK" or "Cancel".
      if (!options.includes("confirmButtonText") && !options.includes("showConfirmButton")) add(node, "OK button");
      if (options.includes("showCancelButton") && !options.includes("cancelButtonText")) add(node, "Cancel button");
    }
    if (ts.isJsxText(node)) add(node, node.text);
    else if (ts.isJsxExpression(node) && node.expression && !ts.isJsxAttribute(node.parent)) strings(node.expression);
    else if (ts.isJsxAttribute(node) && SHOWN.test(node.name.getText()) && node.initializer) {
      if (ts.isStringLiteral(node.initializer)) strings(node.initializer);
      else if (ts.isJsxExpression(node.initializer) && node.initializer.expression) strings(node.initializer.expression);
    } else if (ts.isPropertyAssignment(node) && /^(title|text|confirmButtonText|cancelButtonText|inputLabel|inputPlaceholder|placeholder)$/.test(node.name.getText()) && inPopup(node)) strings(node.initializer);
    ts.forEachChild(node, walk);
  };
  walk(src);
  return found;
}

/** Is this the option of a pop-up window (`Swal.fire({ title: … })`)? */
function inPopup(node: ts.PropertyAssignment): boolean {
  const call = node.parent.parent;
  return ts.isCallExpression(call) && call.expression.getText().startsWith("Swal.");
}

describe("texts of the pages", () => {
  it("the search finds a text wherever it can stand", () => {
    const code = `export default () => {
      Swal.fire({ title: "Are you sure?", input: "text", showCancelButton: true });
      return <main><p>Hello there</p><p lang="en">Left in English</p><img alt="A red car" /><i>{busy ? "Saving" : "Save it"}</i><b title={\`Page \${n}\`}>{t("key")}</b><u className="flex gap-2">{status === "open" ? 1 : 2} TaskHub</u></main>;
    }`;
    expect(fixedTexts("x.tsx", code).map((s) => s.split(": ")[1])).toEqual(["OK button", "Cancel button", "Are you sure?", "Hello there", "A red car", "Saving", "Save it", "Page"]);
  });

  it("come from the message files, so that every page exists in both languages", () => {
    const bad = pages("src").filter((f) => !FILES.has(f)).flatMap((f) => fixedTexts(f, fs.readFileSync(f, "utf8")));
    expect(bad).toEqual([]);
  });
});
