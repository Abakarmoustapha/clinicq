from rest_framework import serializers

from .models import Provider, Service, WorkingHours


class AdminServiceSerializer(serializers.ModelSerializer):
    class Meta:
        model = Service
        fields = ["id", "name", "slot_minutes", "is_active"]


class AdminWorkingHoursSerializer(serializers.ModelSerializer):
    class Meta:
        model = WorkingHours
        fields = ["id", "provider", "weekday", "start_time", "end_time"]
        extra_kwargs = {"provider": {"required": False}}


class AdminProviderSerializer(serializers.ModelSerializer):
    services = serializers.PrimaryKeyRelatedField(
        many=True, queryset=Service.objects.all()
    )
    working_hours = AdminWorkingHoursSerializer(many=True, read_only=True)

    class Meta:
        model = Provider
        fields = ["id", "name", "is_active", "services", "working_hours", "user"]
        extra_kwargs = {"user": {"required": False, "allow_null": True}}
