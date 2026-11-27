'use client';

import { useEffect, useState } from 'react';
import { scheduleTask } from '@/lib/schedule-task';
import { Edit3, FolderTree, Plus, Search, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/empty-state';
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
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [error, setError] = useState('');

  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void | boolean | Promise<void | boolean>;
    variant: 'danger' | 'default';
  }>({ isOpen: false, title: '', message: '', onConfirm: () => {}, variant: 'default' });

  const fetchCategories = async () => {
    setLoading(true);
    setError('');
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
        const res = await deleteAdminCategoryAction(category.id);
        if (res.success) {
          toast('success', 'Đã xóa danh mục');
          await fetchCategories();
          if (editingId === category.id) resetForm();
          return true;
        }
        toast('error', 'Không thể xóa danh mục', res.message || 'Danh mục có thể đang được khóa học sử dụng.');
        return false;
      },
    });
  };

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Nội dung"
        title="Quản lý danh mục"
        description="Tạo, cập nhật và sắp xếp danh mục khóa học để giữ hệ thống discovery nhất quán."
        variant="workspace"
      />

      {error && <div className="rounded-xl border border-destructive/50 bg-destructive/10 p-4 text-sm font-semibold text-destructive">{error}</div>}

      <div className="grid gap-6 lg:grid-cols-[380px_minmax(0,1fr)]">
        <Card className="glass-panel rounded-2xl border-white/70 h-fit">
          <CardHeader className="border-b border-white/50 pb-4">
            <CardTitle className="text-base font-bold text-foreground">{editingId ? 'Cập nhật danh mục' : 'Tạo danh mục mới'}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 pt-5">
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Tên danh mục</label>
              <Input
                placeholder="VD: Lập trình Web"
                className="h-10 rounded-xl"
                value={form.name}
                onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Slug</label>
              <Input
                className="h-10 rounded-xl"
                value={form.slug}
                onChange={(e) => setForm((prev) => ({ ...prev, slug: e.target.value }))}
                placeholder="Để trống để tự sinh từ tên"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Thứ tự ưu tiên</label>
              <Input
                type="number"
                min={0}
                className="h-10 rounded-xl"
                value={form.order}
                onChange={(e) => setForm((prev) => ({ ...prev, order: e.target.value }))}
              />
            </div>
            <div className="flex gap-3 pt-2">
              <Button className="flex-1 gap-2 rounded-xl font-bold shadow-xs" disabled={saving || !form.name.trim()} onClick={handleSubmit}>
                <Plus className="size-4" />
                {saving ? 'Đang lưu...' : editingId ? 'Cập nhật' : 'Tạo mới'}
              </Button>
              {editingId && (
                <Button variant="outline" className="rounded-xl font-bold bg-white/70 shadow-xs" onClick={resetForm}>
                  Hủy
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="glass-panel rounded-2xl border-white/70">
          <CardHeader className="border-b border-white/50 pb-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <CardTitle className="text-base font-bold text-foreground">Danh sách danh mục</CardTitle>
              <div className="relative w-full sm:w-72">
                <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Tìm danh mục..."
                  className="h-10 rounded-xl pl-9"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-5">
            {loading ? (
              <LoadingState title="Đang tải danh mục..." />
            ) : error && filtered.length === 0 ? (
              <ErrorState title="Chưa thể tải danh mục" description={error} onRetry={() => void fetchCategories()} />
            ) : filtered.length === 0 ? (
              <EmptyState
                icon={FolderTree}
                title="Không tìm thấy danh mục nào"
                description={search ? 'Thử tìm kiếm với từ khóa khác.' : 'Chưa có danh mục nào được tạo.'}
              />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-white/70">
                <Table>
                  <TableHeader>
                    <TableRow className="border-b border-white/50 hover:bg-transparent">
                      <TableHead className="font-bold text-muted-foreground">Tên</TableHead>
                      <TableHead className="font-bold text-muted-foreground">Slug</TableHead>
                      <TableHead className="font-bold text-muted-foreground text-center">Thứ tự</TableHead>
                      <TableHead className="font-bold text-muted-foreground text-center">Khóa học</TableHead>
                      <TableHead className="font-bold text-muted-foreground text-right">Thao tác</TableHead>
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
                            <Button variant="outline" size="sm" className="rounded-xl gap-1 text-xs font-semibold bg-white/70 shadow-xs" onClick={() => handleEdit(category)}>
                              <Edit3 className="size-3" />
                              Sửa
                            </Button>
                            <Button variant="destructive" size="sm" className="rounded-xl gap-1 text-xs font-bold shadow-xs" onClick={() => handleDelete(category)}>
                              <Trash2 className="size-3" />
                              Xóa
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        isOpen={confirmDialog.isOpen}
        onClose={() => setConfirmDialog((prev) => ({ ...prev, isOpen: false }))}
        onConfirm={confirmDialog.onConfirm}
        title={confirmDialog.title}
        message={confirmDialog.message}
        variant={confirmDialog.variant}
      />
    </div>
  );
}


