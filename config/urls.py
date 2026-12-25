from django.contrib import admin
from django.urls import path

from colis import views

admin.site.site_header = "Miabé Colis"
admin.site.site_title = "Miabé Colis"
admin.site.index_title = "Administration du site"

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/site", views.site),
    path("api/contact", views.contact),
    path("api/reviews", views.reviews),
    path("api/chat", views.chat),
]

handler404 = "colis.views.not_found"
