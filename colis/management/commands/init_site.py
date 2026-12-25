"""Remplit la base au premier démarrage.

Reprend les données de l'ancien serveur s'il en a laissé dans MongoDB (collection « site »),
sinon le contenu de départ de data/default-data.json. Ne fait rien si le site est déjà rempli.
"""

import json
import os
from datetime import date, datetime

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import connection, transaction
from django.utils import timezone

from colis.models import Agency, Collaborator, Departure, Faq, Message, Review, Rule, SiteSettings, Step, Tarif


def _date(value):
    try:
        return date.fromisoformat(str(value)[:10]) if value else None
    except ValueError:
        return None


def _datetime(value):
    try:
        dt = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except ValueError:
        return timezone.now()
    return dt if timezone.is_aware(dt) else timezone.make_aware(dt)


class Command(BaseCommand):
    help = "Remplit la base au premier démarrage (contenu de départ ou données de l'ancien serveur)."

    def handle(self, *args, **options):
        if not os.environ.get("MONGODB_URI", "").strip():
            raise CommandError("MONGODB_URI n'est pas renseignée : ajoutez l'adresse de MongoDB Atlas dans l'onglet Environment de Render.")
        if SiteSettings.objects.exists():
            self.stdout.write("[init_site] base déjà remplie, rien à faire.")
            return

        old = connection.database["site"].find_one({"_id": "main"})
        if old:
            self.stdout.write("[init_site] reprise des données de l'ancien serveur.")
            data = old
        else:
            self.stdout.write("[init_site] premier démarrage : contenu de départ.")
            with open(settings.BASE_DIR / "data" / "default-data.json", encoding="utf-8") as f:
                data = json.load(f)
        with transaction.atomic():
            self.load(data)
        self.stdout.write(self.style.SUCCESS("[init_site] site prêt."))

    def load(self, d):
        brand, social, video, a = d.get("brand", {}), d.get("social", {}), d.get("video", {}), d.get("assistant", {})
        SiteSettings.objects.create(
            brand_name=brand.get("name") or "Miabé Colis",
            slogan=brand.get("slogan", ""),
            email=brand.get("email", ""),
            instagram=social.get("instagram", ""),
            tiktok=social.get("tiktok", ""),
            video_title=video.get("title", ""),
            video_url=video.get("url", ""),
            video_caption=video.get("caption", ""),
            assistant_name=a.get("name", ""),
            assistant_subtitle=a.get("subtitle", ""),
            assistant_welcome=a.get("welcome", ""),
            assistant_address="tu" if a.get("address") == "tu" else "vous",
            assistant_style=a.get("style", ""),
            assistant_instructions=a.get("instructions", ""),
            assistant_unknown=a.get("unknown", ""),
        )

        contacts = d.get("contacts", {})
        for country, pickup_key in (("france", "pickupFrance"), ("togo", "pickup")):
            p, c = d.get(pickup_key, {}), contacts.get(country, {})
            agency = Agency.objects.create(
                country=country,
                title=p.get("title") or ("Point de dépôt et de retrait en France" if country == "france" else "Agence de Lomé"),
                address=p.get("address") or c.get("address", ""),
                map_query=p.get("mapQuery", ""),
                hours=p.get("hours") or c.get("hours", ""),
                details=p.get("details", ""),
            )
            for i, (name, phone) in enumerate([(c.get("name"), c.get("phone")), (c.get("name2"), c.get("phone2"))]):
                if phone:
                    Collaborator.objects.create(agency=agency, name=name or "", phone=phone, order=i)

        for i, t in enumerate(d.get("tarifs", [])):
            Tarif.objects.create(label=t.get("label", ""), price=t.get("price", ""), unit=t.get("unit", ""), note=t.get("note", ""), order=i)
        for x in d.get("departures", []):
            Departure.objects.create(
                date=_date(x.get("date")),
                direction=x.get("direction") if x.get("direction") in ("fr-tg", "tg-fr") else "fr-tg",
                mode=x.get("mode") or "Avion",
                deadline=_date(x.get("deadline")),
                note=x.get("note", ""),
            )
        for i, s in enumerate(d.get("steps", [])):
            Step.objects.create(title=s.get("title", ""), text=s.get("text", ""), order=i)
        for i, r in enumerate(d.get("rules", [])):
            Rule.objects.create(title=r.get("title", ""), text=r.get("text", ""), order=i)
        for i, f in enumerate(d.get("faq", [])):
            Faq.objects.create(question=f.get("question", ""), keywords=f.get("keywords", ""), answer=f.get("answer", ""), order=i)
        for r in d.get("reviews", []):
            Review.objects.create(
                name=r.get("name", "")[:60],
                rating=min(5, max(1, int(r.get("rating") or 5))),
                text=r.get("text", ""),
                created=_datetime(r.get("date")),
                approved=bool(r.get("approved")),
            )
        for m in d.get("messages", []):
            Message.objects.create(
                name=m.get("name", "")[:100],
                email=m.get("email", ""),
                phone=m.get("phone", ""),
                direction=m.get("direction") if m.get("direction") in ("fr-tg", "tg-fr") else "fr-tg",
                message=m.get("message", ""),
                created=_datetime(m.get("date")),
                emailed=bool(m.get("emailed")),
                texted=bool(m.get("texted")),
            )
