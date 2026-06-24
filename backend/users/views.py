from rest_framework import generics
from rest_framework.response import Response
from rest_framework.views import APIView

from .serializers import MeSerializer


class MeView(generics.RetrieveUpdateAPIView):
    serializer_class = MeSerializer

    def get_object(self):
        return self.request.user


class PasswordClearedNoticeView(APIView):
    """One-shot flag for the "your password was just cleared" banner -- see
    users.adapter.SocialAccountAdapter for where it gets set. GET consumes
    it so it's only ever shown once per occurrence."""

    def get(self, request):
        cleared = request.session.pop("password_cleared_notice", False)
        return Response({"password_cleared": cleared})
