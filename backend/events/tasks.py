from celery import shared_task

from .services import send_due_reminders, send_score_entry_reminders


@shared_task
def send_due_reminders_task() -> int:
    return send_due_reminders()


@shared_task
def send_score_entry_reminders_task() -> int:
    return send_score_entry_reminders()
