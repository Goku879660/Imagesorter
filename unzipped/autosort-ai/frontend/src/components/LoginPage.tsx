import React, { useState } from 'react';
import { useAppStore } from '../stores/appStore';

const API_BASE = import.meta.env.VITE_API_URL ?? '/api';

async function parseApiResponse(res: Response) {
  const raw = await res.text();

  if (!raw.trim()) {
    return null;
  }

  try {
    return JSON.parse(raw);
  } catch {
    throw new Error('De server gaf geen geldige JSON terug.');
  }
}

export const LoginPage: React.FC = () => {
  const { setAuth } = useAppStore();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [provider, setProvider] = useState<'google' | 'openai'>('google');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Demo login
  const handleDemo = () => {
    setAuth('demo-token', 'garage-demo-001', 'Demo Garage');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const endpoint = mode === 'register' ? '/auth/register' : '/auth/login';
      const body = mode === 'register'
        ? { name, email, ai_provider: provider, api_key: apiKey }
        : { email };

      const res = await fetch(`${API_BASE}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const data = await parseApiResponse(res);

      if (!res.ok) {
        throw new Error(
          data?.error ??
          'Inloggen mislukt. Controleer of de backend op localhost:3001 draait.'
        );
      }

      if (!data?.token || !data?.garage_id) {
        throw new Error('De serverresponse mist logingegevens.');
      }

      setAuth(data.token, data.garage_id, name || email);
    } catch (err: any) {
      setError(err.message || 'Onbekende fout tijdens inloggen.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-carbon-950 flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-3 mb-3">
            <div className="w-10 h-10 bg-accent rounded-xl flex items-center justify-center">
              <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            </div>
            <h1 className="text-2xl font-bold text-white tracking-tight">AutoSort <span className="text-accent">AI</span></h1>
          </div>
          <p className="text-sm text-carbon-500">Automatisch foto's classificeren &amp; sorteren</p>
        </div>

        <div className="bg-carbon-800 border border-carbon-700 rounded-2xl p-6">
          {/* Mode tabs */}
          <div className="flex bg-carbon-900 rounded-xl p-1 mb-5">
            {(['login', 'register'] as const).map(m => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`flex-1 py-1.5 text-sm rounded-lg transition-all font-medium ${
                  mode === m ? 'bg-carbon-700 text-gray-100 shadow' : 'text-carbon-500 hover:text-gray-300'
                }`}
              >
                {m === 'login' ? 'Inloggen' : 'Registreren'}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            {mode === 'register' && (
              <div>
                <label className="text-xs text-carbon-500 mb-1 block">Garagenaam</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="w-full bg-carbon-700 border border-carbon-600 rounded-xl text-sm text-gray-200 px-3 py-2.5 focus:outline-none focus:border-accent transition-colors"
                  placeholder="Garage De Vries"
                />
              </div>
            )}

            <div>
              <label className="text-xs text-carbon-500 mb-1 block">E-mailadres</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full bg-carbon-700 border border-carbon-600 rounded-xl text-sm text-gray-200 px-3 py-2.5 focus:outline-none focus:border-accent transition-colors"
                placeholder="jij@garage.nl"
              />
            </div>

            {mode === 'register' && (
              <>
                <div>
                  <label className="text-xs text-carbon-500 mb-1 block">AI Provider</label>
                  <select
                    value={provider}
                    onChange={(e) => setProvider(e.target.value as any)}
                    className="w-full bg-carbon-700 border border-carbon-600 rounded-xl text-sm text-gray-200 px-3 py-2.5 focus:outline-none focus:border-accent"
                  >
                    <option value="google">Google (Gemini)</option>
                    <option value="openai">OpenAI (GPT-4o)</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs text-carbon-500 mb-1 block">API Key (versleuteld opgeslagen)</label>
                  <input
                    type="password"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    className="w-full bg-carbon-700 border border-carbon-600 rounded-xl text-sm text-gray-200 px-3 py-2.5 focus:outline-none focus:border-accent transition-colors font-mono"
                    placeholder="sk-... of AIza..."
                  />
                </div>
              </>
            )}

            {error && (
              <p className="text-xs text-danger bg-danger/10 border border-danger/20 rounded-lg px-3 py-2">{error}</p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-accent hover:bg-accent-hover text-white text-sm font-semibold py-2.5 rounded-xl transition-all disabled:opacity-60 mt-1"
            >
              {loading ? 'Even geduld…' : mode === 'login' ? 'Inloggen' : 'Account aanmaken'}
            </button>
          </form>

          <div className="mt-4 pt-4 border-t border-carbon-700">
            <button
              onClick={handleDemo}
              className="w-full text-sm text-carbon-500 hover:text-gray-300 py-2 rounded-xl border border-carbon-700 hover:border-carbon-600 hover:bg-carbon-700 transition-all"
            >
              Demo starten zonder account
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
