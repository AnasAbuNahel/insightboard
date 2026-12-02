from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand

from apps.analytics.demo import generate
from apps.analytics.models import Order


class Command(BaseCommand):
    help = "Create demo@insightboard.dev with 18 months of sample sales."

    def handle(self, *args, **options):
        user, created = get_user_model().objects.get_or_create(
            email="demo@insightboard.dev", defaults={"full_name": "Demo Analyst"}
        )
        if created:
            user.set_password("Demo12345!")
            user.save()
        if not Order.objects.filter(owner=user).exists():
            n = generate(user)
            self.stdout.write(f"Generated {n} orders.")
        self.stdout.write(self.style.SUCCESS("Log in as demo@insightboard.dev / Demo12345!"))
