'use client';

import { useEffect, useRef, useState } from 'react';
import { FileText, Paperclip, Plus, X, Upload } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useCreateInvoiceBatch } from '@/lib/hooks/use-invoices';
import { useItems } from '@/lib/hooks/use-items';
import { apiFetch } from '@/lib/api/client';

const ACCEPT = '.pdf,.jpg,.jpeg,.png';
const ALLOWED = new Set(['application/pdf', 'image/jpeg', 'image/png']);
const FALLBACK_CATEGORIES = ['采购', '办公用品', '设备', '耗材', '服务', '维修', '交通费', '快递费', '比赛报名费', '会议费', '其他'];

type SelectedInvoice = { file: File; amount: string; attachments: File[]; ocrState: 'recognizing' | 'recognized' | 'manual' };

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

export function InvoiceBatchForm({ open, onOpenChange, onSuccess }: Props) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState('采购');
  const [categories, setCategories] = useState<string[]>(FALLBACK_CATEGORIES);
  const [customType, setCustomType] = useState('');
  const [project, setProject] = useState('');
  const [itemId, setItemId] = useState('');
  const [entries, setEntries] = useState<SelectedInvoice[]>([]);
  const [error, setError] = useState('');
  const invoiceInput = useRef<HTMLInputElement>(null);
  const mutation = useCreateInvoiceBatch();
  const { data: itemsData } = useItems({ page: 1, page_size: 100 });

  useEffect(() => {
    if (open) {
      setName(''); setCategory('采购'); setCustomType(''); setProject('');
      apiFetch<Array<{id:number;name:string}>>('/invoice-categories/').then((rows) => {
        if (rows.length) { setCategories(rows.map((row) => row.name)); setCategory((current) => rows.some((row) => row.name === current) ? current : rows[0].name); }
      }).catch(() => setCategories(FALLBACK_CATEGORIES));
      setItemId(''); setEntries([]); setError('');
      if (invoiceInput.current) invoiceInput.current.value = '';
    }
  }, [open]);

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    const incoming = Array.from(list);
    const invalid = incoming.find((file) => !ALLOWED.has(file.type) || file.size > 10 * 1024 * 1024);
    if (invalid) {
      setError(`文件格式不支持或超过 10MB：${invalid.name}`);
      return;
    }
    setError('');
    const newEntries = incoming.map((file) => ({ file, amount: '0.00', attachments: [], ocrState: 'recognizing' as const }));
    setEntries((old) => {
      const combined = [...old, ...newEntries];
      if (combined.length > 30) {
        setError('一次最多登记 30 张发票');
        return old;
      }
      return combined;
    });
    if (invoiceInput.current) invoiceInput.current.value = '';
    incoming.forEach(async (file) => {
      const form = new FormData();
      form.append('file', file);
      try {
        const result = await apiFetch<{ amount: string | null; needs_manual_confirmation?: boolean }>('/invoices/ocr/', { method: 'POST', body: form });
        setEntries((old) => old.map((entry) => entry.file === file
          ? { ...entry, amount: result.amount ?? entry.amount, ocrState: result.amount ? 'recognized' : 'manual' }
          : entry));
      } catch {
        setEntries((old) => old.map((entry) => entry.file === file ? { ...entry, ocrState: 'manual' } : entry));
      }
    });
  };

  const updateEntry = (index: number, patch: Partial<SelectedInvoice>) => {
    setEntries((old) => old.map((entry, i) => i === index ? { ...entry, ...patch } : entry));
  };

  const submit = () => {
    if (!name.trim() || !category || !entries.length) {
      setError('请填写物品/采购名称、费用类别，并至少选择一张发票');
      return;
    }
    if (entries.some((entry) => !entry.amount || Number(entry.amount) < 0 || !Number.isFinite(Number(entry.amount)))) {
      setError('请检查每张发票的金额');
      return;
    }
    mutation.mutate({
      name: name.trim(), category, custom_type: customType, project,
      item_id: itemId ? Number(itemId) : null,
      files: entries.map((entry) => ({
        file: entry.file, amount: entry.amount, attachments: entry.attachments,
        attachmentTypes: entry.attachments.map((file) => file.name.replace(/\\.[^.]+$/, '')),
      })),
    }, {
      onSuccess: () => { onOpenChange(false); onSuccess?.(); },
      onError: (err) => setError(err.message || '批量登记失败，请检查文件后重试'),
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[680px]">
        <DialogHeader><DialogTitle>批量登记发票</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>物品 / 采购事项名称 *</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="例如：高性能计算工作站" />
            <p className="text-xs text-muted-foreground">同一件物品分多张开票时，在这里统一关联到同一物品或采购事项。</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>费用类别 *</Label>
              <select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={category} onChange={(e) => setCategory(e.target.value)}>
                {categories.map((value) => <option key={value}>{value}</option>)}
              </select>
            </div>
            <div className="space-y-2">
              <Label>关联已有物品（可选）</Label>
              <select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={itemId} onChange={(e) => { const value = e.target.value; setItemId(value); const selected = (itemsData?.results || []).find((item) => String(item.id) === value); if (selected) setName(selected.name); }}>
                <option value="">不关联已有物品</option>
                {(itemsData?.results || []).map((item) => <option key={item.id} value={String(item.id)}>{item.name} · {item.quantity} {item.unit}</option>)}
              </select>
            </div>
            <div className="space-y-2">
              <Label>自定义类型</Label>
              <Input value={customType} onChange={(e) => setCustomType(e.target.value)} placeholder="可选" />
            </div>
            <div className="space-y-2">
              <Label>项目</Label>
              <Input value={project} onChange={(e) => setProject(e.target.value)} placeholder="可选" />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>发票文件 *</Label>
              <span className="text-xs text-muted-foreground">最多 30 张，PDF / JPG / PNG</span>
            </div>
            <input ref={invoiceInput} type="file" accept={ACCEPT} multiple className="hidden" onChange={(e) => addFiles(e.target.files)} />
            <Button type="button" variant="outline" className="w-full" onClick={() => invoiceInput.current?.click()}>
              <Upload className="mr-2 h-4 w-4" />多选上传发票
            </Button>
          </div>

          {entries.map((entry, index) => (
            <div key={`${entry.file.name}-${index}`} className="space-y-3 rounded-lg border p-3">
              <div className="flex items-start gap-2">
                <FileText className="mt-2 h-4 w-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{entry.file.name}</p>
                  <p className="text-xs text-muted-foreground">{(entry.file.size / 1024 / 1024).toFixed(2)} MB · {entry.ocrState === 'recognizing' ? '正在识别金额…' : entry.ocrState === 'recognized' ? 'OCR 已提取金额，请核对' : '请手动确认金额'}</p>
                </div>
                <Button type="button" variant="ghost" size="icon" onClick={() => setEntries((old) => old.filter((_, i) => i !== index))}><X className="h-4 w-4" /></Button>
              </div>
              <div className="space-y-1">
                <Label>该张发票金额（元）*</Label>
                <Input type="number" min="0" step="0.01" value={entry.amount} onChange={(e) => updateEntry(index, { amount: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label className="flex items-center gap-2"><Paperclip className="h-4 w-4" />对应证明附件（可选）</Label>
                <input
                  id={`invoice-attachments-${index}`}
                  type="file"
                  accept={ACCEPT}
                  multiple
                  className="sr-only"
                  onChange={(e) => {
                    const selected = Array.from(e.target.files || []);
                    if (selected.some((file) => !ALLOWED.has(file.type) || file.size > 10 * 1024 * 1024)) {
                      setError('附件仅支持 PDF/JPG/PNG，单个文件不超过 10MB');
                      e.currentTarget.value = '';
                      return;
                    }
                    updateEntry(index, { attachments: [...entry.attachments, ...selected] });
                    e.currentTarget.value = '';
                  }}
                />
                <label
                  htmlFor={`invoice-attachments-${index}`}
                  className="inline-flex h-9 cursor-pointer items-center justify-center rounded-md border border-input bg-background px-3 text-sm font-medium shadow-sm transition-colors hover:bg-accent hover:text-accent-foreground"
                >
                  <Paperclip className="mr-2 h-4 w-4" />
                  选择证明附件（可选）
                </label>
                <p className="text-xs text-muted-foreground">可多选 PDF、JPG、PNG；每张发票分别上传自己的证明材料，单个文件不超过 10MB。</p>
                {entry.attachments.map((file, attachmentIndex) => (
                  <div key={`${file.name}-${attachmentIndex}`} className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span className="truncate">{String(attachmentIndex + 1).padStart(2, '0')} · {file.name}</span>
                    <button type="button" className="text-destructive" onClick={() => updateEntry(index, { attachments: entry.attachments.filter((_, i) => i !== attachmentIndex) })}>移除</button>
                  </div>
                ))}
              </div>
            </div>
          ))}

          {entries.length > 0 && (
            <div className="flex justify-between rounded-md bg-muted p-3 text-sm">
              <span>发票张数：{entries.length} 张</span>
              <strong>金额合计：¥{entries.reduce((sum, entry) => sum + (Number(entry.amount) || 0), 0).toFixed(2)}</strong>
            </div>
          )}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>取消</Button>
          <Button type="button" onClick={submit} disabled={mutation.isPending}>{mutation.isPending ? '登记中...' : '保存发票登记'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
