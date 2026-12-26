import { describe, it, expect } from "vitest";
import { readPublicConfig } from "./config";
import { modules } from "./modules";
describe("demo foundation", () => {
  it("requires no secrets and ignores private values", () => {
    expect(
      readPublicConfig({ SECRET: "hidden", VITE_SUPABASE_URL: "" }),
    ).toEqual({ url: undefined, publishableKey: undefined });
  });
  it("checks the public URL when configured", () => {
    expect(() => readPublicConfig({ VITE_SUPABASE_URL: "bad" })).toThrow();
  });
  it("rejects privileged or unrecognized keys and nonlocal plaintext endpoints", () => {
    expect(() =>
      readPublicConfig({ VITE_SUPABASE_PUBLISHABLE_KEY: "sb_secret_example" }),
    ).toThrow();
    expect(() =>
      readPublicConfig({ VITE_SUPABASE_URL: "http://example.org" }),
    ).toThrow();
  });
  it("assigns unique paths and labels", () => {
    expect(new Set(modules.map(([path]) => path)).size).toBe(modules.length);
    for (const [, label, , description] of modules) {
      expect(label).toBeTruthy();
      expect(description.length).toBeGreaterThan(10);
    }
  });
});
