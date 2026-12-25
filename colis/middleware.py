from django.http import JsonResponse


class HealthCheckMiddleware:
    """Répond à /healthz avant la vérification du nom de domaine (ALLOWED_HOSTS).

    Le test de santé de Render peut arriver avec un nom d'hôte interne : il ne doit pas être refusé.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if request.path == "/healthz":
            return JsonResponse({"ok": True})
        return self.get_response(request)
