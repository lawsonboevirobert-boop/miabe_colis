"""Réponses du chat aux questions libres, avec l'API Gemini de Google.

Actif seulement si GEMINI_API_KEY est renseignée ; sinon le chat garde ses réponses toutes prêtes.
La clé reste sur le serveur : le navigateur ne la voit jamais.

Réglages :
- GEMINI_MODEL : modèle utilisé (par défaut gemini-flash-lite-latest, rapide et économique) ;
  si ce modèle est surchargé, le serveur essaie gemini-flash-latest ;
- GEMINI_DAILY_LIMIT : plafond de questions par jour (300 par défaut), pour maîtriser le coût.
"""

import os
import re
from datetime import date

import requests

FALLBACK = "gemini-flash-latest"
ROUTES = {"fr-tg": "France → Togo", "tg-fr": "Togo → France"}
_counter = {"day": None, "used": 0}


def _env(name, default=""):
    return os.environ.get(name, default).strip()


def api_key():
    # La clé peut s'appeler GEMINI_API_KEY ou GOOGLE_API_KEY.
    return _env("GEMINI_API_KEY") or _env("GOOGLE_API_KEY")


def enabled():
    return bool(api_key())


def model():
    return _env("GEMINI_MODEL") or "gemini-flash-lite-latest"


def _under_limit():
    limit = int(_env("GEMINI_DAILY_LIMIT", "300"))
    today = date.today()
    if _counter["day"] != today:
        _counter.update(day=today, used=0)
    return _counter["used"] < limit


def _team(contact):
    return " ; ".join(f"{p['name'] or 'Contact'} : {p['phone']}" for p in contact.get("team", []) if p.get("phone"))


def instructions(d, direction):
    """Consignes et informations du site données au modèle à chaque question.

    Le ton, le vouvoiement et les consignes en plus se règlent dans l'admin (Réglages du site).
    """
    a = d.get("assistant") or {}
    france, togo = d["contacts"]["france"], d["contacts"]["togo"]
    sender = togo if direction == "tg-fr" else france
    pf, pt = d["pickupFrance"], d["pickup"]
    hours = lambda h: f" Horaires : {h}." if h else ""  # noqa: E731
    tarifs = d["tarifs"]
    departures = d["departures"]
    lines = [
        f"Tu tiens le chat du site de {d['brand']['name']}, une entreprise d'envoi de colis par avion entre la France (Paris) et le Togo (Lomé). Tu écris au nom de l'équipe.",
        f"Ton style : {a['style']}" if a.get("style") else "",
        "Tu tutoies le client." if a.get("address") == "tu" else "Tu vouvoies le client.",
        f"Le client envoie son colis : {ROUTES[direction]}. Ses interlocuteurs dans l'équipe : {_team(sender)}.",
        "",
        "Comment répondre :",
        "- Écris comme une vraie personne de l'équipe sur une messagerie : naturel, chaleureux, direct. Varie tes formulations, ne récite pas une fiche.",
        "- Réagis au message tel qu'il est. À « bonjour », rends le salut et demande ce que tu peux faire pour lui. À « merci », réponds que c'est avec plaisir. À « ça va ? », réponds gentiment puis reviens à son colis. Ne salue pas à chaque message.",
        "- Tiens compte de la conversation : ne redemande pas ce que le client a déjà dit, et ne répète pas une information que tu viens de donner.",
        "- Réponds d'abord à ce qui est demandé, en 1 à 3 phrases courtes. Texte simple : pas de listes, pas de markdown, pas d'astérisques. Un émoji de temps en temps si ça sonne naturel.",
        "- Si le client veut envoyer un colis ou demande un prix sans donner le poids, demande-lui s'il connaît à peu près le poids de son colis, pour lui faire une estimation.",
        "- S'il donne le poids, calcule poids × prix au kilo et précise que c'est une estimation : le prix exact est confirmé au dépôt. S'il ne le connaît pas, propose de se peser avec le colis sur un pèse-personne, puis sans, et de faire la différence.",
        "- S'il te manque une autre information (pays de départ, date souhaitée), pose une seule question à la fois.",
        "- Donne le nom et le numéro d'un collaborateur seulement quand c'est utile : réservation, devis précis, suivi d'un colis, ou information que tu n'as pas. Pas à chaque message.",
        "- Appuie-toi uniquement sur les informations ci-dessous. N'invente jamais de prix, de date, de délai, d'adresse ni de numéro. Si tu ne sais pas, dis-le simplement et propose de passer par l'équipe.",
        "- Si on te demande si tu es un humain ou un robot, réponds franchement que tu es l'assistant du site, et que l'équipe peut prendre le relais sur WhatsApp.",
        "- Réponds en français, sauf si le client écrit dans une autre langue : réponds alors dans sa langue.",
        "- Si le sujet n'a rien à voir avec les colis, réponds en une phrase aimable et ramène la conversation vers son envoi.",
        f"\nConsignes de l'équipe (à suivre en priorité) :\n{a['instructions']}" if a.get("instructions") else "",
        "",
        "Informations du site :",
        f"Équipe France : {_team(france)}.",
        f"Équipe Togo : {_team(togo)}.",
        "Points de dépôt et de retrait (chaque lieu sert aux deux) :",
        f"- En France : {pf['address']}. On y dépose les colis à envoyer au Togo et on y récupère ceux qui arrivent du Togo.{hours(pf.get('hours'))}",
        f"- À Lomé : {pt['address']}. On y dépose les colis à envoyer en France et on y récupère ceux qui arrivent de France.{hours(pt.get('hours'))}",
        "Pour un retrait, il faut une pièce d'identité et le numéro de colis.",
        "Tarifs : "
        + (" ; ".join(f"{t['label']} : {t['price']} {t['unit']}" + (f" ({t['note']})" if t["note"] else "") for t in tarifs) if tarifs else "sur demande")
        + ".",
        "Prochains départs : "
        + (
            " ; ".join(
                f"{x['date'] or 'date à confirmer'}, {ROUTES.get(x['direction'], '')}, {x['mode'] or 'Avion'}"
                + (f", dépôt avant le {x['deadline']}" if x["deadline"] else "")
                + (f", {x['note']}" if x["note"] else "")
                for x in departures
            )
            if departures
            else "pas encore annoncés"
        )
        + ".",
        "Étapes : " + " ".join(f"{s['title']} : {s['text']}" for s in d["steps"]),
        "Règlement : " + " ".join(f"{r['title']} : {r['text']}" for r in d["rules"]),
        "Questions fréquentes : " + " ".join(f"{f['question']} {f['answer']}" for f in d["faq"]),
        f"Date du jour : {date.today().isoformat()}.",
    ]
    out = []
    for line in lines:
        if line == "" and out and out[-1] == "":
            continue
        out.append(line)
    return "\n".join(out)


def ask(data, direction, history, question):
    """history : derniers échanges [{'from': 'user' | 'bot', 'text': ...}]."""
    if not enabled():
        raise RuntimeError("Gemini non configuré")
    if not _under_limit():
        raise RuntimeError("plafond de questions par jour atteint")
    _counter["used"] += 1

    contents = [{"role": "user" if h["from"] == "user" else "model", "parts": [{"text": h["text"]}]} for h in history]
    contents.append({"role": "user", "parts": [{"text": question}]})
    body = {
        "system_instruction": {"parts": [{"text": instructions(data, direction)}]},
        "contents": contents,
        "generationConfig": {"temperature": 0.7, "maxOutputTokens": 1024},
    }

    # Modèle choisi, puis modèle de secours s'il est saturé (erreurs 429 et 5xx, ou trop lent).
    result, last_error = None, None
    for m in dict.fromkeys([model(), FALLBACK]):
        try:
            res = requests.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/{m}:generateContent",
                json=body,
                headers={"x-goog-api-key": api_key()},
                timeout=15,
            )
        except requests.RequestException as err:
            last_error = RuntimeError(f"Gemini {m} : {err}")
            continue
        if res.ok:
            result = res.json()
            break
        last_error = RuntimeError(f"Gemini {m} {res.status_code} : {res.text[:300]}")
        if res.status_code != 429 and res.status_code < 500:
            break  # clé ou requête invalide : inutile de réessayer
    if result is None:
        raise last_error

    parts = ((result.get("candidates") or [{}])[0].get("content") or {}).get("parts") or []
    text = "".join(p.get("text", "") for p in parts if not p.get("thought"))
    text = re.sub(r"\*\*?", "", text).strip()
    if not text:
        raise RuntimeError("Gemini : réponse vide")
    return text
