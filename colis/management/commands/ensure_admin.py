"""Compte administrateur principal, créé à partir des variables d'environnement.

ADMIN_USERNAME (par défaut « admin ») et ADMIN_PASSWORD : le mot de passe est remis
à cette valeur à chaque démarrage. Pour le changer, modifiez ADMIN_PASSWORD sur Render.
Les comptes de l'équipe (Serge, Spero, Steeve...) se créent dans l'admin, rubrique Utilisateurs.
"""

import os

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand


class Command(BaseCommand):
    help = "Crée ou met à jour le compte administrateur principal (ADMIN_USERNAME / ADMIN_PASSWORD)."

    def handle(self, *args, **options):
        username = os.environ.get("ADMIN_USERNAME", "").strip() or "admin"
        password = os.environ.get("ADMIN_PASSWORD", "").strip()
        if not password:
            self.stdout.write(self.style.WARNING("[admin] ADMIN_PASSWORD absent : compte principal non créé."))
            return
        User = get_user_model()
        user, created = User.objects.get_or_create(username=username)
        changed = created or not user.check_password(password) or not (user.is_staff and user.is_superuser and user.is_active)
        if changed:
            user.set_password(password)
            user.is_staff = user.is_superuser = user.is_active = True
            user.save()
        state = "créé" if created else ("mis à jour" if changed else "à jour")
        self.stdout.write(f"[admin] compte « {username} » {state}.")
