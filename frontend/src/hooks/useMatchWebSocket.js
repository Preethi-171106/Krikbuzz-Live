import { useEffect, useRef, useState } from 'react';
import env from '../config/env';

/**
 * Connects to /ws?matchId=<id>&since=<lastSeq>, replays missed balls,
 * subscribes to live deliveries, deduplicates by seq, and auto-reconnects.
 *
 * @param {string} matchId
 */
export function useMatchWebSocket(matchId = 'demo') {
  const [balls, setBalls] = useState([]);
  const [connectionStatus, setConnectionStatus] = useState('Reconnecting');
  const [lastSeq, setLastSeq] = useState(0);
  const [lastOverCompleted, setLastOverCompleted] = useState(null);
  const [leaderboardUpdate, setLeaderboardUpdate] = useState(null);
  const [latestChatMessage, setLatestChatMessage] = useState(null);
  const [reconnectCount, setReconnectCount] = useState(0);
  const [matchResetCount, setMatchResetCount] = useState(0);

  const lastSeqRef = useRef(0);
  const seenSeqRef = useRef(new Set());
  const retryDelayRef = useRef(2000);
  const hasConnectedRef = useRef(false);

  useEffect(() => {
    let isMounted = true;
    let socket = null;
    let reconnectTimer = null;

    lastSeqRef.current = 0;
    seenSeqRef.current = new Set();
    setBalls([]);
    setLastSeq(0);

    function connect() {
      if (!isMounted) return;

      const wsBase = env.wsUrl.split('?')[0];
      const url = `${wsBase}?matchId=${encodeURIComponent(matchId)}&since=${lastSeqRef.current}`;

      try {
        socket = new WebSocket(url);

        socket.onopen = () => {
          if (!isMounted) return;
          setConnectionStatus('Connected');
          retryDelayRef.current = 2000;
          if (hasConnectedRef.current) {
            setReconnectCount((c) => c + 1);
          }
          hasConnectedRef.current = true;
        };

        socket.onmessage = (event) => {
          if (!isMounted) return;
          try {
            const msg = JSON.parse(event.data);
            if (msg.type === 'ball' && msg.matchId === matchId && msg.ball) {
              const seq = Number(msg.seq);
              if (!Number.isFinite(seq) || seenSeqRef.current.has(seq)) {
                return;
              }
              seenSeqRef.current.add(seq);
              if (seq > lastSeqRef.current) {
                lastSeqRef.current = seq;
                setLastSeq(seq);
              }
              setBalls((prev) => [...prev, { ...msg.ball, seq }]);
            } else if (msg.type === 'over_completed' && msg.matchId === matchId) {
              setLastOverCompleted(msg);
            } else if (msg.type === 'leaderboard_update' && msg.matchId === matchId) {
              setLeaderboardUpdate(msg.leaderboard || []);
            } else if (msg.type === 'chat_message' && msg.matchId === matchId && msg.message) {
              setLatestChatMessage(msg.message);
            } else if (msg.type === 'commentary_update' && msg.matchId === matchId) {
              const targetSeq = Number(msg.seq);
              setBalls((prev) =>
                prev.map((b) => (b.seq === targetSeq ? { ...b, commentary: msg.commentary } : b))
              );
            } else if (msg.type === 'match_reset' && msg.matchId === matchId) {
              lastSeqRef.current = 0;
              seenSeqRef.current = new Set();
              setBalls([]);
              setLastSeq(0);
              setLastOverCompleted(null);
              setLeaderboardUpdate([]);
              setMatchResetCount((c) => c + 1);
            }
          } catch {
            // Ignore malformed messages
          }
        };

        socket.onclose = () => {
          if (!isMounted) {
            setConnectionStatus('Disconnected');
            return;
          }
          setConnectionStatus('Reconnecting');
          const delay = retryDelayRef.current;
          retryDelayRef.current = Math.min(delay + 1000, 5000);
          reconnectTimer = setTimeout(connect, delay);
        };

        socket.onerror = () => {
          if (socket && socket.readyState === WebSocket.OPEN) {
            socket.close();
          }
        };
      } catch {
        if (isMounted) {
          setConnectionStatus('Reconnecting');
          reconnectTimer = setTimeout(connect, retryDelayRef.current);
        }
      }
    }

    connect();

    return () => {
      isMounted = false;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
        socket.close();
      }
      setConnectionStatus('Disconnected');
    };
  }, [matchId]);

  const latestBall = balls.length > 0 ? balls[balls.length - 1] : null;

  return {
    balls,
    latestBall,
    lastSeq,
    connectionStatus,
    lastOverCompleted,
    leaderboardUpdate,
    latestChatMessage,
    reconnectCount,
    matchResetCount,
  };
}
