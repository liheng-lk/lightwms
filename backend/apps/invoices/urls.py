"""
URL configuration for invoices app.
"""
from django.urls import path

from .advanced_views import (
    InvoiceListCreateView,
    InvoiceExportView,
    ReimbursementExcelExportView,
)
from .hardened_views import (
    InvoiceDetailView,
    InvoiceBatchStatusUpdateView,
    InvoiceBatchDeleteView,
)
from .metadata_views import InvoiceUploadersView, MonthlyInvoiceDashboardView
from .permission_views import (
    InvoiceStatusUpdateView,
    InvoiceCategoriesView,
    InvoiceMonthsView,
)
from .private_views import PrivateInvoiceFileView, PrivateInvoiceAttachmentView
from .batch_views import InvoiceBatchUploadView
from .announcement_views import InvoiceAnnouncementListCreateView, InvoiceAnnouncementDetailView, PrivateAnnouncementImageView
from .ocr_views import InvoiceOCRView
from .category_views import InvoiceCategoryListCreateView, InvoiceCategoryDetailView

urlpatterns = [
    path('invoices/', InvoiceListCreateView.as_view(), name='invoice-list-create'),
    path('invoices/batch-upload/', InvoiceBatchUploadView.as_view(), name='invoice-batch-upload'),
    path('invoices/ocr/', InvoiceOCRView.as_view(), name='invoice-ocr'),
    path('invoice-categories/', InvoiceCategoryListCreateView.as_view(), name='invoice-category-list-create'),
    path('invoice-categories/<int:pk>/', InvoiceCategoryDetailView.as_view(), name='invoice-category-detail'),
    path('invoice-announcements/', InvoiceAnnouncementListCreateView.as_view(), name='invoice-announcement-list-create'),
    path('invoice-announcements/<int:pk>/', InvoiceAnnouncementDetailView.as_view(), name='invoice-announcement-detail'),
    path('private-media/invoice-attachments/<str:filename>', PrivateInvoiceAttachmentView.as_view(), name='private-invoice-attachment'),
    path('private-media/announcements/<str:filename>', PrivateAnnouncementImageView.as_view(), name='private-announcement-image'),
    path('invoices/<int:pk>/', InvoiceDetailView.as_view(), name='invoice-detail'),
    path('invoices/<int:pk>/status/', InvoiceStatusUpdateView.as_view(), name='invoice-status-update'),
    path('invoices/batch/status/', InvoiceBatchStatusUpdateView.as_view(), name='invoice-batch-status'),
    path('invoices/batch/delete/', InvoiceBatchDeleteView.as_view(), name='invoice-batch-delete'),
    path('invoices/export/', InvoiceExportView.as_view(), name='invoice-export'),
    path(
        'invoices/export/reimbursement/',
        ReimbursementExcelExportView.as_view(),
        name='invoice-reimbursement-export',
    ),
    path('invoices/categories/', InvoiceCategoriesView.as_view(), name='invoice-categories'),
    path('invoices/months/', InvoiceMonthsView.as_view(), name='invoice-months'),
    path('invoices/uploaders/', InvoiceUploadersView.as_view(), name='invoice-uploaders'),
    path('invoices/dashboard/monthly/', MonthlyInvoiceDashboardView.as_view(), name='invoice-dashboard-monthly'),
    path(
        'private-media/invoices/<path:path>',
        PrivateInvoiceFileView.as_view(),
        name='private-invoice-file',
    ),
]
