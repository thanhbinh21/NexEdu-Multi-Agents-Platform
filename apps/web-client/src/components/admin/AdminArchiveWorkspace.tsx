'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Archive, ArrowUpRight, BookMarked, GitBranch, ShieldCheck } from 'lucide-react';
import type {
  AdminGoalPackDto,
  AdminLearningPathCatalogDto,
} from '@/app/actions/admin';
import type { KnowledgeResourceMappingDto } from '@lms/types';
import type { AdminKnowledgeNodeRow } from '@/components/knowledge/knowledge-ui-types';
import { AdminDataState, AdminDrawer, AdminMetricCard, AdminToolbar } from './admin-primitives';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';

type ArchiveTab = 'knowledge' | 'foundation' | 'catalog';

export interface AdminArchiveWorkspaceProps {
  nodes: AdminKnowledgeNodeRow[];
  mappings: KnowledgeResourceMappingDto[];
  goalPacks: AdminGoalPackDto[];
  pathCatalogs: AdminLearningPathCatalogDto[];
}

export function AdminArchiveWorkspace({
  nodes,
  mappings,
  goalPacks,
  pathCatalogs,
}: AdminArchiveWorkspaceProps) {
  const [tab, setTab] = useState<ArchiveTab>('knowledge');
  const [search, setSearch] = useState('');
  const [selectedPayload, setSelectedPayload] = useState<{ title: string; subtitle: string; payload: unknown } | null>(null);

  const q = search.trim().toLowerCase();

  const filteredNodes = useMemo(
    () =>
      nodes.filter((n) => !q || JSON.stringify(n).toLowerCase().includes(q)),
    [nodes, q],
  );
  const filteredGoalPacks = useMemo(
    () =>
      goalPacks.filter((p) => !q || JSON.stringify(p).toLowerCase().includes(q)),
    [goalPacks, q],
  );
  const filteredCatalogs = useMemo(
    () =>
      pathCatalogs.filter((c) => !q || JSON.stringify(c).toLowerCase().includes(q)),
    [pathCatalogs, q],
  );

  return (
    <div className="space-y-5">
      <div
        role="status"
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/20 bg-primary/5 p-4 text-xs"
      >
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
          <div className="space-y-0.5">
            <p className="font-semibold text-foreground">
              Chế độ tra cứu chỉ đọc — Bảo toàn dữ liệu & nghĩa vụ tương thích người học cũ
            </p>
            <p className="text-muted-foreground">
              Không tạo mới nội dung trên các mô hình legacy. Mọi biên tập chuẩn thực hiện tại Roadmap & Item.
            </p>
          </div>
        </div>
        <Link href="/admin/roadmaps">
          <Button size="sm" variant="outline" className="gap-1.5">
            Tới Roadmap & Item
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Button>
        </Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <AdminMetricCard
          label="Knowledge Nodes cũ"
          value={nodes.length}
          hint={`${mappings.length} ánh xạ lịch sử`}
          icon={<GitBranch className="size-4" />}
        />
        <AdminMetricCard
          label="Learning Foundation Packs"
          value={goalPacks.length}
          hint="Các pack lịch sử đã phát hành"
          icon={<BookMarked className="size-4" />}
        />
        <AdminMetricCard
          label="Learning Path Catalogs"
          value={pathCatalogs.length}
          hint="Catalog legacy giữ tương thích"
          icon={<Archive className="size-4" />}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Phân loại dữ liệu lưu trữ" className="flex flex-wrap gap-1.5 rounded-xl border border-white/80 bg-card/85 p-1 shadow-xs">
          {(
            [
              { id: 'knowledge', label: `Knowledge & Mapping (${nodes.length})` },
              { id: 'foundation', label: `Foundation Packs (${goalPacks.length})` },
              { id: 'catalog', label: `Path Catalogs (${pathCatalogs.length})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                'rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                tab === item.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <Link
          href={
            tab === 'knowledge'
              ? '/admin/knowledge'
              : tab === 'foundation'
                ? '/admin/learning-foundation'
                : '/admin/learning-path-catalog'
          }
          className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
        >
          Mở công cụ quản trị tương thích chuyên sâu
          <ArrowUpRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>

      <AdminToolbar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Tìm theo mã, tiêu đề hoặc từ khóa..."
      />

      {tab === 'knowledge' && (
        <AdminDataState empty={filteredNodes.length === 0} isFiltered={Boolean(q)} onClearFilters={() => setSearch('')}>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Node</TableHead>
                <TableHead>Phân loại</TableHead>
                <TableHead>Trạng thái</TableHead>
                <TableHead className="text-right">Chi tiết</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredNodes.map((node) => (
                <TableRow key={node.id}>
                  <TableCell className="font-semibold">
                    <p>{node.document.title}</p>
                    <p className="font-mono text-[11px] font-normal text-muted-foreground">{node.id}</p>
                  </TableCell>
                  <TableCell className="text-xs">{node.kind}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{node.status}</Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setSelectedPayload({
                          title: node.document.title,
                          subtitle: `Knowledge Node (${node.kind})`,
                          payload: {
                            node,
                            mappings: mappings.filter((m) => JSON.stringify(m).includes(node.id)),
                          },
                        })
                      }
                    >
                      Xem JSON
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </AdminDataState>
      )}

      {tab === 'foundation' && (
        <AdminDataState empty={filteredGoalPacks.length === 0} isFiltered={Boolean(q)} onClearFilters={() => setSearch('')}>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Goal Pack</TableHead>
                <TableHead>Key</TableHead>
                <TableHead>Trạng thái</TableHead>
                <TableHead className="text-right">Chi tiết</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredGoalPacks.map((pack) => {
                const published = pack.versions.find((v) => v.status === 'PUBLISHED');
                return (
                  <TableRow key={pack.id}>
                    <TableCell className="font-semibold">{pack.title}</TableCell>
                    <TableCell className="font-mono text-xs">{pack.key}</TableCell>
                    <TableCell>
                      <Badge variant="outline">
                        {published ? `PUBLISHED · ${pack.versions.length} ver` : `${pack.versions.length} ver`}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setSelectedPayload({
                            title: pack.title,
                            subtitle: `Goal Pack · ${pack.key}`,
                            payload: pack,
                          })
                        }
                      >
                        Xem chi tiết
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </AdminDataState>
      )}

      {tab === 'catalog' && (
        <AdminDataState empty={filteredCatalogs.length === 0} isFiltered={Boolean(q)} onClearFilters={() => setSearch('')}>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Catalog</TableHead>
                <TableHead>Key</TableHead>
                <TableHead>Phiên bản</TableHead>
                <TableHead className="text-right">Chi tiết</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredCatalogs.map((cat) => {
                const latestTitle = cat.versions?.[0]?.title || cat.key;
                return (
                  <TableRow key={cat.key}>
                    <TableCell className="font-semibold">{latestTitle}</TableCell>
                    <TableCell className="font-mono text-xs">{cat.key}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{cat.versions?.length ?? 0} phiên bản</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setSelectedPayload({
                            title: latestTitle,
                            subtitle: `Path Catalog · ${cat.key}`,
                            payload: cat,
                          })
                        }
                      >
                        Xem chi tiết
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </AdminDataState>
      )}

      <AdminDrawer
        open={Boolean(selectedPayload)}
        onOpenChange={(open) => {
          if (!open) setSelectedPayload(null);
        }}
        title={selectedPayload?.title ?? 'Chi tiết dữ liệu lưu trữ'}
        subtitle={selectedPayload?.subtitle}
      >
        <pre className="overflow-auto rounded-xl border border-border/80 bg-muted/30 p-3 font-mono text-xs leading-5">
          {JSON.stringify(selectedPayload?.payload ?? {}, null, 2)}
        </pre>
      </AdminDrawer>
    </div>
  );
}
