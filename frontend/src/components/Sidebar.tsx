import {
  Activity,
  BookOpen,
  FileCheck2,
  FilePlus2,
  History,
  Info,
  LayoutDashboard,
  Settings,
  X,
} from 'lucide-react';
import { BrainLogoIcon, BrainWatermark } from './BrainIllustrations';

export type NavPage = 'home' | 'dashboard' | 'scan' | 'history' | 'reports' | 'model' | 'settings' | 'about';

interface SidebarProps {
  currentPage: NavPage;
  onNavigate: (page: NavPage) => void;
  isOpenMobile: boolean;
  onToggleMobile: () => void;
  hasResult: boolean;
}

const navItems: { id: NavPage; label: string; icon: React.ReactNode }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-[18px] h-[18px]" /> },
  { id: 'scan', label: 'New Analysis', icon: <FilePlus2 className="w-[18px] h-[18px]" /> },
  { id: 'history', label: 'History', icon: <History className="w-[18px] h-[18px]" /> },
  { id: 'reports', label: 'Reports', icon: <FileCheck2 className="w-[18px] h-[18px]" /> },
  { id: 'model', label: 'Model Card', icon: <BookOpen className="w-[18px] h-[18px]" /> },
  { id: 'settings', label: 'Settings', icon: <Settings className="w-[18px] h-[18px]" /> },
  { id: 'about', label: 'About', icon: <Info className="w-[18px] h-[18px]" /> },
];

export const Sidebar = ({
  currentPage,
  onNavigate,
  isOpenMobile,
  onToggleMobile,
  hasResult,
}: SidebarProps) => {
  const content = (
    <div className="relative flex flex-col h-full bg-white border-r border-[#E5E9F5] w-64 select-none overflow-hidden">
      <button
        onClick={() => onNavigate('home')}
        className="flex items-center gap-3 px-6 py-5 border-b border-[#E5E9F5] text-left hover:bg-[#F5F7FF]/60 transition"
      >
        <div className="w-9 h-9 rounded-xl bg-[#F0EDFF] border border-[#E5E9F5] flex items-center justify-center flex-shrink-0">
          <BrainLogoIcon className="w-5 h-5 text-[#7955E8]" />
        </div>
        <div>
          <p className="text-[15px] font-bold tracking-tight text-[#202D4D] leading-none">
            NeuroVision <span className="nv-gradient-text">AI</span>
          </p>
          <p className="text-[11px] font-medium text-[#5A6582] mt-1">MRI Research Suite</p>
        </div>
      </button>

      <nav className="flex-1 px-3.5 py-5 space-y-1.5 relative z-10" aria-label="Primary navigation">
        {navItems.map((item) => {
          const active = currentPage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                onNavigate(item.id);
                if (isOpenMobile) onToggleMobile();
              }}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-[13px] font-semibold transition-all ${
                active
                  ? 'nv-gradient-bg text-white shadow-[0_6px_16px_-4px_rgba(121,85,232,0.45)]'
                  : 'text-[#5A6582] hover:bg-[#F5F7FF] hover:text-[#202D4D]'
              }`}
            >
              <span className="flex items-center gap-3">
                <span className={active ? 'text-white' : 'text-[#75819B]'}>{item.icon}</span>
                <span>{item.label}</span>
              </span>
              {item.id === 'scan' && hasResult && (
                <span
                  className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md ${
                    active ? 'bg-white/20 text-white' : 'bg-teal-50 text-teal-800 border border-teal-200'
                  }`}
                >
                  Ready
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Brain watermark at lower-left matching ui.png */}
      <div className="pointer-events-none px-4 pb-2">
        <BrainWatermark className="w-32 h-32 text-[#7955E8]/12" />
      </div>

      <div className="p-4 border-t border-[#E5E9F5] text-[11px] text-[#5A6582] space-y-1.5 bg-[#FAFBFD] relative z-10">
        <div className="flex items-center gap-2 font-medium text-[#202D4D]">
          <Activity className="w-3.5 h-3.5 text-[#7955E8]" />
          <span>Local inference only</span>
        </div>
        <div className="flex items-center justify-between">
          <span>NeuroVision v2.0</span>
          <span className="w-2 h-2 rounded-full bg-teal-500" title="Offline local runtime" />
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden md:block flex-shrink-0">{content}</aside>
      {isOpenMobile && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="fixed inset-0 bg-[#202D4D]/35 backdrop-blur-xs" onClick={onToggleMobile} />
          <div className="relative z-10 flex flex-col h-full">
            <button
              onClick={onToggleMobile}
              aria-label="Close navigation"
              className="absolute top-4 right-3 z-20 p-1.5 rounded-lg text-[#5A6582] hover:text-[#202D4D] hover:bg-[#F5F7FF]"
            >
              <X className="w-5 h-5" />
            </button>
            {content}
          </div>
        </div>
      )}
    </>
  );
};
