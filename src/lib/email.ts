import { Resend } from "resend";
import type { Locale } from "@/i18n/config";
import { isSharedDemoEmail } from "@/lib/demo-accounts";
import { emailTranslator, localeOfEmail, payoutMethodIn } from "@/lib/notification-text";

// Created on first use so `next build` doesn't need RESEND_API_KEY.
let resendClient: Resend | undefined;
function getResend(): Resend {
  return (resendClient ??= new Resend(process.env.RESEND_API_KEY));
}

/**
 * The sender of every email. Set EMAIL_FROM to an address on a domain verified in Resend, for example
 * `TaskHub <noreply@taskhub.example.com>`. The default is Resend's shared test sender, which only delivers to the
 * owner of the Resend account, so real users get nothing until EMAIL_FROM is set.
 */
export function emailFrom(): string {
  return process.env.EMAIL_FROM?.trim() || "TaskHub <onboarding@resend.dev>";
}

/**
 * The sender of replies from support: SUPPORT_EMAIL_FROM, on the same verified domain, so people can tell them from the
 * automatic emails and filter them. Without it they come from the sender of every other email.
 */
export function supportEmailFrom(): string {
  return process.env.SUPPORT_EMAIL_FROM?.trim() || emailFrom();
}

/**
 * Every email goes through here. The shared demo accounts get none: their addresses are on domains that are not ours,
 * and a reset link sent there would hand the account to whoever reads that mailbox.
 */
async function send(mail: { from: string; to: string; subject: string; html: string }, options?: { idempotencyKey: string }): Promise<void> {
  if (isSharedDemoEmail(mail.to)) return;
  const { error } = await getResend().emails.send(mail, options);
  if (error) throw new Error(error.message);
}

/** `locale` is the language of the page that asked for the link. Without it, the account's saved language is used. */
export async function sendPasswordResetEmail(
  email: string,
  resetUrl: string,
  locale?: Locale,
): Promise<void> {
  const t = emailTranslator(locale ?? (await localeOfEmail(email)));
  await send({
    from: emailFrom(),
    to: email,
    subject: t("reset.subject"),
    html: `
      <!DOCTYPE html>
      <html>
        <head>
          <style>
            @media (prefers-color-scheme: dark) {
              .body { background-color: #00221a !important; color: #ffffff !important; }
              .container { background-color: #003326 !important; border-color: #004d3a !important; }
              .title { color: #4a9782 !important; }
              .text { color: rgba(255,255,255,0.7) !important; }
              .footer { background-color: #00221a !important; color: rgba(255,255,255,0.4) !important; }
              .button { background-color: #4a9782 !important; color: #ffffff !important; }
            }
          </style>
        </head>
        <body className="body" style="margin:0;padding:0;background-color:#FFF9E5;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
          <table width="100%" border="0" cellspacing="0" cellpadding="0">
            <tr>
              <td align="center" style="padding:40px 20px;">
                <table className="container" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width:500px;background-color:#ffffff;border-radius:24px;border:1px solid rgba(0,64,48,0.05);overflow:hidden;box-shadow:0 10px 30px -10px rgba(0,64,48,0.15);">
                  <tr>
                    <td style="padding:48px 40px;">
                      <h1 className="title" style="margin:0 0 12px;font-size:26px;font-weight:800;color:#004030;letter-spacing:-0.03em;">${t("reset.title")}</h1>
                      <p className="text" style="margin:0 0 32px;font-size:16px;line-height:1.6;color:rgba(0,64,48,0.7);">
                        ${t("reset.body")}
                      </p>
                      <a href="${resetUrl}" className="button" style="display:inline-block;padding:16px 36px;background-color:#004030;color:#ffffff;border-radius:12px;text-decoration:none;font-weight:700;font-size:15px;letter-spacing:0.01em;">
                        ${t("reset.button")}
                      </a>
                      <p className="text" style="margin:36px 0 0;font-size:14px;color:rgba(0,64,48,0.5);line-height:1.6;">
                        ${t("reset.ignore")}
                      </p>
                    </td>
                  </tr>
                  <tr>
                    <td className="footer" style="padding:24px 40px;background-color:#004030;text-align:center;font-size:12px;color:rgba(255,255,255,0.4);font-weight:500;">
                      ${t("footer")}
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </body>
      </html>
    `,
  });
}

function simpleCard(t: (k: string) => string, ns: "verify" | "alreadyRegistered", url: string): string {
  return `
      <div style="font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:480px;margin:0 auto;padding:32px;color:#004030;">
        <h1 style="font-size:22px;margin:0 0 12px;">${t(`${ns}.title`)}</h1>
        <p style="font-size:15px;line-height:1.6;">${t(`${ns}.body`)}</p>
        <p><a href="${url}" style="display:inline-block;padding:14px 28px;background:#004030;color:#fff;border-radius:10px;text-decoration:none;font-weight:700;">${t(`${ns}.button`)}</a></p>
        <p style="font-size:13px;color:rgba(0,64,48,0.6);line-height:1.6;">${t(`${ns}.ignore`)}</p>
        <p style="font-size:12px;color:rgba(0,64,48,0.4);">${t("footer")}</p>
      </div>`;
}

/** The link a new account opens to prove the address is theirs. It works once, for 24 hours. */
export async function sendEmailVerificationEmail(email: string, verifyUrl: string): Promise<void> {
  const t = emailTranslator(await localeOfEmail(email));
  await send({
    from: emailFrom(),
    to: email,
    subject: t("verify.subject"),
    html: simpleCard(t, "verify", verifyUrl),
  });
}

/**
 * Sent to the owner of an address when someone signs up with it again. Sign-up answers the same way for a new and a
 * taken address (so it cannot be used to find out who is registered), and this is how the owner learns of it.
 */
export async function sendAlreadyRegisteredEmail(email: string, signInUrl: string): Promise<void> {
  const t = emailTranslator(await localeOfEmail(email));
  await send({
    from: emailFrom(),
    to: email,
    subject: t("alreadyRegistered.subject"),
    html: simpleCard(t, "alreadyRegistered", signInUrl),
  });
}

/** The link a worker opens to confirm a withdrawal request. It works for 30 minutes. */
export async function sendWithdrawalConfirmationEmail(
  email: string,
  confirmUrl: string,
  details: { coins: number; paymentSystem: string },
): Promise<void> {
  const locale = await localeOfEmail(email);
  const t = emailTranslator(locale);
  await send({
    from: emailFrom(),
    to: email,
    subject: t("withdrawal.subject"),
    html: `
      <div style="font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:480px;margin:0 auto;padding:32px;color:#004030;">
        <h1 style="font-size:22px;margin:0 0 12px;">${t("withdrawal.title")}</h1>
        <p style="font-size:15px;line-height:1.6;">
          ${t("withdrawal.body", { amount: `<b>${t("withdrawal.coins", { coins: details.coins })}</b>`, system: payoutMethodIn(locale, details.paymentSystem) })}
        </p>
        <p><a href="${confirmUrl}" style="display:inline-block;padding:14px 28px;background:#004030;color:#fff;border-radius:10px;text-decoration:none;font-weight:700;">${t("withdrawal.button")}</a></p>
        <p style="font-size:13px;color:rgba(0,64,48,0.6);line-height:1.6;">
          ${t("withdrawal.ignore")}
        </p>
      </div>`,
  });
}

/**
 * Sends an already-built email. Used by the outbox, so `idempotencyKey` goes to
 * Resend, which then ignores a repeat of the same key within 24 hours.
 * `sender` names who it is from; the address is looked up when the email is sent, not when it was queued.
 */
export async function sendRawEmail(
  { sender, ...mail }: { to: string; subject: string; html: string; sender?: "support" },
  idempotencyKey?: string,
): Promise<void> {
  await send(
    { from: sender === "support" ? supportEmailFrom() : emailFrom(), ...mail },
    idempotencyKey ? { idempotencyKey } : undefined,
  );
}
