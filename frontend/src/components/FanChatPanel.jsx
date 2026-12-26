import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { fetchChatHistory, sendChatMessage } from '../services/chatService';

function formatTime(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export function FanChatPanel({ latestChatMessage, reconnectCount = 0, matchResetCount = 0 }) {
  const { token, user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const listEndRef = useRef(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchChatHistory('demo', 50)
      .then((history) => {
        if (!active) return;
        if (matchResetCount > 0 && history.length === 0) {
          setMessages([]);
          return;
        }
        setMessages((prev) => {
          if (reconnectCount === 0) return history;
          const seen = new Set();
          const merged = [...prev, ...history].filter((m) => {
            if (seen.has(m.id)) return false;
            seen.add(m.id);
            return true;
          });
          return merged.sort((a, b) => a.id - b.id);
        });
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reconnectCount, matchResetCount]);

  useEffect(() => {
    if (!latestChatMessage) return;
    setMessages((prev) => {
      if (prev.some((m) => m.id === latestChatMessage.id)) return prev;
      return [...prev, latestChatMessage];
    });
  }, [latestChatMessage]);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  async function handleSend(e) {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;

    setError('');
    setSending(true);
    try {
      const saved = await sendChatMessage({ matchId: 'demo', token, text: trimmed });
      setMessages((prev) => (prev.some((m) => m.id === saved.id) ? prev : [...prev, saved]));
      setText('');
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="panel-card" aria-label="Live Fan Chat">
      <div className="panel-card__header">
        <div>
          <h2 className="panel-card__title">Live Fan Chat</h2>
          <p className="panel-card__subtitle">AI-moderated • Max 5 messages / 10s</p>
        </div>
        <span className="commentary-panel__count">{messages.length} msgs</span>
      </div>

      {error && (
        <div className="form-alert" role="alert">
          {error}
        </div>
      )}

      <div className="chat-messages" aria-live="polite">
        {loading ? (
          <p className="status-card__detail">Loading chat history...</p>
        ) : messages.length === 0 ? (
          <p className="status-card__detail">No messages yet. Cheer on your team!</p>
        ) : (
          messages.map((msg) => (
            <div key={msg.id} className="chat-msg">
              <div className="chat-msg__meta">
                <span className="chat-msg__sender">{msg.userName}</span>
                <span className="chat-msg__time">{formatTime(msg.createdAt)}</span>
              </div>
              <p className="chat-msg__text">{msg.text}</p>
            </div>
          ))
        )}
        <div ref={listEndRef} />
      </div>

      {user?.role === 'FAN' ? (
        <form className="chat-form" onSubmit={handleSend}>
          <input
            type="text"
            className="form-input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Share your reaction..."
            maxLength={500}
            disabled={sending}
          />
          <button type="submit" className="btn btn--primary" disabled={sending || !text.trim()}>
            {sending ? 'Sending...' : 'Send'}
          </button>
        </form>
      ) : (
        <p className="status-card__detail">Only FAN accounts can post in live fan chat.</p>
      )}
    </section>
  );
}
