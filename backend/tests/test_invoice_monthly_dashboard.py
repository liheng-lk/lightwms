"""Monthly invoice summary API tests."""
import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from apps.invoices.models import Invoice, InvoiceStatus
from apps.users.models import User, UserRole


@pytest.mark.django_db
def test_monthly_invoice_dashboard_groups_uploaders_and_reimbursement_totals():
    client = APIClient()
    uploader_a = User.objects.create_user(
        username='uploader_a', password='testpass123', role=UserRole.ITEM_MANAGER,
    )
    uploader_b = User.objects.create_user(
        username='uploader_b', password='testpass123', role=UserRole.ITEM_MANAGER,
    )
    client.force_authenticate(user=uploader_a)
    month = timezone.localdate().strftime('%Y-%m')

    def add_invoice(user, name, amount, state):
        return Invoice.objects.create(
            name=name,
            amount=amount,
            category='采购',
            file=f'invoices/{name}.pdf',
            original_filename=f'{name}.pdf',
            status=state,
            registered_month=month,
            created_by=user,
        )

    add_invoice(uploader_a, 'A-1', '100.00', InvoiceStatus.PENDING)
    add_invoice(uploader_a, 'A-2', '50.00', InvoiceStatus.REIMBURSED)
    add_invoice(uploader_b, 'B-1', '30.00', InvoiceStatus.PENDING)
    add_invoice(uploader_b, 'B-2', '20.00', InvoiceStatus.REJECTED)

    response = client.get('/api/v1/invoices/dashboard/monthly/')
    assert response.status_code == 200
    assert response.data['month'] == month
    assert response.data['total_count'] == 4
    assert response.data['total_amount'] == '200.00'
    assert response.data['pending_count'] == 2
    assert response.data['pending_amount'] == '130.00'
    assert response.data['reimbursed_count'] == 1
    assert response.data['reimbursed_amount'] == '50.00'
    assert response.data['rejected_count'] == 1
    assert response.data['rejected_amount'] == '20.00'
    uploaders = {row['username']: row for row in response.data['uploaders']}
    assert uploaders['uploader_a']['count'] == 2
    assert uploaders['uploader_a']['amount'] == '150.00'
    assert uploaders['uploader_b']['count'] == 2
    assert uploaders['uploader_b']['amount'] == '50.00'
