"""Envoi des SMS du chat, avec l'API SMS de Brevo (même clé que les e-mails).

Les SMS partent seulement si BREVO_API_KEY et SMS_SENDER sont renseignés.
Sinon, leur texte est affiché dans les logs.

Protections contre les abus (chaque SMS est payant) :
- les SMS ne partent que vers la France (+33) et le Togo (+228) ;
- SMS_DAILY_LIMIT fixe un plafond de SMS par jour (50 par défaut).
"""

import logging
import os
import re
import unicodedata
from datetime import date

import requests

log = logging.getLogger("colis.sms")

ALLOWED_PREFIXES = ("33", "228")
_counter = {"day": None, "sent": 0}


def _env(name, default=""):
    return os.environ.get(name, default).strip()


def enabled():
    return bool(_env("BREVO_API_KEY") and _env("SMS_SENDER"))


def normalize(phone, direction=None):
    """Numéro au format international sans « + » (ex : 33629521529).

    Un numéro local est complété avec l'indicatif du pays de départ.
    """
    n = re.sub(r"[^\d+]", "", str(phone or ""))
    if n.startswith("+"):
        n = n[1:]
    elif n.startswith("00"):
        n = n[2:]
    elif re.fullmatch(r"0[67]\d{8}", n):
        n = "33" + n[1:]
    elif re.fullmatch(r"[79]\d{7}", n):
        n = "228" + n
    elif direction == "tg-fr" and re.fullmatch(r"\d{8}", n):
        n = "228" + n
    return n if re.fullmatch(r"\d{8,15}", n) else None


def plain(text):
    """Sans accents : le SMS reste en alphabet standard (160 caractères par SMS)."""
    text = unicodedata.normalize("NFD", str(text))
    text = "".join(c for c in text if unicodedata.category(c) != "Mn")
    return text.replace("’", "'").replace("‘", "'").replace("→", ">").replace("⇄", ">")


def _under_limit():
    limit = int(_env("SMS_DAILY_LIMIT", "50"))
    today = date.today()
    if _counter["day"] != today:
        _counter.update(day=today, sent=0)
    return _counter["sent"] < limit


def send(to, text, direction=None):
    """Renvoie True si le SMS est parti."""
    number = normalize(to, direction)
    if not number or not number.startswith(ALLOWED_PREFIXES):
        log.warning("numéro refusé : %s", to)
        return False
    content = plain(text)
    if not enabled():
        log.info("[sms non configuré] À : +%s\n%s", number, content)
        return False
    if not _under_limit():
        log.warning("plafond de SMS par jour atteint, SMS non envoyé à +%s", number)
        return False
    _counter["sent"] += 1
    res = requests.post(
        "https://api.brevo.com/v3/transactionalSMS/send",
        json={"sender": _env("SMS_SENDER"), "recipient": number, "content": content, "type": "transactional", "tag": "chatbot"},
        headers={"api-key": _env("BREVO_API_KEY"), "accept": "application/json"},
        timeout=15,
    )
    if not res.ok:
        raise RuntimeError(f"Brevo SMS {res.status_code} : {res.text[:300]}")
    return True
