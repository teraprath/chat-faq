import { useEffect, useRef, useState } from 'react';
import { minTotal, pairKey, pickPair, total } from './pairing.js';
import { useTwitchChat } from './useTwitchChat.js';

const STORAGE_KEY = 'chat-faq';
const EMPTY = { players: [], pairs: {}, round: 0, current: null };

const load = () => {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || EMPTY;
  } catch {
    return EMPTY;
  }
};

export default function App() {
  const [game, setGame] = useState(load);
  const [undo, setUndo] = useState(null);
  const [reel, setReel] = useState(null);
  const [name, setName] = useState('');
  // The channel survives a page reload, so the chat connects again on its own
  const [channel, setChannel] = useState(() => {
    try {
      return localStorage.getItem(`${STORAGE_KEY}-channel`) || '';
    } catch {
      return '';
    }
  });
  const [channelInput, setChannelInput] = useState(channel);
  const [joinOpen, setJoinOpen] = useState(true);
  const timer = useRef(null);
  const { players, round, current } = game;
  const activeCount = players.filter((p) => p.active).length;
  const spinning = reel !== null;

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(game));
    } catch {
      // Storage is optional, the game also works without it
    }
  }, [game]);

  useEffect(() => {
    try {
      localStorage.setItem(`${STORAGE_KEY}-channel`, channel);
    } catch {
      // Storage is optional
    }
  }, [channel]);

  useEffect(() => () => clearInterval(timer.current), []);

  const addPlayer = (raw, isStreamer = false) => {
    const clean = raw.trim();
    if (!clean) return;
    setGame((g) => {
      const old = g.players.find((p) => p.name.toLowerCase() === clean.toLowerCase());
      if (old) {
        if (old.active) return g;
        // A paused player joins again, starting at the current minimum
        const base = old.base + Math.max(0, minTotal(g.players) - total(old));
        return {
          ...g,
          players: g.players.map((p) => (p.id === old.id ? { ...p, active: true, base, last: g.round } : p)),
        };
      }
      const player = {
        id: crypto.randomUUID(), name: clean, isStreamer, active: true,
        base: minTotal(g.players), asked: 0, answered: 0, last: g.round,
      };
      return { ...g, players: [...g.players, player] };
    });
  };

  const connected = useTwitchChat(channel, ({ user, text }) => {
    if (joinOpen && /^!join\b/i.test(text)) addPlayer(user);
  });

  const toggle = (id) =>
    setGame((g) => ({
      ...g,
      players: g.players.map((p) => {
        if (p.id !== id) return p;
        // Returning players start at the current minimum again
        const base = p.active ? p.base : p.base + Math.max(0, minTotal(g.players) - total(p));
        return { ...p, active: !p.active, base, last: g.round };
      }),
    }));

  const remove = (id) => {
    setUndo(null);
    setGame((g) => ({ ...g, players: g.players.filter((p) => p.id !== id) }));
  };

  const spin = () => {
    const result = pickPair(players, game.pairs, round + 1);
    if (!result) return;
    const names = players.filter((p) => p.active).map((p) => p.name);
    const random = () => names[Math.floor(Math.random() * names.length)];
    let ticks = 0;

    timer.current = setInterval(() => {
      ticks += 1;
      if (ticks < 25) {
        setReel([random(), random()]);
        return;
      }
      clearInterval(timer.current);
      setReel(null);
      setUndo(game);
      const { asker, answerer } = result;
      const key = pairKey(asker, answerer);
      setGame((g) => ({
        round: g.round + 1,
        current: [asker.name, answerer.name],
        pairs: { ...g.pairs, [key]: (g.pairs[key] || 0) + 1 },
        players: g.players.map((p) => {
          if (p.id === asker.id) return { ...p, asked: p.asked + 1, last: g.round + 1 };
          if (p.id === answerer.id) return { ...p, answered: p.answered + 1, last: g.round + 1 };
          return p;
        }),
      }));
    }, 90);
  };

  // Reverts the last spin, but keeps players who joined in the meantime
  const revert = () => {
    setGame((g) => ({
      ...undo,
      players: g.players.map((p) => {
        const old = undo.players.find((o) => o.id === p.id);
        return old ? { ...p, asked: old.asked, answered: old.answered, last: old.last } : p;
      }),
    }));
    setUndo(null);
  };

  const reset = () => {
    if (!window.confirm('Wirklich alle Teilnehmer und die Statistik löschen?')) return;
    setUndo(null);
    // Removes all chatters, only the streamer stays
    setGame((g) => ({
      ...EMPTY,
      players: g.players
        .filter((p) => p.isStreamer)
        .map((p) => ({ ...p, active: true, base: 0, asked: 0, answered: 0, last: 0 })),
    }));
  };

  const submit = (event) => {
    event.preventDefault();
    addPlayer(name, !players.some((p) => p.isStreamer));
    setName('');
  };

  const [asker, answerer] = reel || current || ['?', '?'];
  const hasStreamer = players.some((p) => p.isStreamer);

  return (
    <main>
      <h1>Chat FAQ</h1>

      <section className={spinning ? 'stage spinning' : 'stage'} aria-live="polite">
        <div className="bubble ask"><span>fragt</span><strong>{asker}</strong></div>
        <div className="bubble answer"><span>antwortet</span><strong>{answerer}</strong></div>
      </section>

      <div className="controls">
        <button className="spin" onClick={spin} disabled={spinning || activeCount < 2}>
          {spinning ? 'Dreht…' : 'Drehen'}
        </button>
        <button onClick={revert} disabled={!undo || spinning}>Letzte Runde zurücknehmen</button>
        <button onClick={reset} disabled={spinning}>Alles zurücksetzen</button>
      </div>
      <p className="hint">{activeCount < 2 ? 'Mindestens 2 aktive Teilnehmer nötig.' : `Runde ${round}`}</p>

      <section className="panel">
        <h2>Teilnehmer ({activeCount})</h2>
        <form onSubmit={submit}>
          <input value={name} onChange={(e) => setName(e.target.value)} disabled={spinning}
            placeholder={hasStreamer ? 'Name eines Chatters' : 'Zuerst: Name des Streamers'} />
          <button>Hinzufügen</button>
        </form>
        <form onSubmit={(e) => { e.preventDefault(); setChannel(channelInput.trim().toLowerCase().replace(/\/+$/, '').split('/').pop().replace(/^[#@]/, '')); }}>
          <input value={channelInput} onChange={(e) => setChannelInput(e.target.value)}
            placeholder="Twitch-Kanal für !join" />
          <button>Verbinden</button>
        </form>
        {channel && (
          <label>
            <input type="checkbox" checked={joinOpen} onChange={(e) => setJoinOpen(e.target.checked)} />
            {connected ? `Verbunden mit ${channel}. Anmeldung per !join offen` : 'Nicht verbunden'}
          </label>
        )}

        <ul>
          {players.map((p) => (
            <li key={p.id} className={p.active ? '' : 'paused'}>
              <b>{p.name}{p.isStreamer && ' 🎙️'}</b>
              <small>{p.asked}× gefragt, {p.answered}× geantwortet</small>
              <button onClick={() => toggle(p.id)} disabled={spinning}>{p.active ? 'Pause' : 'Zurück'}</button>
              <button onClick={() => remove(p.id)} disabled={spinning} aria-label={`${p.name} entfernen`}>✕</button>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
