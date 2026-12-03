from django.db.models.signals import post_migrate
from django.dispatch import receiver
from .models import Category, ServiceCategory


@receiver(post_migrate)
def ensure_service_categories(sender, **kwargs):
    if sender.name != "reports":
        return
    names = {
        Category.ELECTRICITY: "Electricity",
        Category.WATER: "Water supply",
        Category.TELECOM: "Network and telecommunications",
        Category.INFRASTRUCTURE: "Construction and public infrastructure",
    }
    for code, name in names.items():
        ServiceCategory.objects.get_or_create(code=code, defaults={"name": name})
