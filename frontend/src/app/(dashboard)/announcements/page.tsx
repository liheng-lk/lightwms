'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, ImagePlus, Pin, Trash2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { apiFetch } from '@/lib/api/client';
import { useAuth } from '@/providers/auth-provider';

type Announcement = {
  id: number;
  title: string;
  content: string;
  image_url: string;
  is_pinned: boolean;
  created_by: string;
  created_at: string;
};

export default function InvoiceAnnouncementsPage() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'super_admin';
  const [items, setItems] = useState<Announcement[]>([]);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [image, setImage] = useState<File | null>(null);
  const [pinned, setPinned] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try { setItems(await apiFetch<Announcement[]>('/invoice-announcements/')); }
    catch (e) { setError(e instanceof Error ? e.message : '公告加载失败'); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const publish = async () => {
    if (!title.trim() || !content.trim()) { setError('请填写公告标题和内容'); return; }
    const form = new FormData();
    form.append('title', title.trim());
    form.append('content', content.trim());
    form.append('is_pinned', String(pinned));
    if (image) form.append('image', image);
    setBusy(true); setError('');
    try {
      await apiFetch('/invoice-announcements/', { method: 'POST', body: form });
      setTitle(''); setContent(''); setImage(null); setPinned(false);
      if (inputRef.current) inputRef.current.value = '';
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : '公告发布失败');
    } finally { setBusy(false); }
  };

  const withdraw = async (id: number) => {
    if (!window.confirm('确定撤回这条公告吗？')) return;
    try {
      await apiFetch(`/invoice-announcements/${id}/`, { method: 'DELETE' });
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : '撤回失败'); }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-semibold"><Bell className="h-6 w-6" />报销注意事项公告</h1>
        <p className="mt-1 text-sm text-muted-foreground">查看实验室不同费用类别的发票及证明材料准备要求。公告仅用于说明，不构成报销审批。</p>
      </div>

      {isSuperAdmin && (
        <section className="space-y-4 rounded-lg border p-4">
          <h2 className="font-semibold">发布公告</h2>
          <div className="space-y-2"><Label>公告标题 *</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="例如：交通费用报销材料说明" /></div>
          <div className="space-y-2"><Label>公告内容 *</Label><Textarea value={content} onChange={(e) => setContent(e.target.value)} rows={6} placeholder="填写报销类别、注意事项、需要准备的证明材料……" /></div>
          <div className="space-y-2">
            <Label>公告图片（可选）</Label>
            <input ref={inputRef} type="file" accept=".jpg,.jpeg,.png,.webp" onChange={(e) => setImage(e.target.files?.[0] || null)} className="block w-full text-sm" />
            {image && <p className="text-xs text-muted-foreground">{image.name}</p>}
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />置顶公告</label>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button onClick={publish} disabled={busy}>{busy ? '发布中…' : <><Upload className="mr-2 h-4 w-4" />发布公告</>}</Button>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="font-semibold">公告列表</h2>
        {items.length === 0 && <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">暂时没有公告</div>}
        {items.map((item) => (
          <article key={item.id} className="space-y-3 rounded-lg border p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="flex items-center gap-2 font-semibold">{item.is_pinned && <Pin className="h-4 w-4 text-amber-600" />}{item.title}</h3>
                <p className="mt-1 text-xs text-muted-foreground">{item.created_by} · {new Date(item.created_at).toLocaleString('zh-CN')}</p>
              </div>
              {isSuperAdmin && <Button size="icon" variant="ghost" onClick={() => void withdraw(item.id)} aria-label="撤回公告"><Trash2 className="h-4 w-4 text-destructive" /></Button>}
            </div>
            <p className="whitespace-pre-wrap text-sm leading-6">{item.content}</p>
            {item.image_url && <img src={item.image_url} alt={item.title} className="max-h-96 max-w-full rounded-md border object-contain" />}
          </article>
        ))}
      </section>
    </div>
  );
}
