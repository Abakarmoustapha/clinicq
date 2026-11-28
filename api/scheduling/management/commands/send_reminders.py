from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from scheduling.reminders import send_due_reminders

CONSOLE_BACKEND = "django.core.mail.backends.console.EmailBackend"


class Command(BaseCommand):
    help = "Send reminder emails for bookings that start within the next 24 hours."

    def handle(self, *args, **options):
        if not settings.DEBUG and settings.EMAIL_BACKEND == CONSOLE_BACKEND:
            # The console backend only prints. Running now would mark reminders as
            # sent while nobody receives anything.
            raise CommandError(
                "Email is not configured. Set EMAIL_BACKEND and the EMAIL_* "
                "settings before sending reminders."
            )
        sent, failed = send_due_reminders()
        self.stdout.write(f"Reminders sent: {sent}. Failed: {failed}.")
        if failed:
            raise CommandError(
                f"{failed} reminder(s) could not be sent. They will be tried again."
            )
