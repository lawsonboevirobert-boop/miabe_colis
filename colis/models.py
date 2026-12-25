"""Contenu du site, modifiable dans l'admin Django."""

from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils import timezone

DIRECTIONS = [("fr-tg", "France → Togo"), ("tg-fr", "Togo → France")]


class Ordered(models.Model):
    order = models.PositiveIntegerField("ordre", default=0, help_text="Les plus petits numéros s'affichent en premier.")

    class Meta:
        abstract = True
        ordering = ["order"]


class SiteSettings(models.Model):
    """Réglages généraux : une seule fiche pour tout le site."""

    ADDRESS = [("vous", "Vouvoiement"), ("tu", "Tutoiement")]

    brand_name = models.CharField("nom du site", max_length=80, default="Miabé Colis")
    slogan = models.CharField("titre principal (accueil)", max_length=200, blank=True)
    email = models.EmailField("e-mail affiché sur le site", blank=True)
    instagram = models.URLField("lien Instagram", blank=True, help_text="Laissez vide pour masquer le bouton.")
    tiktok = models.URLField("lien TikTok", blank=True, help_text="Laissez vide pour masquer le bouton.")
    video_title = models.CharField("titre de la vidéo", max_length=120, blank=True)
    video_url = models.CharField(
        "lien de la vidéo", max_length=300, blank=True, help_text="YouTube, TikTok, Instagram (reel) ou fichier .mp4 (ex : /media/agence.mp4)."
    )
    video_caption = models.TextField("texte sous la vidéo", blank=True)
    assistant_name = models.CharField("nom affiché en haut du chat", max_length=80, blank=True)
    assistant_subtitle = models.CharField("sous-titre du chat", max_length=120, blank=True)
    assistant_welcome = models.TextField("message d'accueil du chat", blank=True)
    assistant_address = models.CharField("vouvoyer ou tutoyer le client", max_length=4, choices=ADDRESS, default="vous")
    assistant_style = models.TextField(
        "ton et style", blank=True, help_text="Écrivez-le comme vous l'expliqueriez à quelqu'un qui rejoint l'équipe."
    )
    assistant_instructions = models.TextField(
        "consignes en plus", blank=True, help_text="Ex : délais habituels, promotion en cours, ce qu'il ne faut pas dire."
    )
    assistant_unknown = models.TextField(
        "réponse quand le chat ne sait pas", blank=True, help_text="{contact} est remplacé par les collaborateurs du pays de départ du client."
    )

    class Meta:
        verbose_name = "réglages du site"
        verbose_name_plural = "réglages du site"

    def __str__(self):
        return "Réglages du site"

    @classmethod
    def load(cls):
        return cls.objects.first() or cls()


class Agency(models.Model):
    """Lieu de dépôt et de retrait, avec l'équipe du pays."""

    COUNTRIES = [("france", "France"), ("togo", "Togo")]

    country = models.CharField("pays", max_length=10, choices=COUNTRIES, unique=True)
    title = models.CharField("nom du lieu", max_length=120)
    address = models.CharField("adresse", max_length=200)
    map_query = models.CharField(
        "position sur la carte",
        max_length=200,
        blank=True,
        help_text="Adresse précise ou coordonnées GPS (ex : 6.1319, 1.2228). Dans Google Maps, un clic droit sur le lieu donne ses coordonnées.",
    )
    hours = models.CharField("horaires", max_length=200, blank=True)
    details = models.TextField("informations utiles", blank=True)

    class Meta:
        verbose_name = "lieu de dépôt et de retrait"
        verbose_name_plural = "lieux de dépôt et de retrait"
        ordering = ["country"]

    def __str__(self):
        return f"{self.get_country_display()} : {self.title}"


class Collaborator(Ordered):
    agency = models.ForeignKey(Agency, on_delete=models.CASCADE, related_name="team", verbose_name="lieu")
    name = models.CharField("nom", max_length=80, blank=True)
    phone = models.CharField("téléphone / WhatsApp", max_length=40, help_text="Format international, ex : +33 6 12 34 56 78")

    class Meta(Ordered.Meta):
        verbose_name = "collaborateur"
        verbose_name_plural = "équipe (reçoit un SMS à chaque message d'un client qui envoie depuis ce pays)"

    def __str__(self):
        return f"{self.name} ({self.phone})" if self.name else self.phone


class Tarif(Ordered):
    label = models.CharField("intitulé", max_length=120)
    price = models.CharField("prix", max_length=40, help_text="Ex : 10 €")
    unit = models.CharField("unité", max_length=40, blank=True, help_text="Ex : par kg. Le chat calcule ses estimations avec le tarif « par kg ».")
    note = models.CharField("précision", max_length=200, blank=True)

    class Meta(Ordered.Meta):
        verbose_name = "tarif"

    def __str__(self):
        return f"{self.label} : {self.price} {self.unit}".strip()


class Departure(models.Model):
    MODES = [("Avion", "Avion"), ("Bateau", "Bateau")]

    date = models.DateField("date de départ", null=True, blank=True)
    direction = models.CharField("trajet", max_length=5, choices=DIRECTIONS, default="fr-tg")
    mode = models.CharField("mode", max_length=10, choices=MODES, default="Avion")
    deadline = models.DateField("date limite de dépôt", null=True, blank=True)
    note = models.CharField("note", max_length=200, blank=True, help_text="Ex : places limitées")

    class Meta:
        verbose_name = "départ"
        ordering = ["date"]

    def __str__(self):
        return f"{self.date or 'date à confirmer'} - {self.get_direction_display()}"


class Step(Ordered):
    title = models.CharField("titre", max_length=120)
    text = models.TextField("texte")

    class Meta(Ordered.Meta):
        verbose_name = "étape"

    def __str__(self):
        return self.title


class Rule(Ordered):
    title = models.CharField("titre", max_length=120)
    text = models.TextField("texte")

    class Meta(Ordered.Meta):
        verbose_name = "article du règlement"
        verbose_name_plural = "règlement"

    def __str__(self):
        return self.title


class Faq(Ordered):
    question = models.CharField("question", max_length=200)
    keywords = models.CharField(
        "mots-clés", max_length=400, blank=True, help_text="Séparés par des virgules. Le chat répond quand la question du client en contient un."
    )
    answer = models.TextField("réponse du chat")

    class Meta(Ordered.Meta):
        verbose_name = "question fréquente"
        verbose_name_plural = "questions fréquentes (chat)"

    def __str__(self):
        return self.question


class Review(models.Model):
    name = models.CharField("prénom", max_length=60)
    rating = models.PositiveSmallIntegerField("note", validators=[MinValueValidator(1), MaxValueValidator(5)])
    text = models.TextField("commentaire")
    created = models.DateTimeField("date", default=timezone.now)
    approved = models.BooleanField("publié", default=False)

    class Meta:
        verbose_name = "avis client"
        verbose_name_plural = "avis clients"
        ordering = ["-created"]

    def __str__(self):
        return f"{self.name} ({self.rating}/5)"


class Message(models.Model):
    name = models.CharField("nom", max_length=100)
    email = models.CharField("e-mail", max_length=200, blank=True)
    phone = models.CharField("téléphone", max_length=40, blank=True)
    direction = models.CharField("trajet", max_length=5, choices=DIRECTIONS, default="fr-tg")
    message = models.TextField("message")
    created = models.DateTimeField("date", default=timezone.now)
    emailed = models.BooleanField("e-mail de confirmation envoyé", default=False)
    texted = models.BooleanField("SMS de confirmation envoyé", default=False)

    class Meta:
        verbose_name = "message de client"
        verbose_name_plural = "messages des clients"
        ordering = ["-created"]

    def __str__(self):
        return f"{self.name} - {self.created:%d/%m/%Y %H:%M}"
