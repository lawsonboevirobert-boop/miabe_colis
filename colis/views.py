"""API publique du site : données, messages du chat (e-mail + SMS), avis et réponses Gemini."""

import json
import logging
import re
from functools import wraps
from html import escape

from django.core.cache import cache
from django.http import HttpResponseNotFound, JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_GET, require_POST

from .models import DIRECTIONS, Message, Review
from .public import public_data
from .services import gemini, mailer, sms

log = logging.getLogger("colis")
ROUTES = dict(DIRECTIONS)
EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


def clean(value, max_len=2000):
    return str(value if value is not None else "").strip()[:max_len]


def body_of(request):
    try:
        data = json.loads(request.body or b"{}")
    except (ValueError, UnicodeDecodeError):
        return {}
    return data if isinstance(data, dict) else {}


def client_ip(request):
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR", "")
    return forwarded.split(",")[0].strip() if forwarded else request.META.get("REMOTE_ADDR", "")


def rate_limit(name, limit, seconds, message):
    """Limite le nombre de requêtes par adresse IP (protection contre les abus)."""

    def decorator(view):
        @wraps(view)
        def wrapped(request, *args, **kwargs):
            key = f"rl:{name}:{client_ip(request)}"
            cache.add(key, 0, seconds)
            try:
                count = cache.incr(key)
            except ValueError:
                cache.set(key, 1, seconds)
                count = 1
            if count > limit:
                return JsonResponse({"error": message}, status=429)
            return view(request, *args, **kwargs)

        return wrapped

    return decorator


def who(team):
    return " ou à ".join(f"{p['name'] + ' au ' if p['name'] else ''}{p['phone']}" for p in team)


@require_GET
def site(request):
    return JsonResponse(public_data())


@csrf_exempt
@require_POST
@rate_limit("form", 8, 15 * 60, "Trop de demandes, réessayez dans quelques minutes.")
def contact(request):
    """Message envoyé depuis le chat : enregistré, puis transmis par e-mail et par SMS
    aux collaborateurs du pays de départ. Le client reçoit une confirmation
    (par e-mail et/ou SMS) avec le nom et le numéro de son interlocuteur."""
    body = body_of(request)
    if body.get("website"):  # champ piège anti-robots
        return JsonResponse({"ok": True})
    msg = Message(
        name=clean(body.get("name"), 100),
        email=clean(body.get("email"), 200).lower(),
        phone=clean(body.get("phone"), 40),
        direction=body.get("direction") if body.get("direction") in ROUTES else "fr-tg",
        message=clean(body.get("message"), 3000),
    )
    has_email = bool(EMAIL_RE.match(msg.email))
    has_phone = bool(sms.normalize(msg.phone, msg.direction))
    if not msg.name or (not has_email and not has_phone) or len(msg.message) < 3 or (msg.email and not has_email):
        return JsonResponse({"error": "Merci d'indiquer votre nom, votre message et un e-mail ou un numéro de téléphone valide."}, status=400)

    d = public_data()
    brand = d["brand"]["name"]
    team = d["contacts"]["togo" if msg.direction == "tg-fr" else "france"]["team"]
    route = ROUTES[msg.direction]

    # 1) E-mail à l'équipe, puis accusé de réception au client.
    try:
        if to := mailer.team_email():
            mailer.send(
                to,
                f"Nouveau message ({route}) - {msg.name}",
                f"Nom : {msg.name}\nE-mail : {msg.email or '-'}\nTéléphone : {msg.phone or '-'}\nTrajet : {route}\n\n{msg.message}",
                f"<h2>Nouveau message depuis le site</h2><p><b>Nom :</b> {escape(msg.name)}<br><b>E-mail :</b> {escape(msg.email or '-')}"
                f"<br><b>Téléphone :</b> {escape(msg.phone or '-')}<br><b>Trajet :</b> {escape(route)}</p>"
                f'<p style="white-space:pre-wrap">{escape(msg.message)}</p>',
                reply_to=msg.email if has_email else None,
            )
        if has_email:
            mailer.send(
                msg.email,
                f"{brand} - nous avons bien reçu votre message",
                f"Bonjour {msg.name},\n\nMerci pour votre message, nous vous répondons au plus vite.\n\n"
                f"Pour un envoi {route}, vous pouvez aussi écrire à {who(team)} (appel, SMS ou WhatsApp).\n\n"
                f"Votre message :\n{msg.message}\n\nL'équipe {brand}",
                f"<p>Bonjour {escape(msg.name)},</p><p>Merci pour votre message, nous vous répondons au plus vite.</p>"
                f"<p>Pour un envoi <b>{escape(route)}</b>, vous pouvez aussi écrire à <b>{escape(who(team))}</b> (appel, SMS ou WhatsApp).</p>"
                f'<p style="color:#555">Votre message :<br><span style="white-space:pre-wrap">{escape(msg.message)}</span></p>'
                f"<p>L'équipe {escape(brand)}</p>",
            )
            msg.emailed = mailer.provider() != "none"
    except Exception as err:  # noqa: BLE001 - un e-mail raté ne doit pas bloquer le message
        log.error("échec de l'envoi de l'e-mail : %s", err)

    # 2) SMS aux collaborateurs du pays de départ.
    summary = msg.message if len(msg.message) <= 120 else msg.message[:117] + "..."
    for p in team:
        try:
            sms.send(
                p["phone"],
                f"{brand} - nouveau client ({route})\n{msg.name}{', tel ' + msg.phone if msg.phone else ''}{', ' + msg.email if msg.email else ''}\n{summary}",
            )
        except Exception as err:  # noqa: BLE001
            log.error("échec du SMS à %s : %s", p["phone"], err)

    # 3) SMS de confirmation au client, qui le guide vers son collaborateur.
    if has_phone:
        try:
            msg.texted = sms.send(
                msg.phone,
                f"{brand} : merci {msg.name}, votre demande est bien recue. Pour votre envoi {route}, ecrivez a {who(team)} (SMS ou WhatsApp).",
                direction=msg.direction,
            )
        except Exception as err:  # noqa: BLE001
            log.error("échec du SMS au client : %s", err)

    msg.save()
    return JsonResponse({"ok": True, "emailed": msg.emailed, "texted": msg.texted, "team": team})


@csrf_exempt
@require_POST
@rate_limit("chat", 20, 10 * 60, "Trop de questions, réessayez dans quelques minutes.")
def chat(request):
    """Question libre posée dans le chat : réponse de Gemini, à partir des informations du site."""
    if not gemini.enabled():
        return JsonResponse({"error": "Réponses automatiques non configurées."}, status=503)
    body = body_of(request)
    question = clean(body.get("question"), 500)
    if len(question) < 2:
        return JsonResponse({"error": "Question vide."}, status=400)
    direction = body.get("direction") if body.get("direction") in ROUTES else "fr-tg"
    history = body.get("history") if isinstance(body.get("history"), list) else []
    history = [
        {"from": "user" if isinstance(h, dict) and h.get("from") == "user" else "bot", "text": clean(h.get("text") if isinstance(h, dict) else "", 1000)}
        for h in history[-6:]
    ]
    history = [h for h in history if h["text"]]
    try:
        answer = gemini.ask(public_data(), direction, history, question)
    except Exception as err:  # noqa: BLE001
        log.error("échec de la réponse Gemini : %s", err)
        return JsonResponse({"error": "Réponse indisponible pour le moment."}, status=502)
    return JsonResponse({"answer": answer})


@csrf_exempt
@require_POST
@rate_limit("form", 8, 15 * 60, "Trop de demandes, réessayez dans quelques minutes.")
def reviews(request):
    """Avis client : en attente de validation dans l'admin."""
    body = body_of(request)
    if body.get("website"):
        return JsonResponse({"ok": True})
    try:
        rating = round(float(body.get("rating") or 0))
    except (TypeError, ValueError):
        rating = 0
    name, text = clean(body.get("name"), 60), clean(body.get("text"), 1000)
    if not name or len(text) < 5 or not rating:
        return JsonResponse({"error": "Merci d'indiquer votre prénom, une note et un commentaire."}, status=400)
    Review.objects.create(name=name, rating=min(5, max(1, rating)), text=text)
    return JsonResponse({"ok": True})


def not_found(request, exception=None):
    if request.path.startswith("/api/"):
        return JsonResponse({"error": "Introuvable"}, status=404)
    return HttpResponseNotFound('<!doctype html><meta charset="utf-8"><title>Page introuvable</title><p>Page introuvable. <a href="/">Retour au site</a></p>')
