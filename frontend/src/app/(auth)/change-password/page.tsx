'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { KeyRound, Loader2, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/providers/auth-provider';
import { useChangePassword } from '@/lib/hooks/use-users';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

const schema = z.object({
  old_password: z.string().min(1, '请输入管理员提供的临时密码'),
  new_password: z.string().min(8, '新密码至少8个字符').max(50, '新密码最多50个字符'),
  confirm_password: z.string().min(1, '请再次输入新密码'),
}).refine((value) => value.new_password === value.confirm_password, {
  message: '两次输入的新密码不一致',
  path: ['confirm_password'],
});

type FormValues = z.infer<typeof schema>;

export default function ForcedPasswordChangePage() {
  const router = useRouter();
  const { user, isLoading, mustChangePassword, logout } = useAuth();
  const { mutateAsync: changePassword, isPending } = useChangePassword();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const { register, handleSubmit, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
  });

  useEffect(() => {
    if (!isLoading && !user) router.replace('/login/?next=%2Fchange-password%2F');
    if (!isLoading && user && !mustChangePassword) router.replace('/items/');
  }, [isLoading, user, mustChangePassword, router]);

  const onSubmit = async (values: FormValues) => {
    setSubmitError(null);
    try {
      await changePassword({
        old_password: values.old_password,
        new_password: values.new_password,
      });
      // 修改密码会使旧 JWT 立即失效，清除本地会话后要求用新密码重新登录。
      await logout();
      toast.success('密码修改成功，请使用新密码重新登录');
      window.location.replace('/login/?passwordChanged=1');
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : '密码修改失败，请重试');
    }
  };

  if (isLoading || !user || !mustChangePassword) {
    return <div className="min-h-screen flex items-center justify-center text-sm text-muted-foreground">正在验证账户状态…</div>;
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-muted/40 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
            <KeyRound className="h-6 w-6" />
          </div>
          <CardTitle>首次登录，请修改密码</CardTitle>
          <CardDescription>
            管理员已重置你的账户密码。为保障账户安全，请先设置新密码，完成后才能进入仓管系统。
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="mb-5 rounded-md border bg-muted/40 p-3 text-sm">
            <div className="flex items-center gap-2 font-medium"><ShieldCheck className="h-4 w-4" />账户：{user.username}</div>
            <p className="mt-1 text-muted-foreground">当前账户暂时只能修改密码，其他功能将在完成后开放。</p>
          </div>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="old_password">临时密码</Label>
              <Input id="old_password" type="password" autoComplete="current-password" disabled={isPending} {...register('old_password')} />
              {errors.old_password && <p className="text-sm text-destructive">{errors.old_password.message}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="new_password">设置新密码</Label>
              <Input id="new_password" type="password" autoComplete="new-password" disabled={isPending} {...register('new_password')} />
              {errors.new_password && <p className="text-sm text-destructive">{errors.new_password.message}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm_password">确认新密码</Label>
              <Input id="confirm_password" type="password" autoComplete="new-password" disabled={isPending} {...register('confirm_password')} />
              {errors.confirm_password && <p className="text-sm text-destructive">{errors.confirm_password.message}</p>}
            </div>
            {submitError && <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive" role="alert">{submitError}</div>}
            <Button type="submit" className="w-full" disabled={isPending}>
              {isPending ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />正在修改…</> : '确认修改并重新登录'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
