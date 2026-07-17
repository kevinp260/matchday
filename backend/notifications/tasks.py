from celery import shared_task

from .services import send_push_now


@shared_task
def send_push_task(user_ids: list[str], title: str, body: str, url: str = "/") -> None:
    send_push_now(user_ids, title=title, body=body, url=url)
