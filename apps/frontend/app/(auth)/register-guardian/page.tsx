'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { api } from '@/app/lib/api';
import { Spinner } from '@/app/components/Spinner';

interface Student { id: string; name: string }

const inputCls = 'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500 disabled:bg-gray-50 disabled:opacity-60';

export default function RegisterGuardianPage() {
  const [step, setStep] = useState<1 | 2 | 'done'>(1);
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const [search, setSearch] = useState('');
  const [results, setResults] = useState<Student[]>([]);
  const [searching, setSearching] = useState(false);
  const [selected, setSelected] = useState<Student[]>([]);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (search.trim().length < 2) {
      setResults([]);
      return;
    }
    debounceRef.current = setTimeout(() => {
      setSearching(true);
      api.get<Student[]>(`/guardian-requests/students?q=${encodeURIComponent(search.trim())}`)
        .then(({ data }) => setResults(data))
        .catch(() => setResults([]))
        .finally(() => setSearching(false));
    }, 300);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [search]);

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  function goToStep2(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (form.password.length < 6) {
      setError('A senha deve ter pelo menos 6 caracteres');
      return;
    }
    setStep(2);
  }

  function addStudent(student: Student) {
    if (selected.some((s) => s.id === student.id)) return;
    setSelected((prev) => [...prev, student]);
    setSearch('');
    setResults([]);
  }

  function removeStudent(id: string) {
    setSelected((prev) => prev.filter((s) => s.id !== id));
  }

  async function submitRequest() {
    if (selected.length === 0) {
      setError('Selecione ao menos um aluno');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await api.post('/guardian-requests', {
        name: form.name,
        email: form.email,
        password: form.password,
        studentIds: selected.map((s) => s.id),
      });
      setStep('done');
    } catch (err: any) {
      setError(err.response?.data?.message ?? 'Erro ao enviar solicitação');
    } finally {
      setLoading(false);
    }
  }

  if (step === 'done') {
    return (
      <div className="space-y-4 text-center">
        <h2 className="text-xl font-semibold text-gray-900">Solicitação enviada</h2>
        <p className="text-sm text-gray-500">
          A escola vai analisar seu pedido e liberar seu acesso em breve. Você vai conseguir entrar assim que for aprovado.
        </p>
        <Link href="/login" className="inline-block text-sm text-brand-600 hover:underline">Voltar para o login</Link>
      </div>
    );
  }

  if (step === 1) {
    return (
      <form onSubmit={goToStep2} className="space-y-4">
        <div>
          <h2 className="text-xl font-semibold text-gray-900">Sou responsável por um aluno</h2>
          <p className="mt-1 text-sm text-gray-500">Crie seu acesso — a escola precisa aprovar antes de você poder entrar</p>
        </div>

        {error && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-600">{error}</div>}

        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Seu nome</label>
          <input name="name" required value={form.name} onChange={handleChange} className={inputCls} placeholder="Maria Silva" />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">E-mail</label>
          <input name="email" type="email" required value={form.email} onChange={handleChange} className={inputCls} placeholder="maria@email.com" />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Senha</label>
          <input name="password" type="password" required minLength={6} value={form.password} onChange={handleChange} className={inputCls} placeholder="Mínimo 6 caracteres" />
        </div>

        <button type="submit" className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand-600 py-2.5 text-sm font-medium text-white hover:bg-brand-700">
          Continuar
        </button>

        <p className="text-center text-sm text-gray-500">
          Já tem conta? <Link href="/login" className="text-brand-600 hover:underline">Entrar</Link>
        </p>
      </form>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold text-gray-900">De qual aluno você é responsável?</h2>
        <p className="mt-1 text-sm text-gray-500">Busque pelo nome — pode selecionar mais de um</p>
      </div>

      {error && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-600">{error}</div>}

      {selected.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {selected.map((s) => (
            <span key={s.id} className="flex items-center gap-1 rounded-full bg-brand-50 px-3 py-1 text-xs font-medium text-brand-700">
              {s.name}
              <button type="button" onClick={() => removeStudent(s.id)} className="text-brand-400 hover:text-brand-600">×</button>
            </span>
          ))}
        </div>
      )}

      <div className="relative">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className={inputCls}
          placeholder="Digite o nome do aluno..."
          disabled={loading}
        />
        {searching && <div className="absolute right-3 top-2.5"><Spinner size="sm" /></div>}
        {results.length > 0 && (
          <div className="absolute z-10 mt-1 w-full rounded-lg border border-gray-200 bg-white shadow-lg">
            {results.map((s) => (
              <button
                type="button"
                key={s.id}
                onClick={() => addStudent(s)}
                className="block w-full px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-50"
              >
                {s.name}
              </button>
            ))}
          </div>
        )}
      </div>

      <button
        onClick={submitRequest}
        disabled={loading || selected.length === 0}
        className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand-600 py-2.5 text-sm font-medium text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loading ? <><Spinner size="sm" className="text-white" /> Enviando...</> : 'Enviar solicitação'}
      </button>
      <button type="button" onClick={() => setStep(1)} className="w-full text-center text-sm text-gray-500 hover:underline">
        ← Voltar
      </button>
    </div>
  );
}
