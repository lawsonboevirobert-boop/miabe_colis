"""Administration du site (/admin) : tout le contenu se modifie ici."""

from django.contrib import admin, messages
from django.shortcuts import redirect
from django.urls import reverse
from django.utils.html import format_html, format_html_join

from .models import Agency, Collaborator, Departure, Faq, Message, Review, Rule, SiteSettings, Step, Tarif
from .services import gemini, mailer, sms


@admin.register(SiteSettings)
class SiteSettingsAdmin(admin.ModelAdmin):
    readonly_fields = ["services"]
    fieldsets = [
        ("Marque", {"fields": ["brand_name", "slogan", "email"]}),
        ("Réseaux sociaux", {"fields": ["instagram", "tiktok"]}),
        ("Vidéo de l'agence", {"fields": ["video_title", "video_url", "video_caption"]}),
        ("Chat : présentation", {"fields": ["assistant_name", "assistant_subtitle", "assistant_welcome"]}),
        (
            "Chat : façon de répondre",
            {"fields": ["assistant_address", "assistant_style", "assistant_instructions", "assistant_unknown"]},
        ),
        ("Services connectés", {"fields": ["services"]}),
    ]

    @admin.display(description="état")
    def services(self, obj):
        email = {"brevo": "Brevo", "smtp": "SMTP", "none": "non configurés (affichés dans les logs)"}[mailer.provider()]
        rows = [
            ("E-mails", f"{email}" + (f", reçus sur {mailer.team_email()}" if mailer.team_email() else "")),
            ("SMS", "actifs (Brevo)" if sms.enabled() else "non configurés (BREVO_API_KEY et SMS_SENDER sur Render)"),
            ("Chat intelligent", f"actif ({gemini.model()})" if gemini.enabled() else "non configuré (GEMINI_API_KEY sur Render)"),
        ]
        return format_html("<ul style='margin:0;padding-left:1.2em'>{}</ul>", format_html_join("", "<li><b>{}</b> : {}</li>", rows))

    # Une seule fiche de réglages : la liste mène directement à la fiche.
    def has_add_permission(self, request):
        return not SiteSettings.objects.exists()

    def has_delete_permission(self, request, obj=None):
        return False

    def changelist_view(self, request, extra_context=None):
        obj = SiteSettings.objects.first()
        if obj:
            return redirect(reverse("admin:colis_sitesettings_change", args=[obj.pk]))
        return redirect(reverse("admin:colis_sitesettings_add"))


class CollaboratorInline(admin.TabularInline):
    model = Collaborator
    extra = 1
    fields = ["name", "phone", "order"]


@admin.register(Agency)
class AgencyAdmin(admin.ModelAdmin):
    list_display = ["title", "country", "address", "equipe"]
    inlines = [CollaboratorInline]
    fields = ["country", "title", "address", "map_query", "hours", "details"]

    @admin.display(description="équipe")
    def equipe(self, obj):
        return ", ".join(str(c) for c in obj.team.all()) or "-"

    def has_delete_permission(self, request, obj=None):
        return False


class OrderedAdmin(admin.ModelAdmin):
    list_editable = ["order"]


@admin.register(Tarif)
class TarifAdmin(OrderedAdmin):
    list_display = ["label", "price", "unit", "note", "order"]


@admin.register(Departure)
class DepartureAdmin(admin.ModelAdmin):
    list_display = ["date", "direction", "mode", "deadline", "note"]
    list_filter = ["direction", "mode"]
    date_hierarchy = "date"


@admin.register(Step)
class StepAdmin(OrderedAdmin):
    list_display = ["title", "text", "order"]


@admin.register(Rule)
class RuleAdmin(OrderedAdmin):
    list_display = ["title", "order"]


@admin.register(Faq)
class FaqAdmin(OrderedAdmin):
    list_display = ["question", "keywords", "order"]
    search_fields = ["question", "keywords", "answer"]


@admin.register(Review)
class ReviewAdmin(admin.ModelAdmin):
    list_display = ["name", "etoiles", "text", "created", "approved"]
    list_editable = ["approved"]
    list_filter = ["approved", "rating"]
    actions = ["publish", "unpublish"]

    @admin.display(description="note", ordering="rating")
    def etoiles(self, obj):
        return "★" * obj.rating + "☆" * (5 - obj.rating)

    @admin.action(description="Publier les avis sélectionnés")
    def publish(self, request, queryset):
        n = queryset.update(approved=True)
        self.message_user(request, f"{n} avis publié(s) sur le site.", messages.SUCCESS)

    @admin.action(description="Masquer les avis sélectionnés")
    def unpublish(self, request, queryset):
        n = queryset.update(approved=False)
        self.message_user(request, f"{n} avis masqué(s).", messages.SUCCESS)


@admin.register(Message)
class MessageAdmin(admin.ModelAdmin):
    list_display = ["created", "name", "direction", "phone", "email", "emailed", "texted", "repondre"]
    list_filter = ["direction", "emailed", "texted"]
    search_fields = ["name", "email", "phone", "message"]
    readonly_fields = ["created", "name", "email", "phone", "direction", "message", "emailed", "texted", "repondre"]
    fields = readonly_fields

    @admin.display(description="répondre")
    def repondre(self, obj):
        links = []
        if number := sms.normalize(obj.phone, obj.direction):
            links.append(("https://wa.me/" + number, "WhatsApp"))
        if obj.email:
            links.append(("mailto:" + obj.email, "E-mail"))
        return format_html_join(" · ", '<a href="{}" target="_blank" rel="noopener">{}</a>', links) or "-"

    def has_add_permission(self, request):
        return False
