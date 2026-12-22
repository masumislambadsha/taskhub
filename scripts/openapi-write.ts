/** `npm run openapi:write`: regenerates docs/openapi.json (public) and docs/openapi-admin.json (admin, internal) from the registries. Tests fail when a committed file is out of date. */
import { writeFileSync } from "node:fs";
import { stableOpenApi } from "../src/lib/openapi/stable";
import { stableAdminOpenApi } from "../src/lib/openapi/admin/build";

writeFileSync("docs/openapi.json", stableOpenApi());
writeFileSync("docs/openapi-admin.json", stableAdminOpenApi());
console.log("Wrote docs/openapi.json and docs/openapi-admin.json");
