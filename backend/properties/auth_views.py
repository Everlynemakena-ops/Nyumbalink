from django.contrib.auth import authenticate
from django.contrib.auth.models import User
from rest_framework import permissions, serializers, status
from rest_framework.authtoken.models import Token
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import AgentProfile
from .serializers import AgentProfileSerializer, UserSerializer

PENDING_MESSAGE = (
    "Your agent account has been created and is awaiting admin verification. "
    "You'll be able to log in once it's approved."
)


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=6)
    role = serializers.ChoiceField(choices=["buyer", "agent"], write_only=True, default="buyer")
    agency_name = serializers.CharField(write_only=True, required=False, allow_blank=True)
    phone = serializers.CharField(write_only=True, required=False, allow_blank=True)

    class Meta:
        model = User
        fields = ["username", "email", "password", "role", "agency_name", "phone"]

    def create(self, validated_data):
        role = validated_data.pop("role", "buyer")
        agency_name = validated_data.pop("agency_name", "")
        phone = validated_data.pop("phone", "")
        user = User.objects.create_user(
            username=validated_data["username"],
            email=validated_data.get("email", ""),
            password=validated_data["password"],
        )
        if role == "agent":
            # is_verified defaults to False on the model — an admin has to
            # approve this before the account can log in (see RegisterView
            # and LoginView below, and AgentProfileAdmin's verify action).
            AgentProfile.objects.create(user=user, agency_name=agency_name, phone=phone)
        return user


class RegisterView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()

        agent_profile = getattr(user, "agent_profile", None)
        if agent_profile and not agent_profile.is_verified:
            return Response(
                {"pending": True, "message": PENDING_MESSAGE, "user": UserSerializer(user).data},
                status=status.HTTP_201_CREATED,
            )

        token, _ = Token.objects.get_or_create(user=user)
        return Response(
            {"token": token.key, "user": UserSerializer(user).data},
            status=status.HTTP_201_CREATED,
        )


class MeView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response(UserSerializer(request.user).data)

    def patch(self, request):
        email = request.data.get("email")
        if email is not None:
            request.user.email = email
            request.user.save(update_fields=["email"])
        return Response(UserSerializer(request.user).data)


class ChangePasswordView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        old_password = request.data.get("old_password") or ""
        new_password = request.data.get("new_password") or ""

        if not request.user.check_password(old_password):
            return Response({"detail": "Current password is incorrect."}, status=status.HTTP_400_BAD_REQUEST)
        if len(new_password) < 6:
            return Response({"detail": "New password must be at least 6 characters."}, status=status.HTTP_400_BAD_REQUEST)

        request.user.set_password(new_password)
        request.user.save()

        # Rotate the token — the old one is invalid now. Issue a fresh one
        # so this session stays logged in; the frontend swaps it in place.
        Token.objects.filter(user=request.user).delete()
        token = Token.objects.create(user=request.user)
        return Response({"token": token.key, "detail": "Password updated."})


class LoginView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        username = request.data.get("username")
        password = request.data.get("password")
        user = authenticate(username=username, password=password)
        if not user:
            return Response({"detail": "Invalid credentials."}, status=status.HTTP_400_BAD_REQUEST)

        agent_profile = getattr(user, "agent_profile", None)
        if agent_profile and not agent_profile.is_verified:
            return Response({"detail": PENDING_MESSAGE}, status=status.HTTP_403_FORBIDDEN)

        token, _ = Token.objects.get_or_create(user=user)
        return Response({"token": token.key, "user": UserSerializer(user).data})


class AgentProfileView(APIView):
    """GET current agent profile (404 if not an agent yet); POST to apply to become one.

    Applying here (for an existing buyer account) goes through the same
    admin-verification gate as choosing "agent" at registration.
    """

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        profile = getattr(request.user, "agent_profile", None)
        if not profile:
            return Response({"detail": "Not registered as an agent yet."}, status=status.HTTP_404_NOT_FOUND)
        return Response(AgentProfileSerializer(profile).data)

    def post(self, request):
        profile, created = AgentProfile.objects.get_or_create(user=request.user)
        # Only touch agency_name/phone — is_verified is admin-controlled only.
        serializer = AgentProfileSerializer(profile, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(
            {**serializer.data, "pending": not profile.is_verified, "message": None if profile.is_verified else PENDING_MESSAGE},
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )
