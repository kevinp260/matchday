"""Send due event reminders and "enter the result" nudges, on a loop.

    python manage.py run_reminders          # runs until stopped (the reminders container)
    python manage.py run_reminders --once   # one round, then exit (cron, or by hand)

Every REMINDER_CHECK_INTERVAL_MINUTES it runs send_due_reminders() and
send_score_entry_reminders(). Both are idempotent (SentReminder and
score_reminder_sent_at guard against repeats), so a late or repeated round,
or two of these running at once, never sends a reminder twice. The pushes are
queued with kvn-notify and sent by the notify-worker container.
"""

import logging
import signal
import time

from django.conf import settings
from django.core.management.base import BaseCommand
from django.db import close_old_connections, connections

from events.services import send_due_reminders, send_score_entry_reminders

logger = logging.getLogger(__name__)


class Command(BaseCommand):
    help = "Send due event reminders and result nudges every REMINDER_CHECK_INTERVAL_MINUTES."

    def add_arguments(self, parser):
        parser.add_argument("--once", action="store_true", help="Run one round, then exit.")

    def handle(self, *args, once=False, **options):
        if once:
            self._round()
            return

        self._running = True
        signal.signal(signal.SIGTERM, self._stop)
        signal.signal(signal.SIGINT, self._stop)
        interval = max(1, settings.REMINDER_CHECK_INTERVAL_MINUTES) * 60
        self.stdout.write(f"Reminders loop started (every {interval // 60} min). Ctrl+C to stop.")
        while self._running:
            # Long-running process: drop database connections that broke or expired.
            close_old_connections()
            try:
                self._round()
            except Exception as exc:
                # Keep the loop alive; the next round picks up whatever was missed.
                logger.exception("Reminders round failed")
                self.stderr.write(f"Round failed ({exc.__class__.__name__}: {exc}).")
                connections.close_all()
            self._sleep(interval)
        self.stdout.write("Reminders loop stopped.")

    def _round(self):
        reminders = send_due_reminders()
        results = send_score_entry_reminders()
        if reminders or results:
            self.stdout.write(f"Sent {reminders} event reminder(s) and {results} result nudge(s).")

    def _sleep(self, seconds):
        end = time.monotonic() + seconds
        while self._running and time.monotonic() < end:
            time.sleep(min(1.0, end - time.monotonic()))

    def _stop(self, *args):
        self._running = False
