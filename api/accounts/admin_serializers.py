from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from .models import User


class AdminStaffSerializer(serializers.ModelSerializer):
    password = serializers.CharField(
        write_only=True, required=True, validators=[validate_password]
    )

    class Meta:
        model = User
        fields = ["id", "email", "role", "is_active", "password"]
        extra_kwargs = {"is_active": {"required": False}}

    def create(self, validated_data):
        return User.objects.create_user(
            email=validated_data["email"],
            password=validated_data["password"],
            role=validated_data.get("role", User.Role.RECEPTIONIST),
        )


class AdminStaffUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["is_active", "role"]
