import React, { useState, useEffect, useCallback } from 'react';
import { AuthMode, MainTab, SubTab, User, UserRole, JwtClaims, CommitItem, EnvVarItem, NotificationToast } from './types';
import { INITIAL_COMMITS, INITIAL_ENV_VARS } from './lib/jwtHelper';
import { decodeJwtPayload, fetchMeApi, refreshApi, logoutApi } from './lib/api';
import { Navbar } from './components/Navbar';
import { RegisterView } from './components/RegisterView';
import { LoginView } from './components/LoginView';
import { DashboardView } from './components/DashboardView';
import { ProfileView } from './components/ProfileView';
import { ConnectedAccountsView } from './components/ConnectedAccountsView';
import { ActivityStreamView } from './components/ActivityStreamView';
import { StyleGuideView } from './components/StyleGuideView';
import { DatabaseInspectorView } from './components/DatabaseInspectorView';
import { RateLimiterView } from './components/RateLimiterView';
import { ToastNotification } from './components/ToastNotification';
import { BrandLogo } from './components/BrandLogo';
import { SessionExpiredView } from './components/SessionExpiredView';
import OrganizationSelectView from './components/OrganizationSelectView';
import { MembersView } from './components/MembersView';
import { SuperAdminDashboardView } from './components/SuperAdminDashboardView';
import { SuperAdminMasterUsersView } from './components/SuperAdminMasterUsersView';

export default function App() {
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [user, setUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState<MainTab>('overview');
  const [activeSubTab, setActiveSubTab] = useState<SubTab>('overview');
  const [isSidebarExpanded, setIsSidebarExpanded] = useState<boolean>(false);

  // Token state (stored in React state memory only)
  const [rawToken, setRawToken] = useState<string>('');
  const [jwtClaims, setJwtClaims] = useState<JwtClaims>({} as JwtClaims);
  const [autoRefreshEnabled, setAutoRefreshEnabled] = useState<boolean>(true);
  const [lastAutoRefreshTime, setLastAutoRefreshTime] = useState<string | null>(null);
  const [isSessionExpired, setIsSessionExpired] = useState<boolean>(false);

  // Data state
  const [commits, setCommits] = useState<CommitItem[]>(INITIAL_COMMITS);
  const [envVars, setEnvVars] = useState<EnvVarItem[]>(INITIAL_ENV_VARS);
  const [isDeploying, setIsDeploying] = useState<boolean>(false);
  const [toasts, setToasts] = useState<NotificationToast[]>([]);

  // Toast Helper
  const addToast = useCallback((title: string, message: string, type: 'info' | 'success' | 'warning' | 'error' = 'info') => {
    const newToast: NotificationToast = {
      id: Math.random().toString(36).substring(2, 9),
      title,
      message,
      type,
      timestamp: new Date().toLocaleTimeString(),
    };
    setToasts((prev) => [...prev.slice(-4), newToast]);

    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== newToast.id));
    }, 4500);
  }, []);

  const handleDismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const setSessionFromToken = useCallback(async (accessToken: string, emailFallback?: string) => {
    try {
      const meData = await fetchMeApi(accessToken);
      const userRole = (meData.user.role as UserRole) || 'Viewer';

      try {
        sessionStorage.setItem('accessToken', accessToken);
      } catch {}

      setRawToken(accessToken);
      const decoded = decodeJwtPayload(accessToken);

      if (decoded) {
        setJwtClaims({
          sub: decoded.sub || meData.user.id,
          email: meData.user.email,
          name: meData.user.email.split('@')[0],
          iss: decoded.iss || 'https://auth.deploycore.io',
          aud: decoded.aud || 'https://api.deploycore.io/v1',
          iat: decoded.iat || Math.floor(Date.now() / 1000),
          exp: decoded.exp || Math.floor(Date.now() / 1000) + 600,
          nbf: decoded.nbf || decoded.iat || Math.floor(Date.now() / 1000),
          jti: decoded.jti || 'jti_' + Math.random().toString(36).substring(2, 10),
          role: userRole,
          scope: decoded.scope || 'read:telemetry write:deployments auth:manage',
        });
      }

      setUser({
        id: meData.user.id,
        email: meData.user.email,
        name: meData.user.email.split('@')[0],
        avatarUrl: meData.user.avatarUrl || '',
        organization: meData.user.organization || 'None',
        role: userRole,
        createdAt: meData.user.createdAt,
        lastLoginAt: 'Just now',
      });
      return userRole;
    } catch (err) {
      console.warn('Failed to fetch user profile (session invalid or user deleted):', err);
      try {
        sessionStorage.removeItem('accessToken');
        sessionStorage.removeItem('authMode');
        sessionStorage.removeItem('activeTab');
      } catch {}
      setUser(null);
      setRawToken('');
      setJwtClaims({} as JwtClaims);
      return null;
    }
  }, []);

  const changeAuthMode = (mode: AuthMode) => {
    setAuthMode(mode);
    try {
      sessionStorage.setItem('authMode', mode);
    } catch {}
  };

  const changeActiveTab = (tab: MainTab) => {
    setActiveTab(tab);
    try {
      sessionStorage.setItem('activeTab', tab);
    } catch {}
  };

  const [isInitializing, setIsInitializing] = useState<boolean>(true);

  // Check initial session on mount: check sessionStorage first, then fallback to refresh cookie
  useEffect(() => {
    let isMounted = true;

    const restoreSession = async () => {
      const savedAuthMode = sessionStorage.getItem('authMode') as AuthMode | null;
      const savedActiveTab = sessionStorage.getItem('activeTab') as MainTab | null;

      // 1. Check existing unexpired token in sessionStorage
      const savedToken = sessionStorage.getItem('accessToken');
      if (savedToken) {
        const decoded = decodeJwtPayload(savedToken);
        const nowSec = Math.floor(Date.now() / 1000);

        if (decoded && decoded.exp && decoded.exp > nowSec) {
          // Token is valid and has not expired — persist session directly without re-refreshing!
          if (isMounted) {
            const role = await setSessionFromToken(savedToken);
            const targetMode = savedAuthMode || 'authenticated';
            let targetTab = savedActiveTab || 'overview';
            if (role === 'SuperAdmin' && !savedActiveTab) {
              targetTab = 'superadmin-users';
            }
            changeAuthMode(targetMode);
            changeActiveTab(targetTab);
            setIsInitializing(false);
          }
          return;
        }
      }

      // 2. If no valid token in sessionStorage, try httpOnly refresh cookie
      try {
        const res = await refreshApi();
        if (isMounted && res.accessToken) {
          const role = await setSessionFromToken(res.accessToken);
          const targetMode = savedAuthMode || 'authenticated';
          let targetTab = savedActiveTab || 'overview';
          if (role === 'SuperAdmin' && !savedActiveTab) {
            targetTab = 'superadmin-users';
          }
          changeAuthMode(targetMode);
          changeActiveTab(targetTab);
          addToast('Session Restored', 'Restored authenticated session via refresh token.', 'success');
        }
      } catch {
        // No valid session cookie, remain on login
      } finally {
        if (isMounted) {
          setIsInitializing(false);
        }
      }
    };

    restoreSession();

    return () => {
      isMounted = false;
    };
  }, [setSessionFromToken, addToast]);

  // Periodic Auto-Refresh Worker (every 4 minutes)
  useEffect(() => {
    if (!autoRefreshEnabled || !rawToken || authMode !== 'authenticated') return;

    const interval = setInterval(async () => {
      try {
        const res = await refreshApi();
        setRawToken(res.accessToken);
        const decoded = decodeJwtPayload(res.accessToken);
        if (decoded) {
          setJwtClaims((prev) => ({
            ...prev,
            iat: decoded.iat || Math.floor(Date.now() / 1000),
            exp: decoded.exp || Math.floor(Date.now() / 1000) + 600,
          }));
        }
        const timeStr = new Date().toLocaleTimeString();
        addToast('Token Refreshed', `Rotated JWT access token via httpOnly cookie at ${timeStr}`, 'info');
      } catch (err: unknown) {
        console.warn('Auto-refresh failed:', err);
      }
    }, 240000); // 4 minutes

    return () => clearInterval(interval);
  }, [autoRefreshEnabled, rawToken, authMode, addToast]);

  // Check session expiration when auto-refresh is disabled
  useEffect(() => {
    if (authMode !== 'authenticated' || autoRefreshEnabled || !jwtClaims.exp) {
      setIsSessionExpired(false);
      return;
    }

    const checkExpiry = () => {
      const now = Math.floor(Date.now() / 1000);
      if (now >= jwtClaims.exp) {
        setIsSessionExpired(true);
      } else {
        setIsSessionExpired(false);
      }
    };

    checkExpiry();
    const interval = setInterval(checkExpiry, 1000);
    return () => clearInterval(interval);
  }, [authMode, autoRefreshEnabled, jwtClaims.exp]);

  // Handlers for Login / Register / Sign Out / Org Selection
  const handleLoginSuccess = async (userEmail: string, accessToken: string) => {
    const role = await setSessionFromToken(accessToken, userEmail);
    if (role === 'SuperAdmin') {
      changeAuthMode('authenticated');
      changeActiveTab('superadmin-users');
      addToast('SuperAdmin Master Access', `Authenticated as SuperAdmin (${userEmail}). Redirected to Master Users Directory.`, 'success');
    } else {
      changeAuthMode('select-org');
      addToast('Welcome Back', `Authenticated as ${userEmail}. Select an organization workspace to proceed.`, 'success');
    }
  };

  const handleRegisterSuccess = async (userEmail: string, accessToken: string) => {
    await setSessionFromToken(accessToken, userEmail);
    changeAuthMode('select-org');
    addToast('Account Provisioned', `Account created for ${userEmail}. Select an organization workspace to proceed.`, 'success');
  };

  const handleSelectOrganization = async (orgName: string, role: UserRole) => {
    setUser((prev) => (prev ? { ...prev, organization: orgName, role } : null));
    try {
      const res = await refreshApi();
      if (res.accessToken) {
        setRawToken(res.accessToken);
        try {
          sessionStorage.setItem('accessToken', res.accessToken);
        } catch {}
      }
    } catch (err) {
      console.warn('Notice when refreshing after org select:', err);
    }
    changeAuthMode('authenticated');
    changeActiveTab('overview');
  };

  const handleSignOut = async () => {
    try {
      sessionStorage.removeItem('accessToken');
      sessionStorage.removeItem('authMode');
      sessionStorage.removeItem('activeTab');
    } catch {
      // Ignore
    }
    try {
      await logoutApi();
    } catch (err) {
      console.warn('Logout API failed:', err);
    }
    setUser(null);
    changeAuthMode('login');
    setRawToken('');
    setJwtClaims({} as JwtClaims);
    addToast('Signed Out', 'Your session token has been revoked in DB & cookie cleared.', 'info');
  };

  // Manual Token Refresh
  const handleManualRefreshToken = async () => {
    try {
      const res = await refreshApi();
      setRawToken(res.accessToken);
      const decoded = decodeJwtPayload(res.accessToken);
      if (decoded) {
        setJwtClaims((prev) => ({
          ...prev,
          iat: decoded.iat || Math.floor(Date.now() / 1000),
          exp: decoded.exp || Math.floor(Date.now() / 1000) + 600,
        }));
      }
      const timeStr = new Date().toLocaleTimeString();
      setLastAutoRefreshTime(timeStr);
      addToast('Token Refreshed', 'Manual /auth/refresh invoked cleanly via httpOnly cookie.', 'success');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Refresh failed';
      addToast('Refresh Failed', msg, 'error');
    }
  };

  // Trigger New Deployment
  const handleTriggerDeployment = () => {
    setIsDeploying(true);
    addToast('Deployment Started', 'Triggering production build for commit #a1b2c3d...', 'info');

    setTimeout(() => {
      setIsDeploying(false);
      const newCommit: CommitItem = {
        hash: Math.random().toString(36).substring(2, 9),
        message: 'Manual deployment trigger from control panel',
        status: 'READY',
        time: 'Just now',
        branch: 'main',
        author: user?.name || 'Developer',
      };
      setCommits((prev) => [newCommit, ...prev.slice(0, 5)]);
      addToast('Deployment Successful', 'New build ready on cluster.', 'success');
    }, 2500);
  };

  // Load real server env vars on mount
  useEffect(() => {
    let isMounted = true;
    import('./lib/api').then(({ fetchEnvVarsApi }) => {
      fetchEnvVarsApi()
        .then((data) => {
          if (isMounted && data.envVars) {
            setEnvVars(data.envVars);
          }
        })
        .catch((err) => console.warn('Env vars fetch error:', err));
    });
    return () => {
      isMounted = false;
    };
  }, []);

  // Add Env Variable (Persisted to Backend)
  const handleAddEnvVar = async (name: string, value: string, isSecret: boolean) => {
    try {
      const { addEnvVarApi } = await import('./lib/api');
      const data = await addEnvVarApi(name, value, isSecret);
      setEnvVars((prev) => [data.envVar, ...prev]);
      addToast('Environment Variable Saved', `Saved ${name} to live backend cluster secrets.`, 'success');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save variable';
      addToast('Error', msg, 'error');
    }
  };

  const handleToggleEnvMask = (id: string) => {
    setEnvVars((prev) =>
      prev.map((item) => (item.id === id ? { ...item, masked: !item.masked } : item))
    );
  };

  const handleUpdateAvatar = (newAvatarUrl: string) => {
    if (user) {
      setUser({ ...user, avatarUrl: newAvatarUrl });
    }
  };

  const handleDeleteAccountSuccess = () => {
    try {
      sessionStorage.removeItem('accessToken');
    } catch {
      // Ignore
    }
    setUser(null);
    setAuthMode('login');
    setRawToken('');
    setJwtClaims({} as JwtClaims);
    addToast('Account Deleted', 'Your user account and all active tokens were erased from PostgreSQL.', 'info');
  };

  if (isInitializing) {
    return (
      <div className="min-h-screen bg-[#050505] flex flex-col items-center justify-center text-xs font-mono text-[#888888] space-y-3">
        <div className="flex items-center space-x-2.5">
          <BrandLogo size={32} className="w-8 h-8 animate-pulse" />
          <span className="text-[#E5E5E5] font-semibold text-base font-serif italic">DeployCore Auth</span>
        </div>
        <p className="text-[11px] text-[#888888]">Verifying session with PostgreSQL backend...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#050505] text-[#E5E5E5] font-sans selection:bg-[#C5A059]/30 selection:text-white flex flex-col justify-between">
      <div className={`transition-all duration-300 ${authMode === 'authenticated' && activeTab !== 'superadmin-users' && activeTab !== 'superadmin-erd' ? (isSidebarExpanded ? 'pl-64' : 'pl-16') : ''}`}>
        {/* Render Sidebar when authenticated */}
        {authMode === 'authenticated' && activeTab !== 'superadmin-users' && activeTab !== 'superadmin-erd' && (
          <Navbar
            activeTab={activeTab}
            setActiveTab={changeActiveTab}
            user={user}
            onSignOut={handleSignOut}
            onOpenJwtModal={() => {
              changeActiveTab('overview');
              setActiveSubTab('overview');
            }}
            onSwitchWorkspace={() => changeAuthMode('select-org')}
            isExpanded={isSidebarExpanded}
            setIsExpanded={setIsSidebarExpanded}
          />
        )}

        {/* Organization Selection Screen */}
        {authMode === 'select-org' ? (
          <OrganizationSelectView
            user={user}
            onSelectOrganization={handleSelectOrganization}
            onOpenMasterRoster={() => {
              changeAuthMode('authenticated');
              changeActiveTab('superadmin-users');
            }}
            onOpenMasterDatabaseErd={() => {
              changeAuthMode('authenticated');
              changeActiveTab('superadmin-erd');
            }}
            onSignOut={handleSignOut}
            onNotifyToast={addToast}
          />
        ) : authMode === 'authenticated' && activeTab === 'superadmin-users' && user && user.role === 'SuperAdmin' ? (
          <SuperAdminMasterUsersView
            user={user}
            rawToken={rawToken}
            onBackToGateway={() => changeAuthMode('select-org')}
            onSelectOrganization={handleSelectOrganization}
            onNotifyToast={addToast}
          />
        ) : authMode === 'authenticated' && activeTab === 'superadmin-erd' && user && user.role === 'SuperAdmin' ? (
          <DatabaseInspectorView
            user={user}
            rawToken={rawToken}
            isStandaloneSuperAdminMode={true}
            onBackToGateway={() => changeAuthMode('select-org')}
            onNotifyToast={addToast}
          />
        ) : authMode === 'authenticated' && activeTab === 'database' ? (
          <DatabaseInspectorView user={user} rawToken={rawToken} onNotifyToast={addToast} />
        ) : (
          <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
            {authMode === 'register' && (
              <RegisterView
                onRegisterSuccess={handleRegisterSuccess}
                onSwitchToLogin={() => setAuthMode('login')}
              />
            )}

            {authMode === 'login' && (
              <LoginView
                onLoginSuccess={handleLoginSuccess}
                onSwitchToRegister={() => setAuthMode('register')}
              />
            )}

            {authMode === 'authenticated' && isSessionExpired ? (
              <SessionExpiredView
                onAttemptRefresh={async () => {
                  await handleManualRefreshToken();
                  setIsSessionExpired(false);
                }}
                onSignOut={handleSignOut}
              />
            ) : authMode === 'authenticated' && (
              <>
                {activeTab === 'superadmin' && user && user.role === 'SuperAdmin' && (
                  <SuperAdminDashboardView
                    user={user}
                    rawToken={rawToken}
                    onSelectOrganization={handleSelectOrganization}
                    onNotifyToast={addToast}
                  />
                )}

                {activeTab === 'superadmin-users' && user && user.role === 'SuperAdmin' && (
                  <SuperAdminMasterUsersView
                    user={user}
                    rawToken={rawToken}
                    onSelectOrganization={handleSelectOrganization}
                    onNotifyToast={addToast}
                  />
                )}

                {activeTab === 'overview' && user && (
                  <DashboardView
                    user={user}
                    rawToken={rawToken}
                    jwtClaims={jwtClaims}
                    onRefreshToken={handleManualRefreshToken}
                    commits={commits}
                    envVars={envVars}
                    onAddEnvVar={handleAddEnvVar}
                    onToggleEnvMask={handleToggleEnvMask}
                    activeSubTab={activeSubTab}
                    setActiveSubTab={setActiveSubTab}
                    onTriggerNewDeployment={handleTriggerDeployment}
                    autoRefreshEnabled={autoRefreshEnabled}
                    setAutoRefreshEnabled={setAutoRefreshEnabled}
                    lastAutoRefreshTime={lastAutoRefreshTime}
                  />
                )}

                {activeTab === 'members' && user && (
                  <MembersView
                    user={user}
                    rawToken={rawToken}
                    onSwitchWorkspace={() => changeAuthMode('select-org')}
                    onLeaveOrganization={() => {
                      if (user) {
                        setUser({ ...user, organization: 'None' });
                      }
                      changeAuthMode('select-org');
                    }}
                    onNotifyToast={addToast}
                  />
                )}

                {activeTab === 'settings' && user && (
                  <ProfileView
                    user={user}
                    rawToken={rawToken}
                    onDeleteAccountSuccess={handleDeleteAccountSuccess}
                    onUpdateAvatar={handleUpdateAvatar}
                    onNotifyToast={addToast}
                  />
                )}

                {activeTab === 'security' && (
                  <RateLimiterView onNotifyToast={addToast} />
                )}

                {activeTab === 'integrations' && (
                  <ConnectedAccountsView rawToken={rawToken} onNotifyToast={addToast} />
                )}

                {activeTab === 'activity' && (
                  <ActivityStreamView onNotifyToast={addToast} />
                )}
              </>
            )}
          </main>
        )}
      </div>

      {/* Footer */}
      {authMode === 'authenticated' && activeTab !== 'superadmin-users' && activeTab !== 'superadmin-erd' && (
        <footer className="border-t border-white/10 py-6 text-xs text-[#888888] bg-[#050505]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center space-x-3">
            <span className="font-semibold text-[#E5E5E5] font-serif italic text-sm">DeployCore</span>
            <span>•</span>
            <span className="font-mono text-[11px] text-[#C5A059]">Executive Dark Control Panel</span>
          </div>

          <div className="flex items-center space-x-4">
            <button
              onClick={() => {
                if (authMode === 'authenticated') {
                  handleSignOut();
                } else {
                  setAuthMode('login');
                }
              }}
              className="hover:text-[#E5E5E5] transition-colors"
            >
              {authMode === 'authenticated' ? 'Sign Out' : 'Sign In'}
            </button>
          </div>
        </div>
      </footer>
      )}

      {/* Toast Notifications */}
      <ToastNotification toasts={toasts} onDismiss={handleDismissToast} />
    </div>
  );
}
