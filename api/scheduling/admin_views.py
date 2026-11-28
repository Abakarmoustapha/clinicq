from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdminRole

from .admin_serializers import (
    AdminProviderSerializer,
    AdminServiceSerializer,
    AdminWorkingHoursSerializer,
)
from .models import Provider, Service, WorkingHours


class AdminServiceListView(APIView):
    permission_classes = [IsAdminRole]

    def get(self, request):
        services = Service.objects.all()
        return Response(AdminServiceSerializer(services, many=True).data)

    def post(self, request):
        serializer = AdminServiceSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class AdminServiceDetailView(APIView):
    permission_classes = [IsAdminRole]

    def get_object(self, pk):
        return get_object_or_404(Service, pk=pk)

    def patch(self, request, pk):
        service = self.get_object(pk)
        serializer = AdminServiceSerializer(service, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    def delete(self, request, pk):
        service = self.get_object(pk)
        service.is_active = False
        service.save(update_fields=["is_active"])
        return Response(status=status.HTTP_204_NO_CONTENT)


class AdminProviderListView(APIView):
    permission_classes = [IsAdminRole]

    def get(self, request):
        providers = Provider.objects.prefetch_related("services", "working_hours").all()
        return Response(AdminProviderSerializer(providers, many=True).data)

    def post(self, request):
        serializer = AdminProviderSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class AdminProviderDetailView(APIView):
    permission_classes = [IsAdminRole]

    def get_object(self, pk):
        return get_object_or_404(
            Provider.objects.prefetch_related("services", "working_hours"), pk=pk
        )

    def patch(self, request, pk):
        provider = self.get_object(pk)
        serializer = AdminProviderSerializer(provider, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    def delete(self, request, pk):
        provider = self.get_object(pk)
        provider.is_active = False
        provider.save(update_fields=["is_active"])
        return Response(status=status.HTTP_204_NO_CONTENT)


class AdminWorkingHoursListView(APIView):
    permission_classes = [IsAdminRole]

    def get(self, request):
        provider_id = request.query_params.get("provider")
        qs = WorkingHours.objects.all()
        if provider_id:
            qs = qs.filter(provider_id=provider_id)
        return Response(AdminWorkingHoursSerializer(qs, many=True).data)

    def post(self, request):
        serializer = AdminWorkingHoursSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class AdminWorkingHoursDetailView(APIView):
    permission_classes = [IsAdminRole]

    def patch(self, request, pk):
        hours = get_object_or_404(WorkingHours, pk=pk)
        serializer = AdminWorkingHoursSerializer(hours, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    def delete(self, request, pk):
        hours = get_object_or_404(WorkingHours, pk=pk)
        hours.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
