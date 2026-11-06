'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { saApi, loadSaToken } from '../../../lib/sa-api';
import { LoadingOverlay } from '@/app/components/LoadingOverlay';

interface Video {
  id: string;
  title: string;
  description: string | null;
  videoUrl: string;
  displayOrder: number;
  active: boolean;
}

const emptyForm = { title: '', description: '', videoUrl: '' };

export default function SuperAdminOnboardingVideos() {
  const router = useRouter();
  const [videos, setVideos] = useState<Video[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState(emptyForm);
  const [showForm, setShowForm] = useState(false);

  function load() {
    saApi.get('/onboarding-videos').then((r) => setVideos(r.data)).catch(() => router.push('/super-admin/login')).finally(() => setLoading(false));
  }

  useEffect(() => {
    loadSaToken();
    load();
  }, []);

  async function createVideo(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await saApi.post('/onboarding-videos', { ...form, displayOrder: videos.length });
      setForm(emptyForm);
      setShowForm(false);
      load();
    } catch (e: any) {
      setError(e.response?.data?.message ?? 'Erro ao criar vídeo');
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(video: Video) {
    await saApi.patch(`/onboarding-videos/${video.id}`, { active: !video.active });
    load();
  }

  async function move(video: Video, direction: -1 | 1) {
    const sorted = [...videos].sort((a, b) => a.displayOrder - b.displayOrder);
    const idx = sorted.findIndex((v) => v.id === video.id);
    const swapWith = sorted[idx + direction];
    if (!swapWith) return;
    await Promise.all([
      saApi.patch(`/onboarding-videos/${video.id}`, { displayOrder: swapWith.displayOrder }),
      saApi.patch(`/onboarding-videos/${swapWith.id}`, { displayOrder: video.displayOrder }),
    ]);
    load();
  }

  async function removeVideo(id: string) {
    if (!confirm('Remover este vídeo?')) return;
    try {
      await saApi.delete(`/onboarding-videos/${id}`);
      setVideos((prev) => prev.filter((v) => v.id !== id));
    } catch {
      setError('Erro ao remover vídeo');
    }
  }

  const sorted = [...videos].sort((a, b) => a.displayOrder - b.displayOrder);

  return (
    <div className="min-h-screen bg-gray-50">
      <LoadingOverlay visible={saving} message="Salvando..." />
      <header className="bg-white border-b border-gray-200 px-6 py-4 flex items-center gap-4">
        <button
          onClick={() => router.push('/super-admin/dashboard')}
          className="cursor-pointer text-gray-500 hover:text-blue-600 text-sm font-medium transition"
        >
          ← Dashboard
        </button>
        <h1 className="text-lg font-bold text-gray-900">Vídeos de Onboarding</h1>
        <div className="ml-auto">
          <button
            onClick={() => setShowForm(!showForm)}
            className="cursor-pointer px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition"
          >
            + Novo Vídeo
          </button>
        </div>
      </header>

      <main className="p-6 max-w-4xl mx-auto">
        <p className="mb-4 text-sm text-gray-500">
          Lista única, visível para todos os tenants em "Primeiros passos" — sobre a metodologia do Clube de Estudos e como usar a ferramenta.
        </p>

        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-600 text-sm">{error}</div>
        )}

        {showForm && (
          <form onSubmit={createVideo} className="mb-8 p-6 bg-white border border-gray-200 rounded-xl space-y-4">
            <h2 className="font-semibold text-gray-900 text-lg">Novo Vídeo</h2>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Título</label>
              <input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Ex.: Bem-vindo ao Clube de Estudos"
                className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-gray-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Descrição (opcional)</label>
              <input
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-gray-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">URL do vídeo (YouTube ou Vimeo)</label>
              <input
                value={form.videoUrl}
                onChange={(e) => setForm({ ...form, videoUrl: e.target.value })}
                placeholder="https://youtube.com/watch?v=..."
                className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-gray-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
              <p className="mt-1 text-xs text-gray-400">Pode colar o link normal — é normalizado automaticamente para o formato de embed.</p>
            </div>
            <div className="flex gap-3">
              <button
                type="submit"
                disabled={saving}
                className="cursor-pointer px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition disabled:opacity-60"
              >
                {saving ? 'Salvando...' : 'Criar Vídeo'}
              </button>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="cursor-pointer px-6 py-2 text-gray-500 hover:text-gray-700 text-sm transition"
              >
                Cancelar
              </button>
            </div>
          </form>
        )}

        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-24 bg-gray-200 animate-pulse rounded-xl" />
            ))}
          </div>
        ) : (
          <div className="grid gap-4">
            {sorted.map((video, idx) => (
              <div key={video.id} className="p-5 bg-white border border-gray-200 rounded-xl flex items-center justify-between hover:border-blue-200 transition">
                <div>
                  <div className="flex items-center gap-3 mb-1">
                    <h3 className="font-semibold text-gray-900">{video.title}</h3>
                    {!video.active && (
                      <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-500 border border-gray-200">Inativo</span>
                    )}
                  </div>
                  {video.description && <p className="text-sm text-gray-500">{video.description}</p>}
                  <p className="mt-1 text-xs text-gray-400 truncate max-w-md">{video.videoUrl}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={() => move(video, -1)} disabled={idx === 0} className="cursor-pointer px-2 py-1 text-gray-400 hover:text-gray-700 disabled:opacity-30 disabled:cursor-not-allowed">↑</button>
                  <button onClick={() => move(video, 1)} disabled={idx === sorted.length - 1} className="cursor-pointer px-2 py-1 text-gray-400 hover:text-gray-700 disabled:opacity-30 disabled:cursor-not-allowed">↓</button>
                  <button onClick={() => toggleActive(video)} className="cursor-pointer px-3 py-1 bg-gray-50 hover:bg-gray-100 text-gray-600 border border-gray-200 rounded text-xs transition">
                    {video.active ? 'Desativar' : 'Ativar'}
                  </button>
                  <button onClick={() => removeVideo(video.id)} className="cursor-pointer px-3 py-1 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 rounded text-xs transition">
                    Remover
                  </button>
                </div>
              </div>
            ))}
            {videos.length === 0 && (
              <div className="py-12 text-center text-gray-400">
                Nenhum vídeo cadastrado. Clique em "Novo Vídeo" para criar o primeiro.
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
