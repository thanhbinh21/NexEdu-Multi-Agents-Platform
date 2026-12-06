'use client';

import { useEffect, useState } from 'react';
import { scheduleTask } from '@/lib/schedule-task';
import { Edit3, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { AdminDataState, AdminToolbar } from '@/components/admin/admin-primitives';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ConfirmDialog } from '@/components/ui/dialog';
import { toast } from '@/components/ui/toast';
import {
  createAdminCategoryAction,
  deleteAdminCategoryAction,
  getAdminCategoriesAction,
  updateAdminCategoryAction,
  type AdminCategoryDto,
} from '@/app/actions/admin';

interface FormState {
  name: string;
  slug: string;
  order: string;
}

const EMPTY_FORM: FormState = { name: '', slug: '', order: '0' };

export default function AdminCategoriesPage() {
  const [categories, setCategories] = useState<AdminCategoryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);

  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void | boolean | Promise<void | boolean>;
    variant: 'danger' | 'default';
  }>({ isOpen: false, title: '', message: '', onConfirm: () => {}, variant: 'default' });

  const fetchCategories = async () => {
    setLoading(true);
    setError(null);
    const res = await getAdminCategoriesAction();
    if (res.success && res.data) {
      setCategories(res.data);
    } else {
      setError(res.message || 'Không thể tải danh mục.');
    }
    setLoading(false);
  };

  useEffect(() => {
    return scheduleTask(() => void fetchCategories());
  }, []);

  const filtered = categories.filter((category) => {
    const needle = search.trim().toLowerCase();
    if (!needle) return true;
    return [category.name, category.slug].some((value) => value.toLowerCase().includes(needle));
  });

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setEditingId(null);
  };

  const handleEdit = (category: AdminCategoryDto) => {
    setEditingId(category.id);
    setForm({
      name: category.name,
      slug: category.slug,
      order: String(category.order ?? 0),
    });
  };

  const handleSubmit = async () => {
    if (!form.name.trim()) return;

    setSaving(true);
    const payload = {
      name: form.name.trim(),
      slug: form.slug.trim() || undefined,
      order: Number(form.order) || 0,
    };

    const res = editingId
      ? await updateAdminCategoryAction(editingId, payload)
      : await createAdminCategoryAction(payload);

    setSaving(false);
    if (res.success) {
      toast('success', editingId ? 'Đã cập nhật danh mục' : 'Đã tạo danh mục');
      await fetchCategories();
      resetForm();
      return;
    }
    toast('error', 'Không thể lưu danh mục', res.message || 'Vui lòng thử lại.');
  };

  const handleDelete = (category: AdminCategoryDto) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Xóa danh mục',
      message: `Bạn có chắc muốn xóa danh mục "${category.name}"? Hành động này chỉ thực hiện khi danh mục chưa có khóa học.`,
      variant: 'danger',
      onConfirm: async () => {
        setDeleting(true);
        try {
          const res = await deleteAdminCategoryAction(category.id);
          if (res.success) {
            toast('success', 'Đã xóa danh mục');
            await fetchCategories();
            if (editingId === category.id) resetForm();
            return true;
          }
          toast('error', 'Không thể xóa danh mục', res.message || 'Danh mục có thể đang được khóa học sử dụng.');
          return false;
        } finally {
          setDeleting(false);
        }
      },
    });
  };

  return (
    <div className="space-y-6 pb-4">
      <AdminPageHeader
        eyebrow="Nội dung Creator"
        title="Quản lý danh mục"
        description="Tạo, cập nhật và sắp xếp danh mục khóa học để giữ hệ thống discovery nhất quán."
      />

      <div className="grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
        <Card className="glass-panel h-fit rounded-2xl border-white/70">
          <CardHeader className="border-b border-white/50 pb-4">
            <CardTitle className="text-base font-bold text-foreground">
              {editingId ? 'Cập nhật danh mục' : 'Tạo danh mục mới'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 pt-5">
            <div className="space-y-1.5">
              <label htmlFor="category-name" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Tên danh mục
              </label>
              <Input
                id="category-name"
                placeholder="VD: Lập trình Web"
                className="h-10 rounded-xl"
                value={form.name}
                onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="category-slug" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Slug
              </label>
              <Input
                id="category-slug"
                className="h-10 rounded-xl"
                value={form.slug}
                onChange={(e) => setForm((prev) => ({ ...prev, slug: e.target.value }))}
                placeholder="Để trống để tự sinh từ tên"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="category-order" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Thứ tự ưu tiên
              </label>
              <Input
                id="category-order"
                type="number"
                min={0}
                className="h-10 rounded-xl"
                value={form.order}
                onChange={(e) => setForm((prev) => ({ ...prev, order: e.target.value }))}
              />
            </div>
            <div className="flex gap-3 pt-2">
              <Button className="flex-1 gap-2 rounded-xl font-bold shadow-xs" disabled={saving || !form.name.trim()} onClick={handleSubmit}>
                <Plus className="size-4" aria-hidden="true" />
                {saving ? 'Đang lưu...' : editingId ? 'Cập nhật' : 'Tạo mới'}
              </Button>
              {editingId && (
                <Button type="button" variant="outline" className="rounded-xl bg-white/70 font-bold shadow-xs" onClick={resetForm}>
                  Hủy
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        <div className="min-w-0 space-y-4">
          <AdminToolbar
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Tìm theo tên hoặc slug danh mục..."
            activeChips={
              search.trim()
                ? [{ key: 'search', label: `Từ khóa: ${search.trim()}`, onRemove: () => setSearch('') }]
                : []
            }
            onReset={() => setSearch('')}
          />

          <AdminDataState
            loading={loading}
            error={filtered.length === 0 ? error : null}
            onRetry={() => void fetchCategories()}
            empty={!loading && !error && filtered.length === 0}
            isFiltered={Boolean(search.trim())}
            onClearFilters={() => setSearch('')}
            emptyTitle="Không tìm thấy danh mục nào"
            emptyDescription={search ? 'Thử tìm kiếm với từ khóa khác.' : 'Chưa có danh mục nào được tạo.'}
          >
            <Card className="glass-panel rounded-2xl border-white/70">
              <CardContent className="p-0">
                <Table aria-label="Danh sách danh mục khóa học">
                  <TableHeader>
                    <TableRow className="border-b border-white/50 hover:bg-transparent">
                      <TableHead className="font-bold text-muted-foreground">Tên</TableHead>
                      <TableHead className="font-bold text-muted-foreground">Slug</TableHead>
                      <TableHead className="text-center font-bold text-muted-foreground">Thứ tự</TableHead>
                      <TableHead className="text-center font-bold text-muted-foreground">Khóa học</TableHead>
                      <TableHead className="text-right font-bold text-muted-foreground">Thao tác</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filtered.map((category) => (
                      <TableRow key={category.id} className="border-b border-white/40 hover:bg-white/50">
                        <TableCell className="font-bold text-foreground">{category.name}</TableCell>
                        <TableCell className="font-mono text-xs text-muted-foreground">{category.slug}</TableCell>
                        <TableCell className="text-center text-xs font-semibold text-foreground">{category.order}</TableCell>
                        <TableCell className="text-center text-xs font-bold text-foreground">{category.courseCount ?? 0}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="gap-1 rounded-xl bg-white/70 text-xs font-semibold shadow-xs"
                              onClick={() => handleEdit(category)}
                            >
                              <Edit3 className="size-3" aria-hidden="true" />
                              Sửa
                            </Button>
                            <Button
                              type="button"
                              variant="destructive"
                              size="sm"
                              className="gap-1 rounded-xl text-xs font-bold shadow-xs"
                              onClick={() => handleDelete(category)}
                            >
                              <Trash2 className="size-3" aria-hidden="true" />
                              Xóa
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </AdminDataState>
        </div>
      </div>

      <ConfirmDialog
        isOpen={confirmDialog.isOpen}
        onClose={() => {
          if (!deleting) setConfirmDialog((prev) => ({ ...prev, isOpen: false }));
        }}
        onConfirm={confirmDialog.onConfirm}
        title={confirmDialog.title}
        message={confirmDialog.message}
        variant={confirmDialog.variant}
        loading={deleting}
      />
    </div>
  );
}
