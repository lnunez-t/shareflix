import nodemailer from "nodemailer";
import { authConfig, env, frontendUrl, isProd } from "../config.js";

const transporter = env.SMTP_HOST
  ? nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT ?? 587,
      secure: env.SMTP_PORT === 465,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
    })
  : null;

if (!transporter && isProd) {
  throw new Error("SMTP_HOST est obligatoire en production");
}

/** Dernier e-mail envoyé quand aucun SMTP n'est configuré (dev / tests uniquement). */
export const devOutbox: { to: string; subject: string; text: string }[] = [];

async function send(to: string, subject: string, text: string, html: string) {
  if (!transporter) {
    devOutbox.push({ to, subject, text });
    if (devOutbox.length > 50) devOutbox.shift();
    if (env.NODE_ENV === "development") {
      console.log(`\n📧 [DEV] E-mail pour ${to} — ${subject}\n${text}\n`);
    }
    return;
  }
  await transporter.sendMail({ from: env.MAIL_FROM, to, subject, text, html });
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

export async function sendPasswordResetEmail(to: string, name: string, token: string) {
  const url = `${frontendUrl}/reset-password?token=${encodeURIComponent(token)}`;
  const minutes = Math.round(authConfig.resetTokenTtlSeconds / 60);
  const text = [
    `Bonjour ${name},`,
    "",
    "Tu as demandé à réinitialiser ton mot de passe ShareFlix.",
    `Ce lien est valable ${minutes} minutes et ne peut servir qu'une fois :`,
    url,
    "",
    "Si tu n'es pas à l'origine de cette demande, ignore cet e-mail : ton mot de passe reste inchangé.",
  ].join("\n");
  const html = `
    <p>Bonjour ${escapeHtml(name)},</p>
    <p>Tu as demandé à réinitialiser ton mot de passe ShareFlix.</p>
    <p><a href="${escapeHtml(url)}">Réinitialiser mon mot de passe</a></p>
    <p>Ce lien est valable ${minutes} minutes et ne peut servir qu'une fois.</p>
    <p>Si tu n'es pas à l'origine de cette demande, ignore cet e-mail : ton mot de passe reste inchangé.</p>`;
  await send(to, "Réinitialisation de ton mot de passe ShareFlix", text, html);
}

export async function sendPasswordChangedEmail(to: string, name: string) {
  const text = [
    `Bonjour ${name},`,
    "",
    "Le mot de passe de ton compte ShareFlix vient d'être modifié, et toutes tes sessions ont été déconnectées.",
    "Si ce n'était pas toi, réinitialise-le immédiatement depuis la page « Mot de passe oublié ».",
  ].join("\n");
  const html = `
    <p>Bonjour ${escapeHtml(name)},</p>
    <p>Le mot de passe de ton compte ShareFlix vient d'être modifié, et toutes tes sessions ont été déconnectées.</p>
    <p>Si ce n'était pas toi, réinitialise-le immédiatement depuis la page « Mot de passe oublié ».</p>`;
  await send(to, "Ton mot de passe ShareFlix a été modifié", text, html);
}

export async function sendAccountDeletedEmail(to: string, name: string) {
  const text = [
    `Bonjour ${name},`,
    "",
    "Ton compte ShareFlix et toutes les données qui y étaient rattachées viennent d'être supprimés.",
    "Si ce n'était pas toi, réponds à cet e-mail au plus vite.",
  ].join("\n");
  const html = `
    <p>Bonjour ${escapeHtml(name)},</p>
    <p>Ton compte ShareFlix et toutes les données qui y étaient rattachées viennent d'être supprimés.</p>
    <p>Si ce n'était pas toi, réponds à cet e-mail au plus vite.</p>`;
  await send(to, "Ton compte ShareFlix a été supprimé", text, html);
}

export async function sendVerifyEmail(to: string, name: string, token: string) {
  const url = `${frontendUrl}/verify-email?token=${encodeURIComponent(token)}`;
  const hours = Math.round(authConfig.verifyEmailTokenTtlSeconds / 3600);
  const text = [
    `Bonjour ${name},`,
    "",
    "Bienvenue sur ShareFlix ! Confirme ton adresse e-mail en ouvrant ce lien :",
    url,
    "",
    `Il est valable ${hours} heures. Si tu n'as pas créé de compte, ignore cet e-mail.`,
  ].join("\n");
  const html = `
    <p>Bonjour ${escapeHtml(name)},</p>
    <p>Bienvenue sur ShareFlix ! Confirme ton adresse e-mail :</p>
    <p><a href="${escapeHtml(url)}">Confirmer mon adresse</a></p>
    <p>Ce lien est valable ${hours} heures. Si tu n'as pas créé de compte, ignore cet e-mail.</p>`;
  await send(to, "Confirme ton adresse e-mail ShareFlix", text, html);
}
