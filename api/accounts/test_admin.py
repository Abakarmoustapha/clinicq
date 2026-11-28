from datetime import time

import pytest
from django.urls import reverse

from accounts.models import User
from scheduling.models import Provider, Service, WorkingHours


@pytest.fixture
def service():
    return Service.objects.create(name="General consultation", slot_minutes=20)


@pytest.fixture
def provider(service):
    p = Provider.objects.create(name="Dr. Ali")
    p.services.add(service)
    WorkingHours.objects.create(
        provider=p, weekday=0, start_time=time(9, 0), end_time=time(10, 0)
    )
    return p

pytestmark = pytest.mark.django_db

PASSWORD = "a-long-test-password-123"


@pytest.fixture
def admin(client):
    user = User.objects.create_user(
        email="admin@example.com", password=PASSWORD, role=User.Role.ADMIN
    )
    client.post(
        reverse("auth-login"),
        {"email": "admin@example.com", "password": PASSWORD},
        content_type="application/json",
    )
    return user


@pytest.fixture
def receptionist(client):
    user = User.objects.create_user(
        email="reception@example.com", password=PASSWORD, role=User.Role.RECEPTIONIST
    )
    client.post(
        reverse("auth-login"),
        {"email": "reception@example.com", "password": PASSWORD},
        content_type="application/json",
    )
    return user


# --- Services ----------------------------------------------------------------


def test_admin_can_list_services(client, admin, service):
    response = client.get(reverse("admin-service-list"))
    assert response.status_code == 200
    assert len(response.json()) == 1


def test_admin_can_create_a_service(client, admin):
    response = client.post(
        reverse("admin-service-list"),
        {"name": "Dentistry", "slot_minutes": 30},
        content_type="application/json",
    )
    assert response.status_code == 201
    assert Service.objects.filter(name="Dentistry").exists()


def test_admin_can_update_a_service(client, admin, service):
    response = client.patch(
        reverse("admin-service-detail", args=[service.pk]),
        {"slot_minutes": 30},
        content_type="application/json",
    )
    assert response.status_code == 200
    service.refresh_from_db()
    assert service.slot_minutes == 30


def test_admin_can_deactivate_a_service(client, admin, service):
    response = client.delete(reverse("admin-service-detail", args=[service.pk]))
    assert response.status_code == 204
    service.refresh_from_db()
    assert service.is_active is False


def test_non_admin_cannot_access_service_admin_endpoints(client, receptionist, service):
    assert client.get(reverse("admin-service-list")).status_code == 403
    assert client.post(reverse("admin-service-list"), {}, content_type="application/json").status_code == 403


def test_unauthenticated_cannot_access_service_admin_endpoints(client, service):
    assert client.get(reverse("admin-service-list")).status_code == 403


# --- Providers ---------------------------------------------------------------


def test_admin_can_list_providers(client, admin, provider):
    response = client.get(reverse("admin-provider-list"))
    assert response.status_code == 200
    assert len(response.json()) == 1


def test_admin_can_create_a_provider(client, admin, service):
    response = client.post(
        reverse("admin-provider-list"),
        {"name": "Dr. Fatima", "services": [service.pk]},
        content_type="application/json",
    )
    assert response.status_code == 201
    assert Provider.objects.filter(name="Dr. Fatima").exists()


def test_admin_can_deactivate_a_provider(client, admin, provider):
    response = client.delete(reverse("admin-provider-detail", args=[provider.pk]))
    assert response.status_code == 204
    provider.refresh_from_db()
    assert provider.is_active is False


def test_admin_can_update_provider_services(client, admin, provider):
    new_service = Service.objects.create(name="Dentistry", slot_minutes=30)
    response = client.patch(
        reverse("admin-provider-detail", args=[provider.pk]),
        {"services": [new_service.pk]},
        content_type="application/json",
    )
    assert response.status_code == 200
    assert list(provider.services.values_list("pk", flat=True)) == [new_service.pk]


def test_non_admin_cannot_access_provider_admin_endpoints(client, receptionist, provider):
    assert client.get(reverse("admin-provider-list")).status_code == 403


# --- Working hours -----------------------------------------------------------


def test_admin_can_list_working_hours(client, admin, provider):
    response = client.get(f"{reverse('admin-hours-list')}?provider={provider.pk}")
    assert response.status_code == 200
    assert len(response.json()) == 1


def test_admin_can_add_working_hours(client, admin, provider):
    response = client.post(
        reverse("admin-hours-list"),
        {"provider": provider.pk, "weekday": 1, "start_time": "09:00", "end_time": "12:00"},
        content_type="application/json",
    )
    assert response.status_code == 201
    assert WorkingHours.objects.filter(provider=provider, weekday=1).exists()


def test_admin_can_update_working_hours(client, admin, provider):
    hours = provider.working_hours.first()
    response = client.patch(
        reverse("admin-hours-detail", args=[hours.pk]),
        {"end_time": "11:00"},
        content_type="application/json",
    )
    assert response.status_code == 200
    hours.refresh_from_db()
    assert str(hours.end_time) == "11:00:00"


def test_admin_can_delete_working_hours(client, admin, provider):
    hours = provider.working_hours.first()
    response = client.delete(reverse("admin-hours-detail", args=[hours.pk]))
    assert response.status_code == 204
    assert not WorkingHours.objects.filter(pk=hours.pk).exists()


# --- Staff accounts ----------------------------------------------------------


def test_admin_can_list_staff(client, admin):
    User.objects.create_user(
        email="staff@example.com", password=PASSWORD, role=User.Role.RECEPTIONIST
    )
    response = client.get(reverse("admin-staff-list"))
    assert response.status_code == 200
    emails = [u["email"] for u in response.json()]
    assert "staff@example.com" in emails


def test_admin_can_create_a_staff_account(client, admin):
    response = client.post(
        reverse("admin-staff-list"),
        {"email": "new@example.com", "password": "a-long-test-password-123", "role": "receptionist", "first_name": "Jane", "last_name": "Doe"},
        content_type="application/json",
    )
    assert response.status_code == 201
    user = User.objects.get(email="new@example.com")
    assert user.first_name == "Jane"
    assert user.last_name == "Doe"


def test_admin_can_disable_a_staff_account(client, admin):
    staff = User.objects.create_user(
        email="staff@example.com", password=PASSWORD, role=User.Role.RECEPTIONIST
    )
    response = client.patch(
        reverse("admin-staff-detail", args=[staff.pk]),
        {"is_active": False},
        content_type="application/json",
    )
    assert response.status_code == 200
    staff.refresh_from_db()
    assert staff.is_active is False


def test_admin_can_enable_a_staff_account(client, admin):
    staff = User.objects.create_user(
        email="staff@example.com",
        password=PASSWORD,
        role=User.Role.RECEPTIONIST,
        is_active=False,
    )
    response = client.patch(
        reverse("admin-staff-detail", args=[staff.pk]),
        {"is_active": True},
        content_type="application/json",
    )
    assert response.status_code == 200
    staff.refresh_from_db()
    assert staff.is_active is True


def test_admin_users_are_not_listed_in_staff(client, admin):
    User.objects.create_user(
        email="staff@example.com", password=PASSWORD, role=User.Role.RECEPTIONIST
    )
    response = client.get(reverse("admin-staff-list"))
    emails = [u["email"] for u in response.json()]
    assert "staff@example.com" in emails
    assert "admin@example.com" not in emails


def test_non_admin_cannot_manage_staff(client, receptionist):
    assert client.get(reverse("admin-staff-list")).status_code == 403
    assert (
        client.post(
            reverse("admin-staff-list"), {}, content_type="application/json"
        ).status_code
        == 403
    )


def test_admin_can_delete_a_staff_account(client, admin):
    staff = User.objects.create_user(
        email="staff@example.com", password=PASSWORD, role=User.Role.RECEPTIONIST
    )
    response = client.delete(reverse("admin-staff-detail", args=[staff.pk]))
    assert response.status_code == 204
    assert not User.objects.filter(pk=staff.pk).exists()


def test_admin_can_link_provider_account(client, admin, provider):
    staff = User.objects.create_user(
        email="dr@example.com", password=PASSWORD, role=User.Role.PROVIDER
    )
    response = client.patch(
        reverse("admin-provider-detail", args=[provider.pk]),
        {"user": staff.pk},
        content_type="application/json",
    )
    assert response.status_code == 200
    provider.refresh_from_db()
    assert provider.user_id == staff.pk


def test_admin_can_unlink_provider_account(client, admin, provider):
    staff = User.objects.create_user(
        email="dr@example.com", password=PASSWORD, role=User.Role.PROVIDER
    )
    provider.user = staff
    provider.save()
    response = client.patch(
        reverse("admin-provider-detail", args=[provider.pk]),
        {"user": None},
        content_type="application/json",
    )
    assert response.status_code == 200
    provider.refresh_from_db()
    assert provider.user is None
