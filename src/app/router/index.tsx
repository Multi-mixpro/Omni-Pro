import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { lazy, Suspense } from 'react';
import { AuthGate } from '@/core/auth/AuthGate';
import { useAuth } from '@/core/auth/useAuth';
import { AccountSignOut } from '@/core/auth/AccountSignOut';
import { workspaceAccess } from '@/core/auth/workspaceAccess';
import { SettingsPage } from '@/modules/launch/settings/SettingsPage';
import { Navigate, RouterProvider, useLocation } from './simpleRouter';
import { WorkspacePicker } from './WorkspacePicker';
import { ThemeControl } from './ThemeControl';

const PatenApp = lazy(() => import('@/modules/launch/paten/App'));
const CreativeWorkspace = lazy(() => import('@/modules/launch/creative/CreativeWorkspace'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 2 * 60_000,
      gcTime: 15 * 60_000,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
    },
  },
});

function BootScreen() {
  return (
    <div className="boot-screen" role="status" aria-live="polite">
      <div className="brand-mark">GG</div>
      <div className="boot-line" />
      <p>Menyiapkan Product Launch OS…</p>
    </div>
  );
}

function ProtectedPatenApp() {
  const auth = useAuth();
  if (auth.isLoading) return <BootScreen />;

  if (!auth.data?.session || !auth.data.profile?.is_active || !workspaceAccess(auth.data.permissions).launch) {
    return <AuthGate />;
  }

  return (
    <Suspense fallback={<BootScreen />}>
      <PatenApp
        currentUser={{
          id: auth.data.profile.id,
          name: auth.data.profile.full_name,
          jobTitle: auth.data.profile.job_title,
          avatarUrl: auth.data.profile.avatar_url,
        }}
        permissions={auth.data.permissions}
      />
    </Suspense>
  );
}

function ProtectedSettingsPage() {
  const auth = useAuth();
  if (auth.isLoading) return <BootScreen />;

  if (!auth.data?.session || !auth.data.profile?.is_active || !workspaceAccess(auth.data.permissions).admin) {
    return <AuthGate />;
  }

  return (
    <div className="paten-shell min-h-screen text-slate-900 font-sans antialiased">
      <main className="py-4">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6">
          <a
            href="/launch/app/today"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-slate-200 text-xs font-bold text-slate-600 hover:text-slate-900 hover:border-slate-300 shadow-2xs transition-colors"
          >
            ← Kembali ke Product Launch OS
          </a>
          <AccountSignOut name={auth.data.profile.full_name} className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-bold" />
        </div>
        <SettingsPage />
      </main>
    </div>
  );
}

function RouteView() {
  const { pathname } = useLocation();

  if (pathname === '/' || pathname === '') {
    return <Navigate to="/launch/login" replace />;
  }

  if (pathname === '/launch' || pathname === '/launch/' || pathname === '/launch/login') {
    return <AuthGate />;
  }

  if (pathname === '/launch/app/settings' || pathname === '/launch/app/settings/') {
    return <ProtectedSettingsPage />;
  }
  if (pathname === '/launch/app/creative' || pathname === '/launch/app/creative/') {
    return <ProtectedCreativeWorkspace />;
  }

  if (pathname === '/launch/app' || pathname === '/launch/app/') {
    return <ProtectedWorkspacePicker />;
  }

  if (pathname.startsWith('/launch/app/')) {
    return <ProtectedPatenApp />;
  }

  return <Navigate to="/launch/login" replace />;
}

function ProtectedWorkspacePicker() {
  const auth = useAuth();
  if (auth.isLoading) return <BootScreen />;
  const permissions = auth.data?.permissions ?? [];
  if (!auth.data?.session || !auth.data.profile?.is_active || !workspaceAccess(permissions).both) return <AuthGate />;
  return <WorkspacePicker name={auth.data.profile.full_name} userId={auth.data.profile.id}
    jobTitle={auth.data.profile.job_title} permissions={permissions} />;
}

function ProtectedCreativeWorkspace() {
  const auth = useAuth();
  if (auth.isLoading) return <BootScreen />;
  const permissions = auth.data?.permissions ?? [];
  const access = workspaceAccess(permissions);
  if (!auth.data?.session || !auth.data.profile?.is_active || !access.creative) {
    return <AuthGate />;
  }
  return <Suspense fallback={<BootScreen />}>
    <CreativeWorkspace key={auth.data.profile.id} userId={auth.data.profile.id} userName={auth.data.profile.full_name}
      canEdit={access.creativeEdit} canRemove={access.creativeRemove} canSwitchWorkspace={access.both}
      permissions={permissions} />
  </Suspense>;
}

export function AppRouter() {
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider>
        <RouteView />
        <ThemeControl />
      </RouterProvider>
    </QueryClientProvider>
  );
}
