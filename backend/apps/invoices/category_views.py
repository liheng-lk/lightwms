"""Admin-managed invoice/expense category dictionary."""
from django.http import Http404
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from core.permissions import IsSuperAdmin
from .models import InvoiceCategory


def _data(category):
    return {
        'id': category.id,
        'name': category.name,
        'description': category.description,
        'is_active': category.is_active,
        'sort_order': category.sort_order,
        'created_at': category.created_at.isoformat(),
    }


class InvoiceCategoryListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        queryset = InvoiceCategory.objects.filter(is_active=True)
        return Response([_data(row) for row in queryset])

    def post(self, request):
        if not IsSuperAdmin().has_permission(request, self):
            return Response({'message': '仅超级管理员可以管理发票类别'}, status=status.HTTP_403_FORBIDDEN)
        name = str(request.data.get('name', '')).strip()
        if not name:
            return Response({'message': '类别名称不能为空'}, status=status.HTTP_400_BAD_REQUEST)
        if InvoiceCategory.objects.filter(name=name).exists():
            return Response({'message': '该类别已存在'}, status=status.HTTP_409_CONFLICT)
        category = InvoiceCategory.objects.create(
            name=name,
            description=str(request.data.get('description', '')).strip(),
            sort_order=int(request.data.get('sort_order', 0) or 0),
            created_by=request.user,
        )
        return Response(_data(category), status=status.HTTP_201_CREATED)


class InvoiceCategoryDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, pk):
        if not IsSuperAdmin().has_permission(request, self):
            return Response({'message': '仅超级管理员可以管理发票类别'}, status=status.HTTP_403_FORBIDDEN)
        try:
            category = InvoiceCategory.objects.get(pk=pk)
        except InvoiceCategory.DoesNotExist:
            raise Http404
        name = str(request.data.get('name', category.name)).strip()
        if not name:
            return Response({'message': '类别名称不能为空'}, status=status.HTTP_400_BAD_REQUEST)
        if InvoiceCategory.objects.exclude(pk=pk).filter(name=name).exists():
            return Response({'message': '该类别名称已被使用'}, status=status.HTTP_409_CONFLICT)
        category.name = name
        category.description = str(request.data.get('description', category.description)).strip()
        if 'sort_order' in request.data:
            category.sort_order = int(request.data.get('sort_order') or 0)
        category.save()
        return Response(_data(category))

    def delete(self, request, pk):
        if not IsSuperAdmin().has_permission(request, self):
            return Response({'message': '仅超级管理员可以管理发票类别'}, status=status.HTTP_403_FORBIDDEN)
        try:
            category = InvoiceCategory.objects.get(pk=pk)
        except InvoiceCategory.DoesNotExist:
            raise Http404
        # Soft-disable so historical invoices retain their category label.
        category.is_active = False
        category.save(update_fields=['is_active', 'updated_at'])
        return Response(status=status.HTTP_204_NO_CONTENT)
