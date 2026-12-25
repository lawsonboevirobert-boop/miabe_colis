"""Envoi des e-mails.

1) BREVO_API_KEY : API HTTP de Brevo (recommandé sur Render, gratuit jusqu'à 300 e-mails/jour).
2) SMTP_HOST / SMTP_USER / SMTP_PASS : n'importe quel serveur SMTP (Gmail, Zoho, OVH...).
Sans configuration, les e-mails sont seulement affichés dans les logs
(les messages restent visibles dans l'admin).
"""

import logging
import os

import requests
from django.core.mail import EmailMultiAlternatives, get_connection

log = logging.getLogger("colis.email")


def _env(name, default=""):
    return os.environ.get(name, default).strip()


def from_email():
    return _env("MAIL_FROM") or _env("SMTP_USER")


def team_email():
    return _env("MAIL_TO") or from_email()


def provider():
    if _env("BREVO_API_KEY"):
        return "brevo"
    if _env("SMTP_HOST") and _env("SMTP_USER"):
        return "smtp"
    return "none"


def send(to, subject, text, html, reply_to=None):
    from_name = _env("MAIL_FROM_NAME", "Miabé Colis")
    p = provider()
    if p == "brevo":
        payload = {
            "sender": {"name": from_name, "email": from_email()},
            "to": [{"email": to}],
            "subject": subject,
            "htmlContent": html,
            "textContent": text,
        }
        if reply_to:
            payload["replyTo"] = {"email": reply_to}
        res = requests.post(
            "https://api.brevo.com/v3/smtp/email",
            json=payload,
            headers={"api-key": _env("BREVO_API_KEY"), "accept": "application/json"},
            timeout=15,
        )
        if not res.ok:
            raise RuntimeError(f"Brevo {res.status_code} : {res.text[:300]}")
        return p
    if p == "smtp":
        port = int(_env("SMTP_PORT", "465"))
        connection = get_connection(
            host=_env("SMTP_HOST"),
            port=port,
            username=_env("SMTP_USER"),
            password=_env("SMTP_PASS"),
            use_ssl=port == 465,
            use_tls=port == 587,
            timeout=15,
        )
        mail = EmailMultiAlternatives(
            subject, text, f'"{from_name}" <{from_email()}>', [to], reply_to=[reply_to] if reply_to else None, connection=connection
        )
        mail.attach_alternative(html, "text/html")
        mail.send()
        return p
    log.info("[e-mail non configuré] À : %s | Sujet : %s\n%s", to, subject, text)
    return p
