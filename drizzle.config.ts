import { defineConfig } from "drizzle-kit";
import { toolingDbUrl } from "./scripts/db-url";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema/index.ts",
  out: "./drizzle",
  casing: "snake_case",
  dbCredentials: { url: toolingDbUrl() },
  strict: true,
  verbose: true,
});
