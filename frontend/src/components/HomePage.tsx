import { ArrowRight, BrainCircuit, GitBranch, Layers, PlayCircle, Sparkles } from 'lucide-react';
import { motion } from 'framer-motion';
import { BrainHeroGraphic, BrainLogoIcon } from './BrainIllustrations';
import MedicalDisclaimer from './MedicalDisclaimer';
import type { NavPage } from './Sidebar';

interface HomePageProps {
  onStart: () => void;
  onNavigate?: (page: NavPage) => void;
}

const features = [
  {
    title: 'MRI Processing',
    body: '3D T1 brain extraction, SyN registration to MNI152, and middle-slice extraction.',
    icon: <GitBranch className="w-5 h-5" />,
    bg: 'bg-[#F0EDFF] text-[#7955E8]',
  },
  {
    title: 'AI Prediction',
    body: 'Classify AD vs CN from a single 224×224 axial mid-slice with our 4-backbone ensemble.',
    icon: <BrainCircuit className="w-5 h-5" />,
    bg: 'bg-[#EAF2FF] text-[#5278EA]',
  },
  {
    title: 'Explainable AI',
    body: 'Grad-CAM++, LIME, Occlusion & optional SHAP maps for transparent model inspection.',
    icon: <Layers className="w-5 h-5" />,
    bg: 'bg-[#F0EDFF] text-[#7955E8]',
  },
];

export const HomePage = ({ onStart, onNavigate }: HomePageProps) => (
  <div className="min-h-screen nv-mesh-hero flex flex-col">
    {/* Top Navigation matching ui.png */}
    <header className="w-full max-w-7xl mx-auto px-6 sm:px-10 py-5 flex items-center justify-between gap-4">
      <div className="flex items-center gap-2.5">
        <div className="w-9 h-9 rounded-xl bg-white border border-[#E5E9F5] shadow-xs flex items-center justify-center">
          <BrainLogoIcon className="w-5 h-5 text-[#7955E8]" />
        </div>
        <span className="text-lg font-bold tracking-tight text-[#202D4D]">
          NeuroVision <span className="nv-gradient-text">AI</span>
        </span>
      </div>

      <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#5A6582]" aria-label="Landing navigation">
        <a href="#top" className="text-[#202D4D] font-semibold">Home</a>
        <a href="#features" className="hover:text-[#7955E8] transition">Features</a>
        <a href="#how-it-works" className="hover:text-[#7955E8] transition">How It Works</a>
        {onNavigate && (
          <>
            <button onClick={() => onNavigate('dashboard')} className="hover:text-[#7955E8] transition">
              Dashboard
            </button>
            <button onClick={() => onNavigate('model')} className="hover:text-[#7955E8] transition">
              Model Card
            </button>
            <button onClick={() => onNavigate('about')} className="hover:text-[#7955E8] transition">
              About
            </button>
          </>
        )}
      </nav>

      <button
        onClick={onStart}
        className="nv-gradient-bg inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold text-white shadow-[0_8px_20px_-4px_rgba(121,85,232,0.45)] hover:opacity-95 transition"
      >
        Get Started <ArrowRight className="w-4 h-4" />
      </button>
    </header>

    <main id="top" className="flex-1 w-full max-w-7xl mx-auto px-6 sm:px-10 pb-12 space-y-8">
      {/* Hero Section */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="grid lg:grid-cols-[1.1fr_0.9fr] gap-8 items-center pt-4 sm:pt-8"
      >
        <div>
          <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#7955E8] bg-white border border-[#E5E9F5] shadow-xs rounded-full px-3.5 py-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            AI-Powered Neuroimaging
          </span>

          <h1 className="mt-5 text-4xl sm:text-5xl font-bold tracking-tight text-[#202D4D] leading-[1.12]">
            Detect Alzheimer&apos;s from Brain MRI with{' '}
            <span className="nv-gradient-text">Explainable AI</span>
          </h1>

          <p className="mt-5 text-[15px] sm:text-base leading-7 text-[#5A6582] max-w-xl">
            A local research platform for MRI-based Alzheimer&apos;s pattern screening (AD vs CN)
            from a single axial mid-slice with Grad-CAM++, LIME, occlusion sensitivity, and
            optional SHAP explanations.
          </p>

          <div className="mt-7 flex flex-wrap gap-3.5">
            <button
              onClick={onStart}
              className="nv-gradient-bg inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold text-white shadow-[0_10px_24px_-4px_rgba(121,85,232,0.45)] hover:opacity-95 transition"
            >
              Get Started <ArrowRight className="w-4 h-4" />
            </button>
            <a
              href="#how-it-works"
              className="inline-flex items-center gap-2 rounded-full border border-[#E5E9F5] bg-white px-6 py-3 text-sm font-semibold text-[#202D4D] shadow-xs hover:bg-[#F0EDFF]/50 transition"
            >
              <PlayCircle className="w-4 h-4 text-[#7955E8]" /> How It Works
            </a>
          </div>
        </div>

        <div className="flex justify-center">
          <BrainHeroGraphic />
        </div>
      </motion.section>

      {/* 3 Feature Cards matching ui.png */}
      <section id="features" className="grid md:grid-cols-3 gap-5">
        {features.map((item) => (
          <motion.div
            key={item.title}
            whileHover={{ y: -3 }}
            transition={{ duration: 0.2 }}
            className="nv-card p-6 flex items-start gap-4"
          >
            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0 ${item.bg}`}>
              {item.icon}
            </div>
            <div>
              <h2 className="text-base font-bold text-[#202D4D]">{item.title}</h2>
              <p className="mt-1 text-xs leading-5 text-[#5A6582]">{item.body}</p>
            </div>
          </motion.div>
        ))}
      </section>

      <MedicalDisclaimer context="Overview" />

      {/* How it works + transparency summary */}
      <section id="how-it-works" className="grid md:grid-cols-2 gap-5">
        <div className="nv-card p-6">
          <h2 className="text-base font-bold text-[#202D4D]">What the score means</h2>
          <ul className="mt-3 space-y-2 text-xs leading-5 text-[#5A6582]">
            <li>• Single sigmoid output represents P(CN), so P(AD) = 1 − P(CN).</li>
            <li>• AD is indicated when P(CN) &lt; 0.5; scores in 0.40–0.60 are flagged low confidence.</li>
            <li>• All processing and inference stay on this machine; zero data is sent externally.</li>
          </ul>
        </div>
        <div className="nv-card p-6">
          <h2 className="text-base font-bold text-[#202D4D]">What this is not</h2>
          <ul className="mt-3 space-y-2 text-xs leading-5 text-[#5A6582]">
            <li>• Not a diagnostic device and not a substitute for a clinical radiologist.</li>
            <li>• Not validated on external multi-site clinical cohorts.</li>
            <li>• XAI heatmaps show model sensitivity, not proven pathology.</li>
          </ul>
        </div>
      </section>
    </main>

    <footer className="border-t border-[#E5E9F5] bg-white/70">
      <div className="max-w-7xl mx-auto px-6 sm:px-10 py-4 text-[11px] text-[#5A6582] flex flex-wrap items-center justify-between gap-2">
        <span>NeuroVision AI v2.0 · Research and decision-support only · Not a diagnostic device</span>
        <span>Processed locally on this computer; auto-deleted after 1 hour.</span>
      </div>
    </footer>
  </div>
);
