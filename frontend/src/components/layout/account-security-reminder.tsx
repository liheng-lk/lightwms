'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ShieldAlert, ArrowRight, X } from 'lucide-react';
import { apiFetch } from '@/lib/api/client';

type SecurityStatus = { configured: boolean };

export function AccountSecurityReminder() {
  const [visible, setVisible] = useState(false);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let active = true;
    apiFetch<SecurityStatus>('/users/me/security-questions/')
      .then((status) => {
        if (active) setVisible(!status.configured);
      })
      .catch(() => {
        // A failed status lookup must not block the warehouse dashboard.
      })
      .finally(() => {
        if (active) setChecked(true);
      });
    return () => { active = false; };
  }, []);

  if (!checked || !visible) return null;

  return (
    <div role="status" className="mx-4 mt-4 flex flex-col gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-amber-950 md:mx-6 sm:flex-row sm:items-center sm:justify-between dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
      <div className="flex items-start gap-3">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
        <div>
          <p className="font-medium">完善账户安全设置</p>
          <p className="mt-1 text-sm text-amber-800 dark:text-amber-200">
            当前账户尚未设置密保问题。为避免忘记密码后无法自行找回，建议尽快设置三个密保问题及答案。
          </p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2 pl-8 sm:pl-0">
        <Link
          href="/account/security"
          className="inline-flex items-center gap-1 rounded-md bg-amber-600 px-3 py-2 text-sm font-medium text-white hover:bg-amber-700"
        >
          立即设置 <ArrowRight className="h-4 w-4" />
        </Link>
        <button
          type="button"
          aria-label="暂时关闭安全提醒"
          title="暂时关闭"
          onClick={() => setVisible(false)}
          className="rounded-md p-2 text-amber-800 hover:bg-amber-100 dark:text-amber-200 dark:hover:bg-amber-900/50"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
