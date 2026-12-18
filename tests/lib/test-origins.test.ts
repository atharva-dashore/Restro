import { expect, it } from "vitest";
import { testOrigins } from "../../server/test-origins.mjs";

const at = (APP_URL: string, NODE_ENV: "production" | "development" = "production") => testOrigins({ APP_URL, NODE_ENV, PORT: "3000" });

it("accepts localhost as an origin only while testing", () => {
  expect(at("http://localhost:3000", "development")).toEqual(["http://localhost:3000"]);
  expect(at("https://abc-3000.inc1.devtunnels.ms")).toEqual(["http://localhost:3000"]);
  expect(at("https://restro.example.com")).toEqual([]);
  expect(at("https://devtunnels.ms.example.com")).toEqual([]);
});
