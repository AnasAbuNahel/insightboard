import pytest
from django.core.cache import cache
from rest_framework.test import APIClient


@pytest.fixture(autouse=True)
def _clear_cache():
    cache.clear()
    yield
    cache.clear()


@pytest.fixture
def user(django_user_model):
    return django_user_model.objects.create_user(email="ana@example.com", password="Str0ng-pass!")


@pytest.fixture
def other(django_user_model):
    return django_user_model.objects.create_user(email="other@example.com", password="Str0ng-pass!")


@pytest.fixture
def api(user):
    c = APIClient()
    c.force_authenticate(user)
    return c


HEADER = (
    "order_id,date,customer_name,customer_email,country,channel,"
    "product,category,quantity,unit_price\n"
)


def upload(client, body: str, name="sales.csv", header=HEADER):
    from django.core.files.uploadedfile import SimpleUploadedFile

    f = SimpleUploadedFile(name, (header + body).encode(), content_type="text/csv")
    return client.post("/api/imports/", {"file": f}, format="multipart")
