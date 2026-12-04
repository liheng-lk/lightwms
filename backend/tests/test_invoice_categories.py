"""Tests for administrator-managed invoice category dictionary."""
import pytest
from rest_framework.test import APIClient

from apps.invoices.models import InvoiceCategory
from apps.users.models import User, UserRole


@pytest.mark.django_db
def test_super_admin_can_add_and_disable_invoice_category():
    admin = User.objects.create_user(
        username='invoice_category_admin', password='testpass123',
        role=UserRole.SUPER_ADMIN,
    )
    client = APIClient()
    client.force_authenticate(user=admin)
    created = client.post('/api/v1/invoice-categories/', {
        'name': '实验室设备运输费',
        'description': '设备运输和搬运费用',
    }, format='json')
    assert created.status_code == 201
    category_id = created.data['id']
    assert InvoiceCategory.objects.get(pk=category_id).name == '实验室设备运输费'

    deleted = client.delete(f'/api/v1/invoice-categories/{category_id}/')
    assert deleted.status_code == 204
    category = InvoiceCategory.objects.get(pk=category_id)
    assert category.is_active is False


@pytest.mark.django_db
def test_item_manager_cannot_manage_invoice_categories():
    manager = User.objects.create_user(
        username='invoice_category_manager', password='testpass123',
        role=UserRole.ITEM_MANAGER,
    )
    client = APIClient()
    client.force_authenticate(user=manager)
    response = client.post('/api/v1/invoice-categories/', {'name': '未授权类别'}, format='json')
    assert response.status_code == 403
