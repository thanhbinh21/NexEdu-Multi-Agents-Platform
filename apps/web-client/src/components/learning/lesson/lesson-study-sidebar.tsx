'use client';

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { FileText, FolderOpen, Info, MessageSquare } from 'lucide-react';

const STUDY_TABS = [
  { id: 'overview', label: 'Tổng quan', Icon: Info },
  { id: 'transcript', label: 'Transcript', Icon: FileText },
  { id: 'qa', label: 'Q&A', Icon: MessageSquare },
  { id: 'resources', label: 'Tài liệu', Icon: FolderOpen },
] as const;

type StudyTab = (typeof STUDY_TABS)[number]['id'];

export function LessonStudySidebar({
  overview,
  transcript,
  qa,
  resources,
  initialTab = 'transcript',
  showTranscript = true,
}: {
  overview: ReactNode;
  transcript: ReactNode;
  qa: ReactNode;
  resources: ReactNode;
  initialTab?: StudyTab;
  showTranscript?: boolean;
}) {
  const id = useId();
  const tabs = showTranscript ? STUDY_TABS : STUDY_TABS.filter(tab => tab.id !== 'transcript');
  const [activeTab, setActiveTab] = useState<StudyTab>(!showTranscript && initialTab === 'transcript' ? 'overview' : initialTab);
  const tabRefs = useRef<Partial<Record<StudyTab, HTMLButtonElement>>>({});
  const panels: Record<StudyTab, ReactNode> = {
    overview,
    transcript,
    qa,
    resources,
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, currentTab: StudyTab) => {
    const currentIndex = tabs.findIndex((tab) => tab.id === currentTab);
    let nextIndex = currentIndex;
    switch (event.key) {
      case 'ArrowRight':
        nextIndex = (currentIndex + 1) % tabs.length;
        break;
      case 'ArrowLeft':
        nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
        break;
      case 'Home':
        nextIndex = 0;
        break;
      case 'End':
        nextIndex = tabs.length - 1;
        break;
      default:
        return;
    }

    event.preventDefault();
    const nextTab = tabs[nextIndex].id;
    setActiveTab(nextTab);
    tabRefs.current[nextTab]?.focus();
  };

  return (
    <section className="w-full overflow-hidden rounded-2xl border border-slate-200/80 bg-white/90 backdrop-blur-xl">
      <div
        role="tablist"
        aria-label="Nội dung học tập"
        aria-orientation="horizontal"
        className={`grid ${showTranscript ? 'grid-cols-4' : 'grid-cols-3'} border-b border-slate-100 px-2 pt-1`}
      >
        {tabs.map(({ id: tabId, label, Icon }) => {
          const selected = activeTab === tabId;

          return (
            <button
              key={tabId}
              ref={(element) => {
                if (element) tabRefs.current[tabId] = element;
              }}
              type="button"
              role="tab"
              id={`${id}-tab-${tabId}`}
              aria-selected={selected}
              aria-controls={`${id}-panel-${tabId}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActiveTab(tabId)}
              onKeyDown={(event) => handleTabKeyDown(event, tabId)}
              className={`flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 border-b-2 px-1 py-2 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:min-h-[72px] sm:gap-1.5 sm:px-2 ${selected ? 'border-primary text-primary' : 'border-transparent text-slate-600 hover:text-slate-900'}`}
            >
              <Icon aria-hidden="true" className="size-4 shrink-0 sm:size-[18px]" />
              <span className="max-w-full truncate text-[10px] font-semibold leading-tight sm:text-xs">
                {label}
              </span>
            </button>
          );
        })}
      </div>

      {tabs.map(({ id: tabId }) => (
        <div
          key={tabId}
          id={`${id}-panel-${tabId}`}
          role="tabpanel"
          aria-labelledby={`${id}-tab-${tabId}`}
          tabIndex={0}
          hidden={activeTab !== tabId}
          className="min-h-0 p-3 sm:p-4"
        >
          {panels[tabId]}
        </div>
      ))}
    </section>
  );
}
