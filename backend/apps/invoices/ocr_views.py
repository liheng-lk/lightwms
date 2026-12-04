"""Local invoice OCR: native PDF text first, Tesseract fallback for scans/photos."""
import io
import re
from decimal import Decimal, InvalidOperation
from pathlib import Path

import fitz
import pytesseract
from PIL import Image, ImageOps
from rest_framework import status
from rest_framework.parsers import MultiPartParser, FormParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from core.permissions import IsItemManagerOrSuperAdmin


MAX_OCR_FILE_SIZE = 10 * 1024 * 1024
MAX_PDF_PAGES = 8
ALLOWED_EXTENSIONS = {'.pdf', '.jpg', '.jpeg', '.png'}


def _extract_text(upload):
    extension = Path(upload.name or '').suffix.lower()
    if extension not in ALLOWED_EXTENSIONS:
        raise ValueError('OCR 仅支持 PDF、JPG、JPEG、PNG 文件')
    if upload.size > MAX_OCR_FILE_SIZE:
        raise ValueError('OCR 文件不能超过 10MB')

    raw = upload.read()
    upload.seek(0)
    if extension == '.pdf':
        document = fitz.open(stream=raw, filetype='pdf')
        if document.page_count > MAX_PDF_PAGES:
            raise ValueError(f'单个 PDF 最多识别 {MAX_PDF_PAGES} 页')
        text = '\n'.join(page.get_text('text') for page in document)
        engine = 'pdf-text'
        if len(re.sub(r'\s+', '', text)) < 20 or _extract_invoice_fields(text)['amount'] is None:
            pages = []
            for page in document:
                pixmap = page.get_pixmap(matrix=fitz.Matrix(2, 2), alpha=False)
                image = Image.open(io.BytesIO(pixmap.tobytes('png')))
                pages.append(pytesseract.image_to_string(image, lang='chi_sim+eng'))
            text = '\n'.join(pages)
            engine = 'tesseract'
        document.close()
        return text, engine

    image = Image.open(io.BytesIO(raw))
    image = ImageOps.exif_transpose(image).convert('RGB')
    if image.width * image.height > 40_000_000:
        raise ValueError('图片分辨率过高，请压缩后重新上传')
    return pytesseract.image_to_string(image, lang='chi_sim+eng'), 'tesseract'


def _extract_invoice_fields(text):
    compact = re.sub(r'[，,](?=\d{3}(?:\D|$))', '', text)
    amount_patterns = [
        r'价税合计[^\d]{0,30}([0-9]+\.[0-9]{2})',
        r'小写[^\d]{0,30}([0-9]+\.[0-9]{2})',
        r'合计金额[^\d]{0,30}([0-9]+\.[0-9]{2})',
        r'金额合计[^\d]{0,30}([0-9]+\.[0-9]{2})',
    ]
    amount = None
    for pattern in amount_patterns:
        match = re.search(pattern, compact, re.IGNORECASE)
        if match:
            try:
                amount = Decimal(match.group(1)).quantize(Decimal('0.01'))
                break
            except InvalidOperation:
                pass

    number_match = re.search(r'(?:发票号码|票据号码)\s*[:：]?\s*([0-9]{8,20})', text)
    date_match = re.search(r'(20\d{2})[年/-](\d{1,2})[月/-](\d{1,2})日?', text)
    issue_date = None
    if date_match:
        issue_date = f'{date_match.group(1)}-{int(date_match.group(2)):02d}-{int(date_match.group(3)):02d}'
    return {
        'amount': str(amount) if amount is not None else None,
        'invoice_number': number_match.group(1) if number_match else None,
        'issue_date': issue_date,
        'confidence': 0.9 if amount is not None else 0.0,
        'needs_manual_confirmation': True,
    }


class InvoiceOCRView(APIView):
    permission_classes = [IsAuthenticated, IsItemManagerOrSuperAdmin]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        upload = request.FILES.get('file')
        if not upload:
            return Response({'message': '请上传待识别的发票文件'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            text, engine = _extract_text(upload)
            fields = _extract_invoice_fields(text)
        except ValueError as exc:
            return Response({'message': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as exc:
            # OCR failures are recoverable; users can still type the amount manually.
            return Response({
                'message': '文件解析失败，请手动填写金额',
                'error_type': type(exc).__name__,
                'needs_manual_confirmation': True,
            }, status=status.HTTP_200_OK)
        return Response({
            **fields,
            'engine': engine,
            'text_excerpt': text[:1200],
            'needs_manual_confirmation': True,
        }, status=status.HTTP_200_OK)
