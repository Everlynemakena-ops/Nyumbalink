from rest_framework import permissions


class IsLandlordOrAdmin(permissions.BasePermission):
    """Allows landlords, registered agents, and admins to create or manage property listings."""

    def has_permission(self, request, view):
        if request.method in permissions.SAFE_METHODS:
            return True
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and (user.role in ("landlord", "agent", "admin") or user.is_staff)
        )


class IsPropertyOwnerOrAdmin(permissions.BasePermission):
    """Allows only the property's landlord/agent or an admin to modify/delete it."""

    def has_object_permission(self, request, view, obj):
        if request.method in permissions.SAFE_METHODS:
            return True
        user = request.user
        if not user or not user.is_authenticated:
            return False
        return obj.landlord == user or user.role == "admin" or user.is_staff


class IsOwnerOrLandlordOrAdmin(permissions.BasePermission):
    """
    Object-level permission for ViewingRequest and RentalApplication:
    - House hunter/applicant can view/manage their own request/application
    - Property landlord/agent can view/update requests/applications on their property
    - Admin/staff can view/manage all
    """

    def has_object_permission(self, request, view, obj):
        user = request.user
        if not user or not user.is_authenticated:
            return False
        if user.role == "admin" or user.is_staff:
            return True
        owner = getattr(obj, "house_hunter", None) or getattr(obj, "applicant", None)
        landlord = getattr(obj.property, "landlord", None)
        return owner == user or landlord == user