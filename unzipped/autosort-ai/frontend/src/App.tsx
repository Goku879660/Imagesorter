import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAppStore } from './stores/appStore';
import { LoginPage } from './components/LoginPage';
import { AppShell } from './components/AppShell';

function PrivateRoute({ children }: { children: React.ReactNode }) {
  const { token } = useAppStore();
  return token ? <>{children}</> : <Navigate to="/login" replace />;
}

function LoginRoute() {
  const { token } = useAppStore();
  return token ? <Navigate to="/" replace /> : <LoginPage />;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginRoute />} />
        <Route
          path="/*"
          element={
            <PrivateRoute>
              <AppShell />
            </PrivateRoute>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}
