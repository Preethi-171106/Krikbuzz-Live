import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { askMatchQuestion } from '../services/askService';

export function AskMatchPanel() {
  const { token } = useAuth();
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleAsk(e) {
    e.preventDefault();
    const trimmed = question.trim();
    if (!trimmed) return;

    setError('');
    setLoading(true);
    try {
      const answer = await askMatchQuestion({ matchId: 'demo', token, question: trimmed });
      setHistory((prev) => [
        ...prev,
        { id: Date.now(), question: trimmed, answer },
      ]);
      setQuestion('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="panel-card" aria-label="Ask the Match AI Assistant">
      <div className="panel-card__header">
        <div>
          <h2 className="panel-card__title">Ask the Match</h2>
          <p className="panel-card__subtitle">
            Grounded AI assistant using live PostgreSQL match data
          </p>
        </div>
        <span className="badge badge--success">Gemini AI</span>
      </div>

      {error && (
        <div className="form-alert" role="alert">
          {error}
        </div>
      )}

      <div className="ask-history">
        {history.length === 0 ? (
          <p className="status-card__detail">
            Ask a question like &ldquo;What is the current score?&rdquo; or &ldquo;Who has scored the
            most runs?&rdquo;
          </p>
        ) : (
          history.map((item) => (
            <div key={item.id} className="ask-item">
              <div className="ask-item__q">
                <span className="ask-item__tag">You</span>
                <span>{item.question}</span>
              </div>
              <div className="ask-item__a">
                <span className="ask-item__tag ask-item__tag--ai">AI</span>
                <span>{item.answer}</span>
              </div>
            </div>
          ))
        )}
        {loading && <p className="status-card__detail">Analyzing match data...</p>}
      </div>

      <form className="chat-form" onSubmit={handleAsk}>
        <input
          type="text"
          className="form-input"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about score, batters, bowlers, or recent overs..."
          maxLength={400}
          disabled={loading}
        />
        <button type="submit" className="btn btn--primary" disabled={loading || !question.trim()}>
          {loading ? 'Asking...' : 'Ask'}
        </button>
      </form>
    </section>
  );
}
