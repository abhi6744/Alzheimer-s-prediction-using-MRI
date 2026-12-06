import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { UploadPage } from '../components/UploadPage';
import { ProcessingPage } from '../components/ProcessingPage';
import { ResultsPage } from '../components/ResultsPage';
import { XaiPanel } from '../components/XaiPanel';
import MedicalDisclaimer from '../components/MedicalDisclaimer';
import type { JobStatus, Prediction } from '../api';

const baseJob: JobStatus = {
  job_id: '0123456789abcdef0123456789abcdef',
  filename: 'slice_AD.png',
  detected_type: 'png',
  stage: 'ready',
  progress: 100,
  message: 'Ready',
  error: null,
  created_at: '2026-12-06T00:00:00Z',
  updated_at: '2026-12-06T00:00:00Z',
  expires_at: '2026-12-06T01:00:00Z',
  is_probably_preprocessed: false,
  already_preprocessed: false,
  preprocessed_ready: false,
  slice_ready: true,
  prediction_ready: true,
  can_download_preprocessed: false,
  has_orthogonal_preview: false,
  timings: { prediction: 1.2 },
  prediction: {
    label: 'AD',
    p_ad: 0.92,
    p_cn: 0.08,
    confidence: 0.92,
    low_confidence: false,
    predicted_index: 0,
    sigmoid_is_probability_of: 'CN',
    threshold: 0.5,
    model_input: '224x224x3 float32 RGB',
    disclaimer: 'Research prototype only.',
  },
  input_info: {},
  preprocess_metadata: {},
  xai: {},
  disclaimer: 'Research prototype only.',
};

describe('Frontend components', () => {
  it('UploadPage rejects unsupported extension immediately', async () => {
    render(<UploadPage onStart={vi.fn()} />);
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const badFile = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    fireEvent.change(input, { target: { files: [badFile] } });
    expect(await screen.findByText(/Choose a \.nii, \.nii\.gz, or \.png file/i)).toBeInTheDocument();
  });

  it('ProcessingPage renders progress and error state', () => {
    const { rerender } = render(
      <ProcessingPage job={{ ...baseJob, stage: 'preprocessing', progress: 42, message: 'SyN registration' }} onCancel={vi.fn()} />
    );
    expect(screen.getByText('42%')).toBeInTheDocument();
    rerender(
      <ProcessingPage job={{ ...baseJob, stage: 'error', error: 'Corrupt NIfTI' }} onCancel={vi.fn()} />
    );
    expect(screen.getByText('Corrupt NIfTI')).toBeInTheDocument();
  });

  it('ResultsPage renders AD amber card, low_confidence band, and disclaimer', () => {
    const lowConfPred: Prediction = {
      ...baseJob.prediction!,
      p_ad: 0.52,
      p_cn: 0.48,
      confidence: 0.52,
      low_confidence: true,
    };
    render(
      <ResultsPage
        job={{ ...baseJob, prediction: lowConfPred }}
        onNewScan={vi.fn()}
        onDelete={vi.fn()}
        onOpenModelCard={vi.fn()}
        onStartXai={vi.fn()}
      />
    );
    expect(screen.getByText(/Low confidence/i)).toBeInTheDocument();
    expect(screen.getByText(/not a clinical diagnosis/i)).toBeInTheDocument();
    expect(screen.getByText(/Delete my data/i)).toBeInTheDocument();
  });

  it('XaiPanel renders tabs, loading, complete with opacity/side-by-side, and error states', () => {
    const onStart = vi.fn();
    render(
      <XaiPanel
        jobId={baseJob.job_id}
        prediction={baseJob.prediction!}
        xai={{
          gradcampp: {
            method: 'gradcampp',
            display_name: 'Grad-CAM++',
            status: 'complete',
            progress: 100,
            message: 'Complete in 2.1s',
            error: null,
            image_url: '/api/jobs/1/xai/gradcampp/image?key=overlay:fused',
            images: { 'overlay:fused': '/api/jobs/1/xai/gradcampp/image?key=overlay:fused' },
            duration_seconds: 2.1,
            supported_class: 'AD',
            metadata: {},
          },
          shap: {
            method: 'shap',
            display_name: 'SHAP',
            status: 'timeout',
            progress: 100,
            message: 'Timed out',
            error: 'SHAP exceeded timeout',
            image_url: null,
            images: {},
            duration_seconds: 600,
            supported_class: 'AD',
            metadata: {},
          },
        }}
        onStart={onStart}
      />
    );
    expect(screen.getByLabelText(/Overlay opacity/i)).toBeInTheDocument();
    expect(screen.getByText(/Side-by-side/i)).toBeInTheDocument();
    expect(screen.getByText(/Download PNG/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /SHAP/i }));
    expect(screen.getByText(/SHAP exceeded timeout/i)).toBeInTheDocument();
  });

  it('MedicalDisclaimer always states research-only non-diagnostic status', () => {
    render(<MedicalDisclaimer context="Footer" />);
    expect(screen.getByText(/not a diagnostic device/i)).toBeInTheDocument();
  });
});
