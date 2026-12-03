/** `npm run openapi:write`: regenerates docs/openapi.json from the registry. A test fails when the committed file is out of date. */
import { writeFileSync } from "node:fs";
import { stableOpenApi } from "../src/lib/openapi/stable";

writeFileSync("docs/openapi.json", stableOpenApi());
console.log("Wrote docs/openapi.json");
