"""Authenticated access to private invoice attachments."""
from __future__ import annotations

import mimetypes
from pathlib import PurePosixPath

from django.http import FileResponse, Http404
from rest_framework.views import APIView

from core.permissions import IsItemManagerOrSuperAdmin

from .models import Invoice, InvoiceAttachment
from .hardened_views import _resolve_invoice_file


class PrivateInvoiceFileView(APIView):
    """Serve one registered invoice attachment after RBAC checks.

    The URL uses the stored invoice-relative path so the existing frontend media
    route can transparently upgrade invoice files from public to authenticated
    access.  The database lookup is exact: an arbitrary file sitting in the
    media volume is never downloadable through this endpoint.
    """

    permission_classes = [IsItemManagerOrSuperAdmin]

    def get(self, request, path: str):
        clean = PurePosixPath(str(path or ''))
        if clean.is_absolute() or '..' in clean.parts or not clean.parts:
            raise Http404

        storage_path = f"invoices/{clean.as_posix()}"
        try:
            invoice = Invoice.objects.only(
                'id', 'file', 'original_filename'
            ).get(file=storage_path)
        except Invoice.DoesNotExist as exc:
            raise Http404 from exc

        resolved = _resolve_invoice_file(invoice.file)
        if not resolved.exists() or not resolved.is_file():
            raise Http404

        content_type = (
            mimetypes.guess_type(invoice.original_filename or invoice.file)[0]
            or 'application/octet-stream'
        )
        response = FileResponse(
            resolved.open('rb'),
            as_attachment=False,
            filename=invoice.original_filename or resolved.name,
            content_type=content_type,
        )
        response['Cache-Control'] = 'private, no-store'
        response['X-Content-Type-Options'] = 'nosniff'
        response['X-Robots-Tag'] = 'noindex, nofollow'
        return response


class PrivateInvoiceAttachmentView(APIView):
    """Serve an invoice's supporting document only through its owning invoice."""

    permission_classes = [IsItemManagerOrSuperAdmin]

    def get(self, request, filename: str):
        if '/' in filename or '\\\\' in filename or filename in ('.', '..'):
            raise Http404
        try:
            attachment = InvoiceAttachment.objects.select_related('invoice').get(
                file__endswith=f'/{filename}'
            )
        except InvoiceAttachment.DoesNotExist as exc:
            raise Http404 from exc
        resolved = _resolve_invoice_file(attachment.file)
        if not resolved.exists() or not resolved.is_file():
            raise Http404
        content_type = mimetypes.guess_type(attachment.original_filename)[0] or 'application/octet-stream'
        response = FileResponse(
            resolved.open('rb'),
            as_attachment=False,
            filename=attachment.original_filename,
            content_type=content_type,
        )
        response['Cache-Control'] = 'private, no-store'
        response['X-Content-Type-Options'] = 'nosniff'
        response['X-Robots-Tag'] = 'noindex, nofollow'
        return response
