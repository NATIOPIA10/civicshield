
from django.db import models


class Organization(models.Model):

    class Category(models.TextChoices):
        ELECTRICITY = "electricity", "Electricity"
        WATER = "water", "Water Supply"
        TELECOM = "telecom", "Telecommunications"
        INFRASTRUCTURE = "infrastructure", "Construction and Infrastructure"

    name = models.CharField(max_length=200, unique=True)

    category = models.CharField(
        max_length=30,
        choices=Category.choices,
    )

    created_at = models.DateTimeField(auto_now_add=True)

    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name
