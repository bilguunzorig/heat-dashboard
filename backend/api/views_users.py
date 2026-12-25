"""Staff-only user administration."""

from django.contrib.auth import get_user_model  # Active user model.
from rest_framework import generics, permissions, serializers  # Views, permissions, errors.
from rest_framework.exceptions import PermissionDenied  # 403 error.
from rest_framework.response import Response  # Return JSON.
from rest_framework.status import HTTP_201_CREATED  # 201 constant.

from .serializers import AdminUserCreateSerializer, AdminUserSerializer  # User JSON shapes.


class AdminUserListCreateView(generics.ListCreateAPIView):  # GET/POST /api/users/
    permission_classes = [permissions.IsAdminUser]  # Staff only.

    def get_queryset(self):  # Which users are listed.
        return get_user_model().objects.all().order_by("date_joined", "id")  # Oldest first.

    def get_serializer_class(self):  # Pick a serializer by method.
        if self.request.method == "POST":  # Creating a user.
            return AdminUserCreateSerializer  # Needs password.
        return AdminUserSerializer  # Listing users.

    def create(self, request, *args, **kwargs):  # Create a user as staff.
        serializer = self.get_serializer(data=request.data)  # Validate.
        serializer.is_valid(raise_exception=True)  # 400 on bad input.
        user = serializer.save()  # Create.
        return Response(AdminUserSerializer(user).data, status=HTTP_201_CREATED)  # Return the new user.


class AdminUserDetailView(generics.RetrieveUpdateDestroyAPIView):  # GET/PATCH/PUT/DELETE /api/users/{id}/
    queryset = get_user_model().objects.all()  # All users.
    serializer_class = AdminUserSerializer  # Read/update shape.
    permission_classes = [permissions.IsAdminUser]  # Staff only.
    http_method_names = ["get", "patch", "put", "delete", "head", "options"]  # DELETE removes a user.

    def perform_update(self, serializer):  # Safety rules before saving.
        target = serializer.instance  # The user being edited.
        request_user = self.request.user  # The staff member doing it.
        changes = self.request.data  # Submitted fields.

        if target.pk == request_user.pk:  # Editing yourself?
            raise serializers.ValidationError("Өөрийн эрхийг өөрчлөх боломжгүй.")  # "You can't change your own rights."
        if target.is_superuser and not request_user.is_superuser:  # Non-superuser editing a superuser?
            raise PermissionDenied("Супер админы эрхийг өөрчлөх боломжгүй.")  # 403.

        removing_staff = (  # Is this removing staff access?
            "is_staff" in changes  # Field present.
            and not changes.get("is_staff")  # Set to false.
            and target.is_staff  # Target was staff.
        )
        if removing_staff:  # Don't lock everyone out.
            remaining = get_user_model().objects.filter(  # Other active staff...
                is_staff=True, is_active=True
            ).exclude(pk=target.pk).count()  # ...excluding this target.
            if remaining == 0:  # Last one?
                raise serializers.ValidationError("Сүүлийн админы эрхийг хасаж болохгүй.")  # "Can't remove the last admin."

        serializer.save()  # Apply the changes.

    def perform_destroy(self, instance):  # DELETE /api/users/{id}/
        request_user = self.request.user  # The admin doing the removal.
        if instance.pk == request_user.pk:  # Deleting yourself?
            raise serializers.ValidationError("Өөрийгөө устгах боломжгүй.")  # 400: "You can't delete yourself."
        if instance.is_superuser and not request_user.is_superuser:  # Removing a superuser?
            raise PermissionDenied("Супер админыг устгах боломжгүй.")  # 403.
        if instance.is_staff:  # Deleting an admin?
            remaining = get_user_model().objects.filter(  # Other active staff...
                is_staff=True, is_active=True
            ).exclude(pk=instance.pk).count()  # ...excluding this one.
            if remaining == 0:  # Last one?
                raise serializers.ValidationError("Сүүлийн админыг устгах боломжгүй.")  # "Can't delete the last admin."
        instance.delete()  # Remove the account.
