import { describe, it, expect, vi, afterEach } from 'vitest';
import { jobsApi, metaApi, resolveApiUrl } from '../api';

describe('API client', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('fetches health successfully', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ status: 'ok', model_loaded: true }),
      })
    );
    const res = await metaApi.health();
    expect(res.status).toBe('ok');
    expect(res.model_loaded).toBe(true);
  });

  it('parses 4xx detail message cleanly', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 400,
        statusText: 'Bad Request',
        json: async () => ({ detail: 'Only .nii, .nii.gz, and .png uploads are accepted.' }),
      })
    );
    await expect(jobsApi.get('missing')).rejects.toThrow(
      'Only .nii, .nii.gz, and .png uploads are accepted.'
    );
  });

  it('parses 5xx error object message', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
        json: async () => ({ error: { message: 'The server could not complete this request.' } }),
      })
    );
    await expect(metaApi.modelCard()).rejects.toThrow('The server could not complete this request.');
  });

  it('propagates network failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(metaApi.health()).rejects.toThrow('Failed to fetch');
  });

  it('builds canonical slice and preprocessed URLs', () => {
    expect(jobsApi.sliceUrl('abc')).toBe('/api/jobs/abc/slice.png');
    expect(jobsApi.preprocessedUrl('abc')).toBe('/api/jobs/abc/preprocessed.nii.gz');
    expect(resolveApiUrl('/api/jobs/abc/xai/gradcampp/image?key=fused')).toBe(
      '/api/jobs/abc/xai/gradcampp/image?key=fused'
    );
  });
});
