'use client';

import { useEffect, useState } from 'react';
import { KeyRound, ShieldCheck, Loader2, Save } from 'lucide-react';
import { apiFetch, json } from '@/lib/api/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

type Question = { question: string; answer: string };
type SecurityQuestionResponse = { configured: boolean; questions: Array<{ id: number; question: string; position: number }> };

const emptyQuestions: Question[] = [
  { question: '', answer: '' },
  { question: '', answer: '' },
  { question: '', answer: '' },
];

export default function AccountSecurityPage() {
  const [questions, setQuestions] = useState<Question[]>(emptyQuestions);
  const [currentPassword, setCurrentPassword] = useState('');
  const [configured, setConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    apiFetch<SecurityQuestionResponse>('/users/me/security-questions/')
      .then((data) => {
        setConfigured(data.configured);
        if (data.questions.length) {
          setQuestions(data.questions.map((item) => ({ question: item.question, answer: '' })));
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : '读取密保设置失败'))
      .finally(() => setLoading(false));
  }, []);

  const updateQuestion = (index: number, field: keyof Question, value: string) => {
    setQuestions((current) => current.map((item, i) => i === index ? { ...item, [field]: value } : item));
  };

  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setMessage('');
    if (questions.some((item) => !item.question.trim() || !item.answer.trim())) {
      setError('请完整填写三个问题及对应答案');
      return;
    }
    setSaving(true);
    try {
      await apiFetch('/users/me/security-questions/', {
        method: 'PUT',
        body: json({ current_password: currentPassword, questions }),
      });
      setConfigured(true);
      setCurrentPassword('');
      setQuestions((current) => current.map((item) => ({ ...item, answer: '' })));
      setMessage('密保问题已安全保存。答案经过加密哈希处理，系统不会再次显示答案。');
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败，请重试');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="p-8 text-sm text-muted-foreground">正在读取账户安全设置…</div>;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">账户安全</h1>
        <p className="mt-1 text-sm text-muted-foreground">设置密保问题，在忘记密码时通过验证答案自行重置密码。</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><ShieldCheck className="h-5 w-5" />密保问题</CardTitle>
          <CardDescription>
            {configured ? '已设置密保问题。修改时需要重新填写全部三个答案。' : '尚未设置密保问题。请设置三个只有你自己知道答案的问题。'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={save} className="space-y-5">
            {questions.map((item, index) => (
              <div key={index} className="rounded-lg border p-4 space-y-3">
                <div className="font-medium text-sm">问题 {index + 1}</div>
                <div className="space-y-2">
                  <Label htmlFor={`question-${index}`}>自定义问题</Label>
                  <Input id={`question-${index}`} maxLength={200} value={item.question} onChange={(event) => updateQuestion(index, 'question', event.target.value)} placeholder="例如：我童年最喜欢的老师叫什么？" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor={`answer-${index}`}>问题答案</Label>
                  <Input id={`answer-${index}`} maxLength={100} value={item.answer} onChange={(event) => updateQuestion(index, 'answer', event.target.value)} placeholder={configured ? '重新输入答案以更新密保' : '请输入答案'} />
                </div>
              </div>
            ))}
            <div className="space-y-2">
              <Label htmlFor="current-password">当前登录密码</Label>
              <Input id="current-password" type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} placeholder="验证身份后才能修改密保" />
            </div>
            {error && <div role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</div>}
            {message && <div role="status" className="rounded-md bg-emerald-500/10 p-3 text-sm text-emerald-700">{message}</div>}
            <Button type="submit" disabled={saving}>
              {saving ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />保存中…</> : <><Save className="mr-2 h-4 w-4" />保存密保设置</>}
            </Button>
          </form>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><KeyRound className="h-5 w-5" />安全提示</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground">
          <p>1. 不要使用他人容易猜到或能通过社交平台查到的答案。</p>
          <p>2. 密保答案按密码哈希保存，管理员也无法查看明文答案。</p>
          <p>3. 连续验证失败会触发临时限制；如果忘记答案，请联系超级管理员重置账户密码。</p>
        </CardContent>
      </Card>
    </div>
  );
}
