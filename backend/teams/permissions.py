from django.http import Http404
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import SAFE_METHODS, BasePermission

from .models import Membership


def get_membership_or_404(user, team_id):
    """A user's membership on a team, or 404 -- never reveals whether the team exists."""
    membership = (
        Membership.objects.filter(team_id=team_id, user=user).select_related("team").first()
    )
    if membership is None:
        raise Http404
    return membership


def is_coach_or_admin(membership) -> bool:
    return membership.role in (Membership.Role.COACH, Membership.Role.ADMIN)


def require_coach_or_admin(membership):
    if not is_coach_or_admin(membership):
        raise PermissionDenied("You must be a coach or admin on this team.")


def require_admin(membership):
    if membership.role != Membership.Role.ADMIN:
        raise PermissionDenied("You must be an admin on this team.")


def can_edit_membership(request_user, membership: Membership) -> bool:
    """Self, or a coach/admin on the same team, can edit a membership's profile fields."""
    if membership.user_id == request_user.id:
        return True
    requester_membership = Membership.objects.filter(
        team_id=membership.team_id, user=request_user
    ).first()
    return requester_membership is not None and is_coach_or_admin(requester_membership)


class TeamMemberPermission(BasePermission):
    """Any member can read a team; only coach/admin can write to it.

    Membership existence itself is enforced by the view's queryset (filtered
    to the requester's teams), so a non-member never reaches has_object_permission
    -- they 404 on get_object() first.
    """

    def has_object_permission(self, request, view, obj):
        if request.method in SAFE_METHODS:
            return True
        membership = Membership.objects.filter(team=obj, user=request.user).first()
        return membership is not None and is_coach_or_admin(membership)
