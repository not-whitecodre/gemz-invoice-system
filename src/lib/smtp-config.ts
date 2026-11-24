import ipaddr from "ipaddr.js";

export const SMTP_PORTS = [465, 587] as const;

export type SmtpSettingsInput = {
  host: string;
  port: number;
  username: string;
  password: string;
  fromEmail: string;
  fromName: string;
  replyTo: string;
};

const PLAIN_ADDRESS = /^[A-Za-z0-9._%+'-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;

export function isValidEmailAddress(value: string): boolean {
  return value.length <= 254 && PLAIN_ADDRESS.test(value);
}

/** Display names go into a header: no quotes, angle brackets or line breaks. */
export function cleanSenderName(name: string): string {
  return name.replace(/[\r\n"<>]/g, " ").replace(/\s+/g, " ").trim();
}

/** Checks and normalises what the administrator typed. Throws a sentence that says what to fix. */
export function validateSmtpSettings(input: SmtpSettingsInput): SmtpSettingsInput {
  for (const key of ["host", "username", "password", "fromEmail", "fromName", "replyTo"] as const) {
    if (typeof input[key] !== "string" || /[\x00-\x1f\x7f]/.test(input[key])) throw new Error("Email settings contain invalid characters.");
  }
  const host = input.host.trim().toLowerCase();
  if (!host) throw new Error("Enter the mail server address, for example mail.privateemail.com.");
  if (host.length > 253 || !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(host) || ipaddr.isValid(host)) {
    throw new Error("Enter the mail server's name (like mail.privateemail.com), not a web address or an IP number.");
  }
  if (input.port !== 465 && input.port !== 587) throw new Error("Choose a connection type: port 465 (TLS) or 587 (STARTTLS).");
  const username = input.username.trim();
  if (!username || username.length > 320) throw new Error("Enter the mailbox username.");
  if (input.password.length > 1024) throw new Error("The password is too long.");
  const fromEmail = input.fromEmail.trim().toLowerCase();
  if (!isValidEmailAddress(fromEmail)) throw new Error("Enter a valid sender email address.");
  const fromName = cleanSenderName(input.fromName);
  if (!fromName || fromName.length > 80) throw new Error("Enter a sender name of up to 80 characters.");
  const replyTo = input.replyTo.trim().toLowerCase();
  if (replyTo && !isValidEmailAddress(replyTo)) throw new Error("Reply-to address isn't a valid email address.");
  return { host, port: input.port, username, password: input.password, fromEmail, fromName, replyTo };
}

/** Only public internet addresses: a mail server on a private network would let the form probe the hosting network. */
export function isPublicMailAddress(address: string): boolean {
  try {
    return ipaddr.process(address).range() === "unicast";
  } catch {
    return false;
  }
}
