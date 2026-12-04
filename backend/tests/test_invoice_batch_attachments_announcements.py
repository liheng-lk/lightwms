"""Tests for multi-invoice upload, invoice-linked attachments and guidance posts."""
import io
import zipfile
from pathlib import Path

import pytest
from django.conf import settings
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APIClient

from apps.invoices.models import Invoice, InvoiceAttachment, InvoiceAnnouncement
from apps.users.models import User, UserRole


@pytest.fixture
def invoice_admin(db):
    return User.objects.create_user(
        username='invoice_batch_admin', password='testpass123',
        role=UserRole.SUPER_ADMIN, is_active=True,
    )


@pytest.fixture
def invoice_manager(db):
    return User.objects.create_user(
        username='invoice_batch_manager', password='testpass123',
        role=UserRole.ITEM_MANAGER, is_active=True,
    )


@pytest.fixture
def invoice_reader(db):
    return User.objects.create_user(
        username='invoice_batch_reader', password='testpass123',
        role=UserRole.READ_ONLY_USER, is_active=True,
    )


def pdf(name):
    return SimpleUploadedFile(name, b'%PDF-1.4 sample', content_type='application/pdf')


@pytest.mark.django_db
def test_batch_upload_creates_separate_invoices_and_attaches_supporting_files(invoice_manager, tmp_path, settings):
    settings.MEDIA_ROOT = tmp_path
    client = APIClient()
    client.force_authenticate(user=invoice_manager)
    payload = {
        'name': '高性能计算工作站',
        'category': '设备',
        'amounts': '["15000.00", "5000.00"]',
        'files': [pdf('invoice-a.pdf'), pdf('invoice-b.pdf')],
        'attachments_0': [pdf('contract.pdf'), pdf('delivery.pdf')],
        'attachment_types_0': '["采购合同", "送货单"]',
        'attachments_1': [pdf('acceptance.pdf')],
        'attachment_types_1': '["验收单"]',
    }
    response = client.post('/api/v1/invoices/batch-upload/', payload, format='multipart')
    assert response.status_code == 201, response.data
    assert response.data['count'] == 2
    assert response.data['total_amount'] == '20000.00'
    invoices = list(Invoice.objects.filter(name='高性能计算工作站').order_by('id'))
    assert len(invoices) == 2
    assert [str(row.amount) for row in invoices] == ['15000.00', '5000.00']
    assert invoices[0].attachments.count() == 2
    assert invoices[1].attachments.count() == 1
    assert list(invoices[0].attachments.values_list('sequence', flat=True)) == [1, 2]


@pytest.mark.django_db
def test_batch_upload_requires_amount_for_each_invoice(invoice_manager):
    client = APIClient()
    client.force_authenticate(user=invoice_manager)
    response = client.post('/api/v1/invoices/batch-upload/', {
        'name': '测试物品',
        'category': '设备',
        'amounts': '["10.00"]',
        'files': [pdf('one.pdf'), pdf('two.pdf')],
    }, format='multipart')
    assert response.status_code == 400
    assert Invoice.objects.count() == 0


@pytest.mark.django_db
def test_ordinary_user_cannot_batch_upload_invoices(invoice_reader):
    client = APIClient()
    client.force_authenticate(user=invoice_reader)
    response = client.post('/api/v1/invoices/batch-upload/', {
        'name': '测试物品',
        'category': '设备',
        'amounts': '["10.00"]',
        'files': [pdf('one.pdf')],
    }, format='multipart')
    assert response.status_code == 403


@pytest.mark.django_db
def test_superadmin_can_publish_image_announcement_and_users_can_read(invoice_admin, invoice_reader, tmp_path, settings):
    settings.MEDIA_ROOT = tmp_path
    admin_client = APIClient()
    admin_client.force_authenticate(user=invoice_admin)
    image = SimpleUploadedFile('notice.png', b'not-real-but-upload-bytes', content_type='image/png')
    created = admin_client.post('/api/v1/invoice-announcements/', {
        'title': '交通费报销注意事项',
        'content': '请保留每段行程单。',
        'is_pinned': 'true',
        'image': image,
    }, format='multipart')
    assert created.status_code == 201, created.data
    assert InvoiceAnnouncement.objects.filter(title='交通费报销注意事项', is_active=True).exists()

    reader_client = APIClient()
    reader_client.force_authenticate(user=invoice_reader)
    listed = reader_client.get('/api/v1/invoice-announcements/')
    assert listed.status_code == 200
    assert listed.data[0]['title'] == '交通费报销注意事项'
    assert listed.data[0]['is_pinned'] is True


@pytest.mark.django_db
def test_non_admin_cannot_publish_announcement(invoice_manager):
    client = APIClient()
    client.force_authenticate(user=invoice_manager)
    response = client.post('/api/v1/invoice-announcements/', {
        'title': '不应允许发布',
        'content': '普通用户不能发布公告',
    }, format='multipart')
    assert response.status_code == 403
    assert InvoiceAnnouncement.objects.count() == 0


@pytest.mark.django_db
def test_invoice_export_is_flat_and_keeps_attachment_names_linked(invoice_admin, tmp_path, settings):
    settings.MEDIA_ROOT = tmp_path
    invoice_client = APIClient()
    invoice_client.force_authenticate(user=invoice_admin)
    created = invoice_client.post('/api/v1/invoices/batch-upload/', {
        'name': '工作站',
        'category': '设备',
        'amounts': '["1200.00"]',
        'files': [pdf('invoice-original.pdf')],
        'attachments_0': [pdf('purchase-contract.pdf'), pdf('delivery-note.pdf')],
        'attachment_types_0': '["采购合同", "送货单"]',
    }, format='multipart')
    assert created.status_code == 201, created.data
    invoice = Invoice.objects.get()
    response = invoice_client.get('/api/v1/invoices/export/')
    assert response.status_code == 200
    with zipfile.ZipFile(io.BytesIO(response.content)) as archive:
        names = archive.namelist()
    assert '工作站-发票01.pdf' in names
    assert '工作站-发票01-附件01-采购合同.pdf' in names
    assert '工作站-发票01-附件02-送货单.pdf' in names
    assert all('/' not in name for name in names)
