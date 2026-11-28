import pytest
from django.urls import reverse

from accounts.models import User
from scheduling.models import Provider, Service

pytestmark = pytest.mark.django_db

PASSWORD = "a-long-test-password-123"


@pytest.fixture
def service():
    return Service.objects.create(name="General consultation", slot_minutes=20)


@pytest.fixture
def provider(service):
    p = Provider.objects.create(name="Dr. Ali")
    p.services.add(service)
    return p


def test_error_is_in_french_when_accept_language_is_fr(client, provider, service):
    response = client.post(
        reverse("booking-create"),
        {
            "provider": provider.pk,
            "service": service.pk,
            "start_at": "2020-01-01T09:00:00+01:00",
            "patient_name": "Amina Ali",
            "patient_phone": "+23566123456",
        },
        content_type="application/json",
        headers={"Accept-Language": "fr"},
    )
    assert response.status_code in [400, 409]
    assert any(
        word in response.json().get("detail", "")
        for word in ["créneau", "disponible", "réservation", "passé"]
    )


def test_error_is_in_arabic_when_accept_language_is_ar(client, provider, service):
    response = client.post(
        reverse("booking-create"),
        {
            "provider": provider.pk,
            "service": service.pk,
            "start_at": "2020-01-01T09:00:00+01:00",
            "patient_name": "Amina Ali",
            "patient_phone": "+23566123456",
        },
        content_type="application/json",
        headers={"Accept-Language": "ar"},
    )
    assert response.status_code in [400, 409]
    assert any(
        word in response.json().get("detail", "")
        for word in ["موعد", "حجز", "متاح"]
    )


def test_error_is_in_english_by_default(client, provider, service):
    response = client.post(
        reverse("booking-create"),
        {
            "provider": provider.pk,
            "service": service.pk,
            "start_at": "2020-01-01T09:00:00+01:00",
            "patient_name": "Amina Ali",
            "patient_phone": "+23566123456",
        },
        content_type="application/json",
    )
    assert response.status_code in [400, 409]
    detail = response.json().get("detail", "")
    assert "slot" in detail.lower() or "available" in detail.lower() or "past" in detail.lower()
