import { useState, useEffect } from 'react';
import { ArrowRight, Menu, Settings, X } from 'lucide-react';
import { BrainLogoIcon } from './BrainIllustrations';
import { triggerHaptic } from '../utils/haptics';
import type { Health } from '../api';

export type NavPage =
  | 'home'
  | 'dashboard'
  | 'scan'
  | 'history'
  | 'reports'
  | 'model'
  | 'settings'
  | 'about';

interface NavbarProps {
  currentPage: NavPage;
  onNavigate: (page: NavPage) => void;
  health?: Health | null;
  hasResult?: boolean;
}

const navLinks: { id: NavPage; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'history', label: 'History' },
  { id: 'reports', label: 'Reports' },
  { id: 'model', label: 'Model Card' },
  { id: 'about', label: 'About' },
];

export default function Navbar({ currentPage, onNavigate, health, hasResult }: NavbarProps) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const handler = () => setScrolled(window.scrollY > 12);
    window.addEventListener('scroll', handler, { passive: true });
    return () => window.removeEventListener('scroll', handler);
  }, []);

  const handleLink = (id: NavPage) => {
    triggerHaptic('tap');
    setMobileOpen(false);
    onNavigate(id);
  };

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-200 ${
        scrolled
          ? 'bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-xs'
          : 'bg-white/85 backdrop-blur-sm border-b border-slate-200/70'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-4">
          {/* Brand Logo */}
          <button
            type="button"
            onClick={() => handleLink('home')}
            className="flex items-center gap-2.5 flex-shrink-0 text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-lg"
          >
            <div className="w-9 h-9 rounded-xl nv-gradient-bg flex items-center justify-center shadow-xs group-hover:scale-[1.03] transition-transform">
              <BrainLogoIcon className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="font-bold text-base sm:text-lg leading-none text-slate-900 block">
                NeuroVision <span className="nv-gradient-text">AI</span>
              </span>
              <span className="text-[10px] font-medium text-slate-500 leading-none block mt-0.5">
                Neurological MRI Screening
              </span>
            </div>
          </button>

          {/* Desktop Navigation */}
          <nav className="hidden lg:flex items-center gap-1" aria-label="Primary navigation">
            {navLinks.map((link) => {
              const active = currentPage === link.id;
              return (
                <button
                  key={link.id}
                  type="button"
                  onClick={() => handleLink(link.id)}
                  className={`px-3 py-2 rounded-lg text-sm font-medium transition-all active:scale-[0.97] ${
                    active
                      ? 'text-blue-700 bg-gradient-to-r from-blue-50 to-teal-50 border border-blue-100 font-semibold'
                      : 'text-slate-600 hover:text-blue-700 hover:bg-blue-50/50'
                  }`}
                >
                  {link.label}
                </button>
              );
            })}
          </nav>

          {/* Right Actions */}
          <div className="hidden md:flex items-center gap-2.5">
            {health !== undefined && (
              <button
                type="button"
                onClick={() => handleLink('settings')}
                className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50/60 transition"
                title="Runtime status and settings"
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    health?.status === 'ok' ? 'bg-teal-500' : 'bg-amber-400'
                  }`}
                />
                <span>
                  {health?.status === 'ok' ? 'Model Ready' : health ? 'API Degraded' : 'Connecting…'}
                </span>
                <Settings className="w-3.5 h-3.5 text-slate-400" />
              </button>
            )}

            <button
              type="button"
              onClick={() => handleLink('scan')}
              className="btn-primary text-sm py-2 px-4 inline-flex items-center gap-1.5 shadow-xs"
            >
              <span>{hasResult ? 'Active Scan' : 'Analyze Now'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* Mobile menu toggle */}
          <button
            type="button"
            className="lg:hidden p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="lg:hidden bg-white border-t border-slate-200 py-3 px-4 shadow-lg space-y-1">
          {navLinks.map((link) => {
            const active = currentPage === link.id;
            return (
              <button
                key={link.id}
                type="button"
                onClick={() => handleLink(link.id)}
                className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition ${
                  active
                    ? 'bg-blue-50 text-blue-700 font-semibold'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                {link.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => handleLink('settings')}
            className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 flex items-center justify-between"
          >
            <span>Settings &amp; Runtime</span>
            <span
              className={`w-2 h-2 rounded-full ${
                health?.status === 'ok' ? 'bg-teal-500' : 'bg-amber-400'
              }`}
            />
          </button>
          <button
            type="button"
            onClick={() => handleLink('scan')}
            className="btn-primary w-full mt-2 text-sm py-2.5 flex items-center justify-center gap-1.5"
          >
            <span>{hasResult ? 'Active Scan' : 'Analyze Now'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </header>
  );
}
