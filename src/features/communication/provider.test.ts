import { it, expect } from "vitest";
import {
  provider,
  international,
  type Channel,
  type NotificationProvider,
} from "./provider";
import { render, defaults } from "./model";
import { verifyMetaPayload } from "../../../supabase/functions/_shared/verify-meta";
function mock(channel: Channel): NotificationProvider {
  return {
    channel,
    async prepare({ requestId }) {
      return { kind: "queued", reference: "mock-" + requestId };
    },
  };
}
const input = {
  recipient: "+919876543210",
  message: "A&B? #1 ₹5\nनमस्ते + 5%",
  requestId: "sample",
};
it("encodes exactly one international destination and message", async () => {
  const result = await provider("clickToChat").prepare(input);
  expect(result).toEqual({
    kind: "manual",
    url: "https://wa.me/919876543210?text=" + encodeURIComponent(input.message),
  });
  for (const bad of [
    "9876543210",
    "+0012345678",
    "+91123",
    "+919876543210?x",
    "+919876543210\n",
    "+91987654321",
  ])
    expect(international(bad)).toBeNull();
});
it("renders repeated placeholders literally without processing substituted names", () => {
  expect(render("{member} {member}", { member: "A {amount} $&" })).toBe(
    "A {amount} $& A {amount} $&",
  );
  expect(() => render(defaults.due, { member: "A" })).toThrow();
  expect(Object.keys(defaults)).toHaveLength(8);
});
it("keeps all automated providers disabled and supports interchangeable mocks", async () => {
  for (const channel of ["whatsappCloud", "sms", "push"] as const) {
    expect(await provider(channel).prepare(input)).toEqual({
      kind: "disabled",
    });
    expect(await mock(channel).prepare(input)).toEqual({
      kind: "queued",
      reference: "mock-sample",
    });
  }
});
it("rejects missing and altered webhook signatures", async () => {
  const key = "synthetic-test-fixture";
  const bytes = new TextEncoder();
  const raw = bytes.encode('{"id":"sample"}');
  const signer = await crypto.subtle.importKey(
    "raw",
    bytes.encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature =
    "sha256=" +
    Buffer.from(await crypto.subtle.sign("HMAC", signer, raw)).toString("hex");
  expect(await verifyMetaPayload(key, signature, raw)).toBe(true);
  expect(await verifyMetaPayload(key, null, raw)).toBe(false);
  expect(await verifyMetaPayload(key, signature, bytes.encode("changed"))).toBe(
    false,
  );
});
