"""Données du site envoyées au site Vue (GET /api/site), au même format que l'ancien serveur."""

from django.db.models import Q
from django.utils import timezone

from .models import Agency, Departure, Faq, Review, Rule, SiteSettings, Step, Tarif
from .services import gemini


def _iso(d):
    return d.isoformat() if d else ""


def _contact(agency, label):
    team = [{"name": c.name, "phone": c.phone} for c in agency.team.all()] if agency else []
    data = {"label": label, "address": agency.address if agency else "", "hours": agency.hours if agency else "", "team": team}
    # Champs name/phone et name2/phone2 gardés pour l'affichage des deux premiers collaborateurs.
    for i, p in enumerate(team[:2]):
        suffix = "2" if i else ""
        data["name" + suffix] = p["name"]
        data["phone" + suffix] = p["phone"]
    return data


def _pickup(agency):
    if not agency:
        return {"title": "", "address": "", "mapQuery": "", "hours": "", "details": ""}
    return {
        "title": agency.title,
        "address": agency.address,
        "mapQuery": agency.map_query or agency.address,
        "hours": agency.hours,
        "details": agency.details,
    }


def public_data():
    s = SiteSettings.load()
    agencies = {a.country: a for a in Agency.objects.all()}
    france, togo = agencies.get("france"), agencies.get("togo")
    today = timezone.localdate()
    approved = list(Review.objects.filter(approved=True))
    return {
        "brand": {"name": s.brand_name, "slogan": s.slogan, "email": s.email},
        "contacts": {"france": _contact(france, "France"), "togo": _contact(togo, "Togo")},
        "social": {"instagram": s.instagram, "tiktok": s.tiktok},
        "pickup": _pickup(togo),
        "pickupFrance": _pickup(france),
        "video": {"title": s.video_title, "url": s.video_url, "caption": s.video_caption},
        "assistant": {
            "name": s.assistant_name,
            "subtitle": s.assistant_subtitle,
            "welcome": s.assistant_welcome,
            "address": s.assistant_address,
            "style": s.assistant_style,
            "instructions": s.assistant_instructions,
            "unknown": s.assistant_unknown,
        },
        "tarifs": [{"label": t.label, "price": t.price, "unit": t.unit, "note": t.note} for t in Tarif.objects.all()],
        "steps": [{"title": x.title, "text": x.text} for x in Step.objects.all()],
        "rules": [{"title": x.title, "text": x.text} for x in Rule.objects.all()],
        "faq": [{"question": f.question, "keywords": f.keywords, "answer": f.answer} for f in Faq.objects.all()],
        "departures": [
            {"date": _iso(x.date), "direction": x.direction, "mode": x.mode, "deadline": _iso(x.deadline), "note": x.note}
            for x in Departure.objects.filter(Q(date__isnull=True) | Q(date__gte=today))
        ],
        "reviews": [{"name": r.name, "rating": r.rating, "text": r.text, "date": r.created.isoformat()} for r in approved],
        "rating": {
            "average": round(sum(r.rating for r in approved) / len(approved), 1) if approved else 0,
            "count": len(approved),
        },
        "smartChat": gemini.enabled(),
    }
