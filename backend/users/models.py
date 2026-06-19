import uuid

from django.contrib.auth.models import AbstractUser
from django.db import models

from .managers import UserManager


class User(AbstractUser):
    PREFERRED_FOOT_CHOICES = [
        ("left", "Left"),
        ("right", "Right"),
        ("both", "Both"),
    ]

    username = None
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    email = models.EmailField(unique=True)
    name = models.CharField(max_length=150, blank=True)
    preferred_foot = models.CharField(
        max_length=10, choices=PREFERRED_FOOT_CHOICES, blank=True
    )

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = []

    objects = UserManager()

    def __str__(self):
        return self.email
