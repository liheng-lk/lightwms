'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { KeyRound, Loader2, ArrowLeft, ShieldCheck } from 'lucide-react';
import { apiFetch, json } from '@/lib/api/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

type RecoveryQuestion = { id: number; question: string };
type LookupResult = { configured: boolean; questions: RecoveryQuestion[] };

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [questions, setQuestions] = useState<RecoveryQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [step, setStep] = useState<'username' | 'answers'>('username');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const lookup = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const result = await apiFetch<LookupResult>('/auth/recovery/questions/', {
        method: 'POST',
        body: json({ username }),
      });
      if (!result.configured || result.questions.length !== 3) {
        setError('该账户尚未设置密保问题，请联系超级管理员重置密码。');
        return;
      }
      setQuestions(result.questions);
      setStep('answers');
    } catch (err) {
      setError(err instanceof Error ? err.message : '获取密保问题失败');
    } finally {
      setLoading(false);
    }
  };

  const reset = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    if (newPassword.length < 8) {
      setError('新密码至少需要8个字符');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('两次输入的新密码不一致');
      return;
    }
    setLoading(true);
    try {
      await apiFetch('/auth/recovery/reset/', {
        method: 'POST',
        body: json({
          username,
          answers: questions.map((item) => ({ question_id: item.id, answer: answers[item.id] || '' })),
          new_password: newPassword,
        }),
      });
      setMessage('密码重置成功，请使用新密码登录。');
      window.setTimeout(() => router.replace('/login/?passwordChanged=1'), 900);
    } catch (err) {
      setError(err instanceof Error ? err.message : '密保验证失败，请检查答案');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-muted/40 p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary"><ShieldCheck className="h-6 w-6" /></div>
          <CardTitle>找回账户密码</CardTitle>
          <CardDescription>通过你预先设置的三个密保问题验证身份并重置密码。</CardDescription>
        </CardHeader>
        <CardContent>
          {step === 'username' ? (
            <form onSubmit={lookup} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="username">用户名</Label>
                <Input id="username" autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} placeholder="请输入账户用户名" required />
              </div>
              <Button className="w-full" type="submit" disabled={loading || !username.trim()}>
                {loading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />查询中…</> : '获取密保问题'}
              </Button>
            </form>
          ) : (
            <form onSubmit={reset} className="space-y-4">
              <div className="rounded-md bg-muted p-3 text-sm">账户：{username}</div>
              {questions.map((item, index) => (
                <div key={item.id} className="space-y-2">
                  <Label htmlFor={`answer-${item.id}`}>问题 {index + 1}：{item.question}</Label>
                  <Input id={`answer-${item.id}`} value={answers[item.id] || ''} onChange={(event) => setAnswers((current) => ({ ...current, [item.id]: event.target.value }))} autoComplete="off" required />
                </div>
              ))}
              <div className="space-y-2">
                <Label htmlFor="new-password">新密码</Label>
                <Input id="new-password" type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirm-password">确认新密码</Label>
                <Input id="confirm-password" type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required />
              </div>
              <Button className="w-full" type="submit" disabled={loading}>
                {loading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />正在验证…</> : <><KeyRound className="mr-2 h-4 w-4" />验证并重置密码</>}
              </Button>
            </form>
          )}
          {error && <div role="alert" className="mt-4 rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</div>}
          {message && <div role="status" className="mt-4 rounded-md bg-emerald-500/10 p-3 text-sm text-emerald-700">{message}</div>}
          <div className="mt-5 flex items-center justify-between text-sm">
            {step === 'answers' ? <button type="button" className="text-primary hover:underline" onClick={() => { setStep('username'); setAnswers({}); setError(''); }}>更换账户</button> : <span />}
            <Link href="/login" className="inline-flex items-center gap-1 text-muted-foreground hover:text-primary"><ArrowLeft className="h-4 w-4" />返回登录</Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
