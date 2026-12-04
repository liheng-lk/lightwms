'use client';

import { useCallback, useEffect, useState } from 'react';
import { Plus, Tags, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { apiFetch } from '@/lib/api/client';

type Category = { id: number; name: string; description: string; sort_order: number; };

export default function InvoiceCategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try { setCategories(await apiFetch<Category[]>('/invoice-categories/')); }
    catch (e) { setError(e instanceof Error ? e.message : '类别加载失败'); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const create = async () => {
    if (!name.trim()) { setError('请填写类别名称'); return; }
    setBusy(true); setError('');
    try {
      await apiFetch('/invoice-categories/', {
        method: 'POST',
        body: JSON.stringify({ name: name.trim(), description: description.trim() }),
        headers: { 'Content-Type': 'application/json' },
      });
      setName(''); setDescription('');
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : '类别创建失败'); }
    finally { setBusy(false); }
  };

  const remove = async (id: number) => {
    if (!window.confirm('停用该类别？历史发票不会受影响。')) return;
    try { await apiFetch(`/invoice-categories/${id}/`, { method: 'DELETE' }); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : '类别停用失败'); }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-semibold"><Tags className="h-6 w-6" />发票类别管理</h1>
        <p className="mt-1 text-sm text-muted-foreground">超级管理员维护实验室费用类别。类别停用不会修改历史发票；具体报销材料要求通过公告说明，不设置强制审批门槛。</p>
      </div>
      <section className="space-y-3 rounded-lg border p-4">
        <h2 className="font-semibold">新增类别</h2>
        <div className="space-y-2"><Label>类别名称 *</Label><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="例如：设备运输费" /></div>
        <div className="space-y-2"><Label>类别说明（可选）</Label><Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} placeholder="说明该类别适用的费用范围" /></div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button onClick={create} disabled={busy}><Plus className="mr-2 h-4 w-4" />{busy ? '保存中…' : '新增类别'}</Button>
      </section>
      <section className="space-y-3">
        <h2 className="font-semibold">已启用类别</h2>
        {categories.map((category) => (
          <div key={category.id} className="flex items-start justify-between gap-3 rounded-lg border p-3">
            <div><p className="font-medium">{category.name}</p>{category.description && <p className="mt-1 text-sm text-muted-foreground">{category.description}</p>}</div>
            <Button variant="ghost" size="icon" onClick={() => void remove(category.id)} aria-label={`停用${category.name}`}><Trash2 className="h-4 w-4 text-destructive" /></Button>
          </div>
        ))}
        {categories.length === 0 && <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">暂无类别</p>}
      </section>
    </div>
  );
}
