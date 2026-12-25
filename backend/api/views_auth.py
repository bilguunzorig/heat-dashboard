from django.contrib.auth import get_user_model  # Active user model.
from rest_framework import generics, permissions, serializers  # Generic views, permissions, errors.
from rest_framework.response import Response  # Return JSON.
from rest_framework.views import APIView  # Class-based view.
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer  # JWT login serializer.
from rest_framework_simplejwt.tokens import RefreshToken  # Create JWT tokens.
from rest_framework_simplejwt.views import TokenObtainPairView  # JWT login view.

from .serializers import UserRegistrationSerializer  # Sign-up validation.


class EmailTokenObtainPairSerializer(TokenObtainPairSerializer):  # Let users log in with email OR username.
    def validate(self, attrs):  # Rewrite the username before the default check.
        username = attrs.get("username")  # What the user typed.
        if username and "@" in username:  # Looks like an email.
            user = get_user_model().objects.filter(email__iexact=username).first()  # Look up by email.
            if user:  # Found one.
                attrs["username"] = user.get_username()  # Swap in the real username.
        return super().validate(attrs)  # Run the normal login check.


class EmailTokenObtainPairView(TokenObtainPairView):  # Login endpoint using the serializer above.
    serializer_class = EmailTokenObtainPairSerializer  # Use email-aware login.


class UserRegistrationView(generics.GenericAPIView):  # POST /api/auth/register/
    serializer_class = UserRegistrationSerializer  # Sign-up form validation.
    authentication_classes = []  # No login needed.
    permission_classes = [permissions.AllowAny]  # Public endpoint.

    def post(self, request, *args, **kwargs):  # Handle sign-up.
        serializer = self.get_serializer(data=request.data)  # Validate input.
        serializer.is_valid(raise_exception=True)  # 400 on bad input.
        user = serializer.save()  # Create the user.
        refresh = RefreshToken.for_user(user)  # Issue a refresh token.
        return Response(  # Return tokens so the user is logged in immediately.
            {"refresh": str(refresh), "access": str(refresh.access_token)},  # Token pair.
            status=201,  # Created.
        )


class CurrentUserView(APIView):  # GET /api/auth/me/
    permission_classes = [permissions.IsAuthenticated]  # Must be logged in.

    def get(self, request):  # Return the current user.
        return Response(  # JSON body.
            {
                "is_staff": request.user.is_staff,  # Admin/staff flag.
                "email": request.user.email,  # Email.
                "username": request.user.get_username(),  # Username.
            }
        )
