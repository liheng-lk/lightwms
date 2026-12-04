"""Invoice metadata endpoints used by filters."""
from decimal import Decimal

from django.db.models import Count, Sum
from django.utils import timezone
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from rest_framework.permissions import IsAuthenticated
from core.permissions import IsItemManagerOrSuperAdmin
from .models import Invoice


class InvoiceUploadersView(APIView):
    """Return users who have uploaded at least one invoice."""

    permission_classes = [IsItemManagerOrSuperAdmin]

    def get(self, request):
        rows = (
            Invoice.objects.exclude(created_by_id=None)
            .values('created_by_id', 'created_by__username')
            .distinct()
            .order_by('created_by__username', 'created_by_id')
        )
        return Response(
            [
                {'id': row['created_by_id'], 'username': row['created_by__username']}
                for row in rows
            ],
            status=status.HTTP_200_OK,
        )


class MonthlyInvoiceDashboardView(APIView):
    """Current-month invoice and reimbursement summary for the dashboard."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        month = timezone.localdate().strftime('%Y-%m')
        invoices = Invoice.objects.filter(registered_month=month)
        totals = invoices.aggregate(
            total_count=Count('id'),
            total_amount=Sum('amount'),
        )
        pending = invoices.filter(status='pending').aggregate(
            count=Count('id'), amount=Sum('amount')
        )
        reimbursed = invoices.filter(status='reimbursed').aggregate(
            count=Count('id'), amount=Sum('amount')
        )
        rejected = invoices.filter(status='rejected').aggregate(
            count=Count('id'), amount=Sum('amount')
        )
        uploaders = list(
            invoices.values('created_by_id', 'created_by__username')
            .annotate(count=Count('id'), amount=Sum('amount'))
            .order_by('-count', 'created_by__username')
        )

        def money(value):
            return str(value if value is not None else Decimal('0.00'))

        return Response({
            'month': month,
            'total_count': totals['total_count'] or 0,
            'total_amount': money(totals['total_amount']),
            'pending_count': pending['count'] or 0,
            'pending_amount': money(pending['amount']),
            'reimbursed_count': reimbursed['count'] or 0,
            'reimbursed_amount': money(reimbursed['amount']),
            'rejected_count': rejected['count'] or 0,
            'rejected_amount': money(rejected['amount']),
            'uploaders': [
                {
                    'user_id': row['created_by_id'],
                    'username': row['created_by__username'] or '未知用户',
                    'count': row['count'],
                    'amount': money(row['amount']),
                }
                for row in uploaders
            ],
        }, status=status.HTTP_200_OK)
