from allauth.account.models import EmailAddress
from allauth.socialaccount.adapter import DefaultSocialAccountAdapter


class SocialAccountAdapter(DefaultSocialAccountAdapter):
    def pre_social_login(self, request, sociallogin):
        # `_did_authenticate_by_email` (set by SocialLogin.lookup(), see
        # allauth.socialaccount.models) is the matched email when this login
        # was connected to an *existing* user purely because the provider's
        # verified email matched -- not because the SocialAccount was already
        # linked. allauth.socialaccount.internal.flows.email_authentication
        # .wipe_password() is about to clear that user's password right after
        # this hook runs, under the exact same condition checked below. Flag
        # it so the frontend can tell the user why, instead of their password
        # just silently stopping working.
        email = sociallogin._did_authenticate_by_email
        user = sociallogin.user
        if not (email and user.pk and user.has_usable_password()):
            return
        already_verified = EmailAddress.objects.filter(
            user=user, email__iexact=email, verified=True
        ).exists()
        if not already_verified:
            request.session["password_cleared_notice"] = True
