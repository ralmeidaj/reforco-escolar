'use client';

import { useState, useEffect } from 'react';
import { api } from '@/app/lib/api';

interface Video {
  id: string;
  title: string;
  description: string | null;
  videoUrl: string;
}

export default function OnboardingPage() {
  const [videos, setVideos] = useState<Video[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get<Video[]>('/onboarding-videos')
      .then(({ data }) => setVideos(data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Primeiros passos</h1>
        <p className="mt-1 text-sm text-gray-500">Vídeos sobre a metodologia do Clube de Estudos e como usar a ferramenta</p>
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => <div key={i} className="aspect-video w-full animate-pulse rounded-2xl bg-gray-100" />)}
        </div>
      ) : videos.length === 0 ? (
        <div className="rounded-2xl bg-white p-8 text-center shadow-sm">
          <p className="text-sm text-gray-500">Nenhum vídeo disponível no momento.</p>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {videos.map((video) => (
            <div key={video.id} className="rounded-2xl bg-white p-4 shadow-sm space-y-3">
              <div className="aspect-video w-full overflow-hidden rounded-xl bg-gray-100">
                <iframe
                  src={video.videoUrl}
                  title={video.title}
                  className="h-full w-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-gray-900">{video.title}</h2>
                {video.description && <p className="mt-1 text-sm text-gray-500">{video.description}</p>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
