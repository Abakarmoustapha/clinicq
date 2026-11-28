from datetime import datetime, timedelta
from io import StringIO
from unittest.mock import patch

import pytest
from django.core import mail
from django.core.management import call_command
from django.core.management.base import CommandError
from django.utils import timezone

from . import reminders
from .models import Booking
from .reminders import send_due_reminders

pytestmark = pytest.mark.django_db

PHONE = "+23566123456"
EMAIL = "amina@example.com"
# Monday 7 January 2030, 08:00 in the clinic's time zone.
NOW = timezone.make_aware(datetime(2030, 1, 7, 8, 0))


def book(
    provider,
    service,
    start_at,
    email=EMAIL,
    status=Booking.Status.BOOKED,
    walk_in=False,
):
    return Booking.objects.create(
        provider=provider,
        service=service,
        start_at=start_at,
        end_at=start_at + timedelta(minutes=20),
        patient_name="Amina Ali",
        patient_phone=PHONE,
        patient_email=email,
        status=status,
        is_walk_in=walk_in,
    )


def hours(count):
    return NOW + timedelta(hours=count)


def test_reminder_is_sent_for_a_booking_in_the_next_24_hours(provider, service):
    booking = book(provider, service, hours(5))
    assert send_due_reminders(now=NOW) == (1, 0)
    assert len(mail.outbox) == 1
    message = mail.outbox[0]
    assert message.to == [EMAIL]
    assert booking.code in message.body
    assert "General consultation" in message.body
    assert "Dr. Ali" in message.body
    booking.refresh_from_db()
    assert booking.reminder_sent_at == NOW


def test_reminder_shows_the_clinic_time_and_not_utc(provider, service):
    book(provider, service, hours(5))
    send_due_reminders(now=NOW)
    body = mail.outbox[0].body
    assert "13:00" in body
    assert "12:00" not in body


def test_reminder_is_sent_only_once(provider, service):
    book(provider, service, hours(5))
    assert send_due_reminders(now=NOW) == (1, 0)
    assert send_due_reminders(now=NOW) == (0, 0)
    assert len(mail.outbox) == 1


@pytest.mark.parametrize("hours_ahead", [2, 24])
def test_bookings_inside_the_window_get_a_reminder(provider, service, hours_ahead):
    book(provider, service, hours(hours_ahead))
    assert send_due_reminders(now=NOW) == (1, 0)


@pytest.mark.parametrize("hours_ahead", [30, 24.5, 1, 0.5, -2])
def test_bookings_outside_the_window_get_no_reminder(provider, service, hours_ahead):
    book(provider, service, hours(hours_ahead))
    assert send_due_reminders(now=NOW) == (0, 0)
    assert mail.outbox == []


@pytest.mark.parametrize(
    "status",
    [
        Booking.Status.CHECKED_IN,
        Booking.Status.IN_PROGRESS,
        Booking.Status.DONE,
        Booking.Status.CANCELLED,
        Booking.Status.NO_SHOW,
    ],
)
def test_only_booked_patients_get_a_reminder(provider, service, status):
    book(provider, service, hours(5), status=status)
    assert send_due_reminders(now=NOW) == (0, 0)
    assert mail.outbox == []


def test_walk_ins_get_no_reminder(provider, service):
    book(provider, service, hours(5), walk_in=True)
    assert send_due_reminders(now=NOW) == (0, 0)


def test_booking_without_an_email_gets_no_reminder(provider, service):
    book(provider, service, hours(5), email="")
    assert send_due_reminders(now=NOW) == (0, 0)
    assert mail.outbox == []


def test_email_never_contains_the_phone_number(provider, service):
    book(provider, service, hours(5))
    send_due_reminders(now=NOW)
    body = mail.outbox[0].body
    assert PHONE not in body
    assert "66123456" not in body


def test_a_failed_email_does_not_stop_the_others_and_is_retried(provider, service):
    first = book(provider, service, hours(5), email="first@example.com")
    second = book(provider, service, hours(6), email="second@example.com")
    real_send_mail = reminders.send_mail

    def flaky(subject, body, sender, recipients, **kwargs):
        if recipients[0] == "first@example.com":
            raise OSError("mail server down")
        return real_send_mail(subject, body, sender, recipients, **kwargs)

    with patch("scheduling.reminders.send_mail", side_effect=flaky):
        assert send_due_reminders(now=NOW) == (1, 1)
    first.refresh_from_db()
    second.refresh_from_db()
    assert first.reminder_sent_at is None
    assert second.reminder_sent_at == NOW

    assert send_due_reminders(now=NOW) == (1, 0)
    first.refresh_from_db()
    assert first.reminder_sent_at == NOW
    assert sorted(m.to[0] for m in mail.outbox) == [
        "first@example.com",
        "second@example.com",
    ]


def test_command_sends_due_reminders(provider, service):
    book(provider, service, timezone.now() + timedelta(hours=5))
    out = StringIO()
    call_command("send_reminders", stdout=out)
    assert "Reminders sent: 1" in out.getvalue()
    assert len(mail.outbox) == 1


def test_command_refuses_the_console_backend_outside_development(settings):
    settings.DEBUG = False
    settings.EMAIL_BACKEND = "django.core.mail.backends.console.EmailBackend"
    with pytest.raises(CommandError):
        call_command("send_reminders")
