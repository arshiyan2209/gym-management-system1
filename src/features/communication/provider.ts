import { parsePhoneNumberFromString } from "libphonenumber-js/min";
export type Channel = "clickToChat" | "whatsappCloud" | "sms" | "push";
export type Preparation =
  | { kind: "manual"; url: string }
  | { kind: "disabled" }
  | { kind: "queued"; reference: string };
export interface NotificationProvider {
  readonly channel: Channel;
  prepare(input: {
    recipient: string;
    message: string;
    requestId: string;
  }): Promise<Preparation>;
}
export function international(input: string) {
  if (!/^\+[1-9]\d{7,14}$/.test(input)) return null;
  const parsed = parsePhoneNumberFromString(input);
  return parsed?.isValid() && parsed.number === input ? input.slice(1) : null;
}
export function provider(channel: Channel): NotificationProvider {
  return {
    channel,
    async prepare({ recipient, message }) {
      if (channel !== "clickToChat") return { kind: "disabled" };
      const number = international(recipient);
      if (!number || !message.trim() || message.length > 1500)
        throw new Error("Invalid recipient or text");
      return {
        kind: "manual",
        url: "https://wa.me/" + number + "?text=" + encodeURIComponent(message),
      };
    },
  };
}
