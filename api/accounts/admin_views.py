from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdminRole

from .admin_serializers import AdminStaffSerializer
from .models import User


class AdminStaffListView(APIView):
    permission_classes = [IsAdminRole]

    def get(self, request):
        staff = User.objects.exclude(role=User.Role.ADMIN).order_by("email")
        return Response(AdminStaffSerializer(staff, many=True).data)

    def post(self, request):
        serializer = AdminStaffSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class AdminStaffDetailView(APIView):
    permission_classes = [IsAdminRole]

    def patch(self, request, pk):
        user = get_object_or_404(User, pk=pk)
        serializer = AdminStaffSerializer(user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    def delete(self, request, pk):
        user = get_object_or_404(User, pk=pk)
        user.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
