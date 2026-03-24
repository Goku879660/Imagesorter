import React from 'react';
import { KeyRound, SlidersHorizontal, Info } from 'lucide-react';
import { useAppStore } from '../stores/appStore';

export const SettingsPage: React.FC = () => {
  const {
    demoSettings,
    setAutoAcceptThreshold,
    setDemoApiKey,
  } = useAppStore();

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      <div className="px-6 py-4 border-b border-carbon-700 bg-carbon-900/80 backdrop-blur-sm sticky top-0 z-10">
        <h2 className="text-base font-semibold text-gray-100">Instellingen</h2>
        <p className="text-xs text-carbon-500 mt-0.5">
          Demo-instellingen voor acceptatiedrempel en API keys. Alles wordt alleen lokaal in deze browser opgeslagen.
        </p>
      </div>

      <div className="p-6 space-y-6">
        <section className="bg-carbon-800 border border-carbon-700 rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <SlidersHorizontal size={16} className="text-accent" />
            <h3 className="text-sm font-semibold text-gray-100">Dashboard</h3>
          </div>

          <label className="block">
            <span className="text-xs text-carbon-400 block mb-2">Accepteer automatisch vanaf</span>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={0}
                max={99}
                value={demoSettings.autoAcceptThreshold}
                onChange={(e) => setAutoAcceptThreshold(parseInt(e.target.value, 10) || 0)}
                className="flex-1 accent-accent"
              />
              <input
                type="number"
                min={0}
                max={99}
                value={demoSettings.autoAcceptThreshold}
                onChange={(e) => setAutoAcceptThreshold(parseInt(e.target.value, 10) || 0)}
                className="w-16 text-xs bg-carbon-700 border border-carbon-600 rounded-lg px-2 py-1.5 text-gray-200 font-mono text-center focus:outline-none focus:border-accent"
              />
              <span className="text-xs text-carbon-500">%</span>
            </div>
          </label>

          <div className="mt-3 flex items-start gap-2 text-[11px] text-carbon-500">
            <Info size={13} className="mt-0.5 shrink-0" />
            <p>
              Deze waarde wordt gebruikt voor de knop <span className="text-gray-300">Accepteer alle ≥ x%</span> en voor de drempeltekst in de zijbalk.
            </p>
          </div>
        </section>

        <section className="bg-carbon-800 border border-carbon-700 rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <KeyRound size={16} className="text-accent" />
            <h3 className="text-sm font-semibold text-gray-100">API Keys</h3>
          </div>

          <div className="space-y-4">
            {([
              ['gemini', 'Gemini API key'],
              ['openai', 'OpenAI API key'],
              ['anthropic', 'Anthropic API key'],
            ] as const).map(([provider, label]) => (
              <label key={provider} className="block">
                <span className="text-xs text-carbon-400 block mb-1.5">{label}</span>
                <input
                  type="password"
                  value={demoSettings.apiKeys[provider]}
                  onChange={(e) => setDemoApiKey(provider, e.target.value)}
                  placeholder={provider === 'openai' ? 'sk-...' : provider === 'gemini' ? 'AIza...' : 'sk-ant-...'}
                  className="w-full bg-carbon-700 border border-carbon-600 rounded-xl text-sm text-gray-200 placeholder-carbon-500 px-3 py-2.5 focus:outline-none focus:border-accent transition-colors font-mono"
                />
              </label>
            ))}
          </div>

          <p className="mt-3 text-[11px] text-carbon-500 leading-relaxed">
            Deze velden zijn bedoeld om de benodigde keys in demo-modus zichtbaar en invulbaar te maken. In de huidige demo worden ze lokaal bewaard en nog niet server-side gebruikt.
          </p>
        </section>
      </div>
    </div>
  );
};
