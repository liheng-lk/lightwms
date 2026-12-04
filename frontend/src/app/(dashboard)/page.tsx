'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  ClipboardList,
  Clock,
  Package,
  PackageMinus,
  FileText,
  CircleDollarSign,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { InventoryTrendChart } from '@/components/dashboard/inventory-trend-chart';
import { BorrowStatsChart } from '@/components/dashboard/borrow-stats-chart';
import { CategoryDistributionChart } from '@/components/dashboard/category-distribution-chart';
import { useDashboardStats } from '@/lib/hooks/use-dashboard';
import { apiFetch } from '@/lib/api/client';

interface DashboardMetrics {
  items: number | null;
  activeBorrows: number | null;
  overdueBorrows: number | null;
  outOfStock: number | null;
  todayTakes: number | null;
}


interface MonthlyInvoiceSummary {
  month: string;
  total_count: number;
  total_amount: string;
  pending_count: number;
  pending_amount: string;
  reimbursed_count: number;
  reimbursed_amount: string;
  rejected_count: number;
  rejected_amount: string;
  uploaders: Array<{ user_id: number; username: string; count: number; amount: string }>;
}

interface PaginatedResponse {
  count?: number;
  results?: unknown[];
}

const initialMetrics: DashboardMetrics = {
  items: null,
  activeBorrows: null,
  overdueBorrows: null,
  outOfStock: null,
  todayTakes: null,
};

function localDateString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

async function fetchCount(path: string): Promise<number> {
  const response = await fetch(path, { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`Request failed: ${response.status}`);
  }
  const data = (await response.json()) as PaginatedResponse | unknown[];
  if (Array.isArray(data)) return data.length;
  if (typeof data.count === 'number') return data.count;
  return Array.isArray(data.results) ? data.results.length : 0;
}

export default function DashboardPage() {
  const [metrics, setMetrics] = useState<DashboardMetrics>(initialMetrics);
  const [loading, setLoading] = useState(true);
  const [hasPartialError, setHasPartialError] = useState(false);
  const [invoiceSummary, setInvoiceSummary] = useState<MonthlyInvoiceSummary | null>(null);
  const [invoiceSummaryError, setInvoiceSummaryError] = useState(false);

  const today = useMemo(localDateString, []);


  useEffect(() => {
    let cancelled = false;
    apiFetch<MonthlyInvoiceSummary>('/invoices/dashboard/monthly/')
      .then((data) => { if (!cancelled) { setInvoiceSummary(data); setInvoiceSummaryError(false); } })
      .catch(() => { if (!cancelled) { setInvoiceSummary(null); setInvoiceSummaryError(true); } });
    return () => { cancelled = true; };
  }, []);

  // Fetch dashboard chart data
  const { data: stats, isLoading: statsLoading } = useDashboardStats();

  useEffect(() => {
    let cancelled = false;

    async function loadDashboard() {
      setLoading(true);
      setHasPartialError(false);

      const requests = await Promise.allSettled([
        fetchCount('/api/wms/items/?page_size=1'),
        fetchCount('/api/wms/borrow-records/?status=active&page_size=1'),
        fetchCount('/api/wms/items/?type=consumable&status=out_of_stock&page_size=1'),
        fetchCount(`/api/wms/take-records/?start_date=${today}&end_date=${today}&page_size=1`),
        fetchCount('/api/wms/borrow-records/?status=overdue&page_size=1'),
      ]);

      if (cancelled) return;

      const value = (index: number) =>
        requests[index].status === 'fulfilled' ? requests[index].value : null;

      setMetrics({
        items: value(0),
        activeBorrows: value(1),
        outOfStock: value(2),
        todayTakes: value(3),
        overdueBorrows: value(4),
      });
      setHasPartialError(requests.some((result) => result.status === 'rejected'));
      setLoading(false);
    }

    void loadDashboard();
    return () => {
      cancelled = true;
    };
  }, [today]);

  const metricCards = [
    {
      label: '在库物品',
      value: metrics.items,
      description: '当前启用的全部物品',
      href: '/items',
      icon: Package,
    },
    {
      label: '当前借用',
      value: metrics.activeBorrows,
      description: '尚未完成归还的借用记录',
      href: '/borrow-records?status=active',
      icon: ClipboardList,
    },
    {
      label: '逾期未还',
      value: metrics.overdueBorrows,
      description: '已超过预计归还日期，需要催还',
      href: '/borrow-records?status=overdue',
      icon: Clock,
    },
    {
      label: '缺货耗材',
      value: metrics.outOfStock,
      description: '库存已归零，需要关注补货',
      href: '/items?type=consumable&status=out_of_stock',
      icon: AlertTriangle,
    },
    {
      label: '今日领用',
      value: metrics.todayTakes,
      description: '今天发生的耗材领用记录',
      href: `/take-records?start_date=${today}&end_date=${today}`,
      icon: PackageMinus,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">工作台</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            先处理异常，再执行高频操作，避免在多个记录页面之间来回寻找。
          </p>
        </div>
      </div>

      {hasPartialError && (
        <div className="flex items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <p className="font-medium">部分统计暂时无法读取</p>
            <p className="text-muted-foreground">不影响借还和库存操作，可稍后刷新工作台。</p>
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {metricCards.map((metric) => {
          const Icon = metric.icon;
          return (
            <Link key={metric.label} href={metric.href} className="group rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <Card className="h-full transition-colors group-hover:border-primary/40">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">{metric.label}</CardTitle>
                  <Icon className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-semibold tabular-nums">
                    {loading || metric.value === null ? '—' : metric.value}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{metric.description}</p>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2"><FileText className="h-5 w-5" />本月发票与报销速览</CardTitle>
            <CardDescription>{invoiceSummary?.month ?? '本月'} · 按发票登记月份统计</CardDescription>
          </div>
          <Button asChild variant="outline" size="sm"><Link href="/invoices">进入发票管理 <ArrowRight className="ml-2 h-4 w-4" /></Link></Button>
        </CardHeader>
        <CardContent>
          {invoiceSummaryError ? (
            <p className="text-sm text-muted-foreground">发票统计暂时无法读取，请确认当前账户具有发票查看权限。</p>
          ) : !invoiceSummary ? (
            <p className="text-sm text-muted-foreground">正在加载本月发票统计…</p>
          ) : (
            <div className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-lg border p-3">
                  <p className="text-sm text-muted-foreground">本月登记发票</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">{invoiceSummary.total_count} 张</p>
                  <p className="text-sm text-muted-foreground">总额 ¥{Number(invoiceSummary.total_amount).toFixed(2)}</p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-sm text-muted-foreground">已报销</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">{invoiceSummary.reimbursed_count} 张</p>
                  <p className="text-sm text-muted-foreground">金额 ¥{Number(invoiceSummary.reimbursed_amount).toFixed(2)}</p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-sm text-muted-foreground">未报销</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">{invoiceSummary.pending_count} 张</p>
                  <p className="text-sm text-muted-foreground">待报销金额 ¥{Number(invoiceSummary.pending_amount).toFixed(2)}</p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-sm text-muted-foreground">无法报销</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">{invoiceSummary.rejected_count} 张</p>
                  <p className="text-sm text-muted-foreground">金额 ¥{Number(invoiceSummary.rejected_amount).toFixed(2)}</p>
                </div>
              </div>
              <div>
                <div className="mb-2 flex items-center gap-2 text-sm font-medium"><CircleDollarSign className="h-4 w-4 text-muted-foreground" />本月上传人员明细</div>
                {invoiceSummary.uploaders.length === 0 ? (
                  <p className="rounded-md bg-muted/40 p-3 text-sm text-muted-foreground">本月还没有登记发票。</p>
                ) : (
                  <div className="overflow-x-auto rounded-lg border">
                    <table className="w-full text-sm">
                      <thead className="bg-muted/40 text-muted-foreground"><tr><th className="px-3 py-2 text-left font-medium">上传人</th><th className="px-3 py-2 text-right font-medium">发票数量</th><th className="px-3 py-2 text-right font-medium">登记总额</th></tr></thead>
                      <tbody>{invoiceSummary.uploaders.map((u) => <tr key={u.user_id} className="border-t"><td className="px-3 py-2">{u.username}</td><td className="px-3 py-2 text-right tabular-nums">{u.count}</td><td className="px-3 py-2 text-right tabular-nums">¥{Number(u.amount).toFixed(2)}</td></tr>)}</tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Data Visualization Charts */}
      <div className="grid gap-4 lg:grid-cols-2">
        <InventoryTrendChart
          data={stats?.inventory_trends ?? []}
          borrowData={stats?.borrow_trends ?? []}
          isLoading={statsLoading}
        />
        <BorrowStatsChart
          data={stats?.top_borrowed ?? []}
          isLoading={statsLoading}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <CategoryDistributionChart
          data={stats?.category_distribution ?? []}
          isLoading={statsLoading}
        />

        <Card>
          <CardHeader>
            <CardTitle>高频操作</CardTitle>
            <CardDescription>仓库现场优先走最短路径，减少重复搜索和页面跳转。</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <Button asChild variant="outline" className="h-auto min-h-14 justify-between px-4 py-3">
              <Link href="/borrow-records">
                <span className="flex items-center gap-3">
                  <ClipboardList className="h-5 w-5" />
                  借用管理
                </span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button asChild variant="outline" className="h-auto min-h-14 justify-between px-4 py-3">
              <Link href="/items">
                <span className="flex items-center gap-3">
                  <Package className="h-5 w-5" />
                  查找物品
                </span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button asChild variant="outline" className="h-auto min-h-14 justify-between px-4 py-3">
              <Link href="/borrow-records?status=active">
                <span className="flex items-center gap-3">
                  <ClipboardList className="h-5 w-5" />
                  处理未归还
                </span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button asChild variant="outline" className="h-auto min-h-14 justify-between px-4 py-3">
              <Link href="/items?type=consumable&status=out_of_stock">
                <span className="flex items-center gap-3">
                  <AlertTriangle className="h-5 w-5" />
                  查看缺货耗材
                </span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>使用建议</CardTitle>
          <CardDescription>按真实仓库现场的操作优先级组织，而不是按数据库模块组织。</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <div className="flex gap-3">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">1</div>
            <div>
              <p className="font-medium">善用搜索快速定位物品</p>
              <p className="text-muted-foreground">通过顶部搜索栏或高级搜索快速找到目标物品，直接进行借还操作。</p>
            </div>
          </div>
          <div className="flex gap-3">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">2</div>
            <div>
              <p className="font-medium">先处理缺货和未归还</p>
              <p className="text-muted-foreground">工作台把需要关注的状态放在普通管理操作之前。</p>
            </div>
          </div>
          <div className="flex gap-3">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">3</div>
            <div>
              <p className="font-medium">管理配置放到低频区域</p>
              <p className="text-muted-foreground">仓库、库位、分类和系统设置不应干扰日常出入库路径。</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
