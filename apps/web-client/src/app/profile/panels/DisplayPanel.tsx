'use client';

import { useEffect, useState } from 'react';
import { scheduleTask } from '@/lib/schedule-task';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Palette } from 'lucide-react';

type ThemeOption = 'light' | 'dark' | 'system';
type LanguageOption = 'vi' | 'en';
type DensityOption = 'comfortable' | 'compact';

const STORAGE_KEY = 'nexedu.display-preferences';

interface Preferences {
  theme: ThemeOption;
  language: LanguageOption;
  density: DensityOption;
  reduceMotion: boolean;
}

const DEFAULT_PREFS: Preferences = {
  theme: 'system',
  language: 'vi',
  density: 'comfortable',
  reduceMotion: false,
};

function loadPrefs(): Preferences {
  if (typeof window === 'undefined') return DEFAULT_PREFS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const saved = JSON.parse(raw) as Partial<Preferences>;
    return {
      theme: saved.theme === 'light' || saved.theme === 'dark' || saved.theme === 'system' ? saved.theme : DEFAULT_PREFS.theme,
      language: saved.language === 'en' || saved.language === 'vi' ? saved.language : DEFAULT_PREFS.language,
      density: saved.density === 'compact' || saved.density === 'comfortable' ? saved.density : DEFAULT_PREFS.density,
      reduceMotion: typeof saved.reduceMotion === 'boolean' ? saved.reduceMotion : DEFAULT_PREFS.reduceMotion,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

const THEME_LABEL: Record<ThemeOption, string> = { light: 'Sáng', dark: 'Tối', system: 'Theo hệ thống' };
const LANGUAGE_LABEL: Record<LanguageOption, string> = { vi: 'Tiếng Việt', en: 'English' };
const DENSITY_LABEL: Record<DensityOption, string> = { comfortable: 'Thoải mái', compact: 'Gọn gàng' };

export function DisplayPanel() {
  const [prefs, setPrefs] = useState<Preferences>(DEFAULT_PREFS);

  useEffect(() => scheduleTask(() => setPrefs(loadPrefs())), []);

  return (
    <Card className="glass-panel rounded-[2rem] border-white/60 shadow-xl">
      <CardHeader className="p-8 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Palette className="size-5" />
          </div>
          <div>
            <CardTitle className="text-2xl font-bold">Tùy chọn hiển thị</CardTitle>
            <CardDescription className="text-sm font-medium">
              Các tùy chọn cũ được giữ trong trình duyệt nhưng hiện chưa được áp dụng vào giao diện.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4 p-8 pt-2">
        <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
          Đổi chủ đề, ngôn ngữ, mật độ hoặc chuyển động chưa khả dụng. Các giá trị bên dưới chỉ là dữ liệu đã lưu trên trình duyệt này.
        </p>
        <dl className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-white/70 bg-white/50 p-4"><dt className="text-xs font-semibold text-muted-foreground">Chủ đề đã lưu</dt><dd className="mt-1 font-bold">{THEME_LABEL[prefs.theme]}</dd></div>
          <div className="rounded-xl border border-white/70 bg-white/50 p-4"><dt className="text-xs font-semibold text-muted-foreground">Ngôn ngữ đã lưu</dt><dd className="mt-1 font-bold">{LANGUAGE_LABEL[prefs.language]}</dd></div>
          <div className="rounded-xl border border-white/70 bg-white/50 p-4"><dt className="text-xs font-semibold text-muted-foreground">Mật độ đã lưu</dt><dd className="mt-1 font-bold">{DENSITY_LABEL[prefs.density]}</dd></div>
          <div className="rounded-xl border border-white/70 bg-white/50 p-4"><dt className="text-xs font-semibold text-muted-foreground">Giảm chuyển động đã lưu</dt><dd className="mt-1 font-bold">{prefs.reduceMotion ? 'Bật' : 'Tắt'}</dd></div>
        </dl>
      </CardContent>
    </Card>
  );
}
