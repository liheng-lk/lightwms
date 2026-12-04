"""Batch invoice registration and per-invoice supporting attachments."""
import json
import os
import uuid
from datetime import datetime
from decimal import Decimal, InvalidOperation
from pathlib import Path

from django.conf import settings
from django.db import transaction
from django.utils import timezone
from rest_framework import status
from rest_framework.parsers import MultiPartParser, FormParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from core.permissions import IsItemManagerOrSuperAdmin
from core.exceptions import BusinessConflictError
from .models import Invoice, InvoiceAttachment
from .serializers import InvoiceSerializer
from .services import InvoiceService


ALLOWED_DOCUMENT_EXTENSIONS = {'.pdf', '.jpg', '.jpeg', '.png'}
MAX_DOCUMENT_SIZE = 10 * 1024 * 1024
MAX_BATCH_FILES = 30


def _store_supporting_file(upload, invoice_id, sequence, attachment_type=''):
    original = Path(upload.name or 'attachment').name[:255]
    extension = Path(original).suffix.lower()
    if extension not in ALLOWED_DOCUMENT_EXTENSIONS:
        raise ValueError(f'不支持的附件格式：{original}')
    if upload.size > MAX_DOCUMENT_SIZE:
        raise ValueError(f'附件超过 10MB：{original}')
    now = timezone.now()
    relative_dir = Path('invoices') / 'attachments' / now.strftime('%Y') / now.strftime('%m')
    absolute_dir = Path(settings.MEDIA_ROOT) / relative_dir
    absolute_dir.mkdir(parents=True, exist_ok=True)
    stored_name = f'{invoice_id}_{sequence}_{uuid.uuid4().hex}{extension}'
    destination = absolute_dir / stored_name
    with destination.open('wb') as target:
        for chunk in upload.chunks():
            target.write(chunk)
    return (relative_dir / stored_name).as_posix(), original


class InvoiceBatchUploadView(APIView):
    """Create multiple independent invoices for one item/one purchase event.

    Multipart fields:
      files: repeated invoice files
      amounts: JSON array aligned with files
      attachments_<index>: optional repeated supporting files for that invoice
      attachment_types_<index>: optional JSON array aligned with attachments
    """

    permission_classes = [IsAuthenticated, IsItemManagerOrSuperAdmin]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        files = request.FILES.getlist('files')
        if not files:
            return Response({'message': '请至少选择一张发票'}, status=status.HTTP_400_BAD_REQUEST)
        if len(files) > MAX_BATCH_FILES:
            return Response({'message': f'一次最多上传 {MAX_BATCH_FILES} 张发票'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            amounts = json.loads(request.data.get('amounts', '[]'))
        except (TypeError, ValueError):
            return Response({'message': '发票金额列表格式错误'}, status=status.HTTP_400_BAD_REQUEST)
        if not isinstance(amounts, list) or len(amounts) != len(files):
            return Response({'message': '每张发票都需要对应一个金额，金额数量必须与发票数量一致'}, status=status.HTTP_400_BAD_REQUEST)

        parsed_amounts = []
        try:
            for value in amounts:
                amount = Decimal(str(value))
                if not amount.is_finite() or amount < 0:
                    raise InvalidOperation
                parsed_amounts.append(amount.quantize(Decimal('0.01')))
        except (InvalidOperation, TypeError, ValueError):
            return Response({'message': '发票金额必须是有效的非负金额'}, status=status.HTTP_400_BAD_REQUEST)

        name = str(request.data.get('name', '')).strip()
        category = str(request.data.get('category', '')).strip()
        if not name or not category:
            return Response({'message': '物品/采购名称和类别不能为空'}, status=status.HTTP_400_BAD_REQUEST)

        created = []
        stored_attachment_paths = []
        ip = getattr(request, 'client_ip', request.META.get('REMOTE_ADDR', ''))
        user_agent = getattr(request, 'user_agent', request.META.get('HTTP_USER_AGENT', ''))
        try:
            with transaction.atomic():
                for index, (upload, amount) in enumerate(zip(files, parsed_amounts)):
                    invoice = InvoiceService.create(
                        name=name,
                        amount=amount,
                        category=category,
                        custom_type=str(request.data.get('custom_type', '')),
                        project=str(request.data.get('project', '')),
                        item_id=int(request.data.get('item_id')) if request.data.get('item_id') else None,
                        file=upload,
                        filename=upload.name,
                        operator=request.user,
                        ip=ip,
                        user_agent=user_agent,
                    )
                    created.append(invoice)

                    attachments = request.FILES.getlist(f'attachments_{index}')
                    if len(attachments) > 20:
                        raise ValueError(f'第 {index + 1} 张发票最多关联 20 份附件')
                    raw_types = request.data.get(f'attachment_types_{index}', '[]')
                    try:
                        attachment_types = json.loads(raw_types)
                    except (TypeError, ValueError):
                        attachment_types = []
                    for sequence, attachment in enumerate(attachments, start=1):
                        attachment_path, original = _store_supporting_file(
                            attachment, invoice.id, sequence,
                            str(attachment_types[sequence - 1]) if sequence - 1 < len(attachment_types) else '',
                        )
                        stored_attachment_paths.append(attachment_path)
                        InvoiceAttachment.objects.create(
                            invoice=invoice,
                            file=attachment_path,
                            original_filename=original,
                            attachment_type=str(attachment_types[sequence - 1])[:100] if sequence - 1 < len(attachment_types) else '',
                            sequence=sequence,
                            created_by=request.user,
                        )
        except (ValueError, BusinessConflictError) as exc:
            for invoice in created:
                InvoiceService._delete_file(invoice.file)
            for path in stored_attachment_paths:
                try:
                    (Path(settings.MEDIA_ROOT) / path).unlink(missing_ok=True)
                except OSError:
                    pass
            return Response({'message': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception:
            for invoice in created:
                InvoiceService._delete_file(invoice.file)
            for path in stored_attachment_paths:
                try:
                    (Path(settings.MEDIA_ROOT) / path).unlink(missing_ok=True)
                except OSError:
                    pass
            raise

        return Response({
            'count': len(created),
            'total_amount': str(sum((invoice.amount for invoice in created), Decimal('0.00'))),
            'results': InvoiceSerializer(created, many=True).data,
        }, status=status.HTTP_201_CREATED)
