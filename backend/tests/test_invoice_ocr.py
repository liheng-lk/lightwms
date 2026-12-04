"""OCR field parsing regression tests."""
from decimal import Decimal

from apps.invoices.ocr_views import _extract_invoice_fields


def test_invoice_ocr_extracts_vat_total_invoice_number_and_date():
    text = '''
    增值税电子普通发票
    发票号码：12345678901234567890
    开票日期：2026年12月04日
    价税合计（小写） ¥1,286.50
    '''
    result = _extract_invoice_fields(text)
    assert result['amount'] == '1286.50'
    assert result['invoice_number'] == '12345678901234567890'
    assert result['issue_date'] == '2026-12-04'
    assert result['needs_manual_confirmation'] is True


def test_invoice_ocr_returns_no_amount_when_no_reliable_total_is_present():
    result = _extract_invoice_fields('增值税电子发票 发票号码：123456789012')
    assert result['amount'] is None
    assert result['confidence'] == 0.0
    assert result['needs_manual_confirmation'] is True
