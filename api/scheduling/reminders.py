import logging
from datetime import timedelta

from django.conf import settings
from django.core.mail import send_mail
from django.db import transaction
from django.utils import timezone

from .models import Booking

logger = logging.getLogger(__name__)

# A reminder goes out when the visit is less than 24 hours away.
# Bookings made less than one hour ahead get no reminder: it would be too late to help.
REMINDER_WINDOW_HOURS = 24
MINIMUM_NOTICE_HOURS = 1


def due_reminders(now):
    """Bookings that should get a reminder now and have not got one yet."""
    return Booking.objects.filter(
        status=Booking.Status.BOOKED,
        is_walk_in=False,
        reminder_sent_at__isnull=True,
        start_at__gt=now + timedelta(hours=MINIMUM_NOTICE_HOURS),
        start_at__lte=now + timedelta(hours=REMINDER_WINDOW_HOURS),
    ).exclude(patient_email="")


def build_message(booking):
    """The subject and the text of the reminder, in English and in French.

    The message never contains the patient's phone number. Email is not a secure
    channel, so we only say what the patient needs to arrive on time.
    """
    local = timezone.localtime(booking.start_at)
    day = local.strftime("%Y-%m-%d")
    clock = local.strftime("%H:%M")
    site = settings.SITE_URL.rstrip("/")
    subject = f"Reminder / Rappel: {day} {clock}"
    body = (
        f"Hello {booking.patient_name},\n\n"
        f"This is a reminder of your appointment:\n\n"
        f"  {booking.service.name} with {booking.provider.name}\n"
        f"  {day} at {clock}\n\n"
        f"Your booking code is {booking.code}.\n"
        f"To follow your place in the queue, or to cancel, open {site} and choose "
        f'"My booking". You will need this code and the phone number you gave '
        f"when you booked.\n\n"
        f"Thank you.\n\n"
        f"--------------------\n\n"
        f"Bonjour {booking.patient_name},\n\n"
        f"Ceci est un rappel de votre rendez-vous :\n\n"
        f"  {booking.service.name} avec {booking.provider.name}\n"
        f"  le {day} à {clock}\n\n"
        f"Votre code de réservation est {booking.code}.\n"
        f"Pour suivre votre place dans la file ou pour annuler, ouvrez {site} puis "
        f"l'onglet \"My booking\". Vous aurez besoin de ce code et du numéro de "
        f"téléphone donné lors de la réservation.\n\n"
        f"Merci.\n"
    )
    return subject, body


def send_due_reminders(now=None):
    """Send every reminder that is due. Returns (sent, failed).

    Each booking is handled alone, in its own transaction, and is marked as
    reminded only after the email was accepted. A failure for one patient never
    stops the others, and the failed one is tried again at the next run.
    """
    now = now or timezone.now()
    ids = list(due_reminders(now).values_list("pk", flat=True))
    sent = 0
    failed = 0
    for pk in ids:
        try:
            with transaction.atomic():
                # skip_locked: if another run is handling this booking, leave it to them.
                booking = (
                    due_reminders(now)
                    .select_for_update(skip_locked=True, of=("self",))
                    .select_related("provider", "service")
                    .filter(pk=pk)
                    .first()
                )
                if booking is None:
                    continue
                subject, body = build_message(booking)
                send_mail(
                    subject,
                    body,
                    settings.DEFAULT_FROM_EMAIL,
                    [booking.patient_email],
                )
                booking.reminder_sent_at = now
                booking.save(update_fields=["reminder_sent_at"])
            sent += 1
        except Exception:
            logger.exception("Could not send the reminder for booking id %s", pk)
            failed += 1
    return sent, failed
