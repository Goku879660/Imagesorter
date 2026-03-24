import React, { useEffect } from 'react';
import { Routes, Route, NavLink, useNavigate } from 'react-router-dom';
import { LayoutGrid, Settings, BarChart2, LogOut, Camera, SlidersHorizontal } from 'lucide-react';
import clsx from 'clsx';
import { useAppStore } from '../stores/appStore';
import { Dashboard } from './Dashboard';
import { TemplateEditor } from './Template/Editor';
import { Analytics } from './Analytics';
import { SettingsPage } from './SettingsPage';

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutGrid },
  { to: '/template', label: 'Gouden Set', icon: Settings },
  { to: '/analytics', label: 'Analyse', icon: BarChart2 },
  { to: '/settings', label: 'Instellingen', icon: SlidersHorizontal },
];

export const AppShell: React.FC = () => {
  const { garageName, logout, token, fetchTemplates } = useAppStore();
  const navigate = useNavigate();

  useEffect(() => {
    if (!token) return;
    void fetchTemplates();
  }, [token, fetchTemplates]);

  return (
    <div className="flex h-screen bg-carbon-950 overflow-hidden">
      {/* Sidebar nav */}
      <nav className="w-14 lg:w-52 flex flex-col bg-carbon-900 border-r border-carbon-700 shrink-0">
        {/* Logo */}
        <div className="flex items-center gap-2.5 px-3 lg:px-4 py-4 border-b border-carbon-800">
          <div className="w-7 h-7 bg-accent rounded-lg flex items-center justify-center shrink-0">
            <Camera size={14} className="text-white" />
          </div>
          <span className="text-sm font-bold text-white hidden lg:block tracking-tight">AutoSort<span className="text-accent"> AI</span></span>
        </div>

        {/* Nav items */}
        <div className="flex-1 py-3 px-2 space-y-0.5">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) => clsx(
                'flex items-center gap-3 px-2.5 py-2 rounded-xl text-sm font-medium transition-all group',
                isActive
                  ? 'bg-accent text-white'
                  : 'text-carbon-500 hover:text-gray-300 hover:bg-carbon-800'
              )}
            >
              <Icon size={16} className="shrink-0" />
              <span className="hidden lg:block">{label}</span>
            </NavLink>
          ))}
        </div>

        {/* Garage name + logout */}
        <div className="p-2 border-t border-carbon-800">
          <div className="flex items-center gap-2.5 px-2.5 py-2">
            <div className="w-6 h-6 bg-carbon-700 rounded-full flex items-center justify-center shrink-0">
              <span className="text-[10px] text-gray-300 font-bold uppercase">
                {(garageName ?? 'G')[0]}
              </span>
            </div>
            <span className="text-xs text-carbon-500 truncate hidden lg:block flex-1">{garageName}</span>
          </div>
          <button
            onClick={() => { logout(); navigate('/login'); }}
            className="flex items-center gap-3 w-full px-2.5 py-2 rounded-xl text-xs text-carbon-600 hover:text-danger hover:bg-carbon-800 transition-all"
            title="Uitloggen"
          >
            <LogOut size={14} className="shrink-0" />
            <span className="hidden lg:block">Uitloggen</span>
          </button>
        </div>
      </nav>

      {/* Main */}
      <main className="flex-1 flex flex-col overflow-hidden">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/template" element={<TemplateEditor />} />
          <Route path="/analytics" element={<Analytics />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Routes>
      </main>
    </div>
  );
};
