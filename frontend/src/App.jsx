import { useCallback, useEffect, useState } from 'react';
import { AdminSimulatorPanel } from './components/AdminSimulatorPanel';
import { AskMatchPanel } from './components/AskMatchPanel';
import { CommentaryFeed } from './components/CommentaryFeed';
import { FanChatPanel } from './components/FanChatPanel';
import { Layout } from './components/Layout';
import { LeaderboardCard } from './components/LeaderboardCard';
import { PredictionsPanel } from './components/PredictionsPanel';
import { ProtectedRoute } from './components/ProtectedRoute';
import { ScoreboardCard } from './components/ScoreboardCard';
import { StatusCard } from './components/StatusCard';
import { AuthProvider, useAuth } from './context/AuthContext';
import { useMatchWebSocket } from './hooks/useMatchWebSocket';
import { LoginPage } from './pages/LoginPage';
import { SignupPage } from './pages/SignupPage';
import { fetchHealth } from './services/healthService';
import { fetchMatch } from './services/matchService';

function MatchCentreDashboard() {
  const { user } = useAuth();
  const [apiStatus, setApiStatus] = useState('checking');
  const [matchData, setMatchData] = useState(null);
  const {
    balls,
    latestBall,
    lastSeq,
    connectionStatus,
    lastOverCompleted,
    leaderboardUpdate,
    latestChatMessage,
    reconnectCount,
    matchResetCount,
  } = useMatchWebSocket('demo');

  const refreshMatch = useCallback(() => {
    fetchMatch('demo')
      .then((data) => setMatchData(data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;

    fetchHealth()
      .then((data) => {
        if (active) setApiStatus(data.status === 'ok' ? 'ok' : 'error');
      })
      .catch(() => {
        if (active) setApiStatus('error');
      });

    fetchMatch('demo')
      .then((data) => {
        if (active) setMatchData(data);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [matchResetCount]);

  return (
    <>
      <ScoreboardCard
        matchData={matchData}
        balls={balls}
        latestBall={latestBall}
        connectionStatus={connectionStatus}
        lastSeq={lastSeq}
      />

      <AdminSimulatorPanel onMatchReset={refreshMatch} />

      <div className="match-grid">
        <PredictionsPanel
          matchData={matchData}
          balls={balls}
          latestBall={latestBall}
          lastOverCompleted={lastOverCompleted}
        />
        <LeaderboardCard
          leaderboardUpdate={leaderboardUpdate}
          reconnectCount={reconnectCount}
          matchResetCount={matchResetCount}
        />
      </div>

      <div className="match-grid">
        <CommentaryFeed balls={balls} />
        <FanChatPanel
          latestChatMessage={latestChatMessage}
          reconnectCount={reconnectCount}
          matchResetCount={matchResetCount}
        />
      </div>

      <AskMatchPanel />

      <section className="status-grid" aria-label="System connectivity status">
        <StatusCard
          title="REST API (/api/health)"
          value={apiStatus === 'ok' ? 'OK' : apiStatus === 'checking' ? 'Checking...' : 'Offline'}
          detail="Express REST service"
          tone={apiStatus === 'ok' ? 'success' : apiStatus === 'checking' ? 'neutral' : 'error'}
        />

        <StatusCard
          title="WebSocket (/ws)"
          value={connectionStatus}
          detail={`Live match stream • Last seq #${lastSeq}`}
          tone={
            connectionStatus === 'Connected'
              ? 'success'
              : connectionStatus === 'Reconnecting'
              ? 'neutral'
              : 'error'
          }
        />

        <StatusCard
          title="Account & Role"
          value={user?.role || 'FAN'}
          detail={`Signed in as ${user?.name}`}
          tone="success"
        />
      </section>
    </>
  );
}

function normalizePath(path) {
  if (!path || path === '/') return '/';
  return path.replace(/\/+$/, '') || '/';
}

function AppContent() {
  const [pathname, setPathname] = useState(() => normalizePath(window.location.pathname));
  const { isAuthenticated } = useAuth();
  const [healthOk, setHealthOk] = useState(false);

  useEffect(() => {
    fetchHealth()
      .then((d) => setHealthOk(d.status === 'ok'))
      .catch(() => setHealthOk(false));
  }, []);

  useEffect(() => {
    const onPopState = () => setPathname(normalizePath(window.location.pathname));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((nextPath) => {
    const normalized = normalizePath(nextPath);
    if (normalizePath(window.location.pathname) !== normalized) {
      window.history.pushState({}, '', normalized);
    }
    setPathname(normalized);
  }, []);

  useEffect(() => {
    if (isAuthenticated && (pathname === '/login' || pathname === '/signup')) {
      navigate('/');
    }
  }, [isAuthenticated, pathname, navigate]);

  let content;
  if (pathname === '/login') {
    content = <LoginPage onNavigate={navigate} />;
  } else if (pathname === '/signup') {
    content = <SignupPage onNavigate={navigate} />;
  } else {
    content = (
      <ProtectedRoute onUnauthenticated={() => navigate('/login')}>
        <MatchCentreDashboard />
      </ProtectedRoute>
    );
  }

  return (
    <Layout isLive={healthOk} onNavigate={navigate}>
      {content}
    </Layout>
  );
}

function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}

export default App;
