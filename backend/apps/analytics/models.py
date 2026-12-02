from django.conf import settings
from django.db import models


class Customer(models.Model):
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="customers"
    )
    email = models.EmailField()
    name = models.CharField(max_length=150)
    country = models.CharField(max_length=60, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["owner", "email"], name="unique_customer_email")
        ]
        indexes = [models.Index(fields=["owner", "name"])]

    def __str__(self) -> str:
        return self.name


class Order(models.Model):
    class Channel(models.TextChoices):
        ONLINE = "online", "Online store"
        RETAIL = "retail", "Retail"
        MARKETPLACE = "marketplace", "Marketplace"
        SOCIAL = "social", "Social"

    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="orders"
    )
    customer = models.ForeignKey(Customer, on_delete=models.CASCADE, related_name="orders")
    external_id = models.CharField(max_length=64)  # order id from the source system
    date = models.DateField()
    channel = models.CharField(max_length=12, choices=Channel.choices)
    product = models.CharField(max_length=150)
    category = models.CharField(max_length=80)
    quantity = models.PositiveIntegerField()
    unit_price = models.DecimalField(max_digits=10, decimal_places=2)
    revenue = models.DecimalField(max_digits=12, decimal_places=2)  # stored for fast aggregation
    country = models.CharField(max_length=60, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["owner", "external_id"], name="unique_order_id")
        ]
        indexes = [
            models.Index(fields=["owner", "date"]),
            models.Index(fields=["owner", "channel", "date"]),
            models.Index(fields=["owner", "category"]),
        ]


class ImportJob(models.Model):
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="imports"
    )
    filename = models.CharField(max_length=255)
    rows_total = models.PositiveIntegerField(default=0)
    rows_imported = models.PositiveIntegerField(default=0)
    rows_skipped = models.PositiveIntegerField(default=0)
    errors = models.JSONField(default=list)  # [{"row": 4, "field": "date", "message": "..."}]
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("-created_at",)
