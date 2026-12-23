// Envoi des e-mails.
// 1) BREVO_API_KEY : API HTTP de Brevo (recommandé sur Render, gratuit jusqu'à 300 e-mails/jour).
// 2) SMTP_HOST / SMTP_USER / SMTP_PASS : n'importe quel serveur SMTP (Gmail, Zoho, OVH...).
// Sans configuration, les e-mails sont seulement affichés dans la console
// (les messages restent visibles dans le dashboard).

const FROM_NAME = process.env.MAIL_FROM_NAME || 'Miabé Colis';

function fromEmail() {
  return process.env.MAIL_FROM || process.env.SMTP_USER || '';
}

function teamEmail() {
  return process.env.MAIL_TO || fromEmail();
}

function provider() {
  if (process.env.BREVO_API_KEY) return 'brevo';
  if (process.env.SMTP_HOST && process.env.SMTP_USER) return 'smtp';
  return 'none';
}

let transporter = null;
function smtp() {
  if (!transporter) {
    const nodemailer = require('nodemailer');
    const port = Number(process.env.SMTP_PORT || 465);
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  return transporter;
}

async function send({ to, subject, html, text, replyTo }) {
  const p = provider();
  if (p === 'brevo') {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': process.env.BREVO_API_KEY,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        sender: { name: FROM_NAME, email: fromEmail() },
        to: [{ email: to }],
        subject,
        htmlContent: html,
        textContent: text,
        ...(replyTo ? { replyTo: { email: replyTo } } : {}),
      }),
    });
    if (!res.ok) throw new Error(`Brevo ${res.status} : ${await res.text()}`);
    return { provider: p };
  }
  if (p === 'smtp') {
    await smtp().sendMail({ from: `"${FROM_NAME}" <${fromEmail()}>`, to, subject, html, text, replyTo });
    return { provider: p };
  }
  console.log(`[e-mail non configuré] À : ${to} | Sujet : ${subject}\n${text}`);
  return { provider: p };
}

module.exports = { send, provider, teamEmail, fromEmail };
