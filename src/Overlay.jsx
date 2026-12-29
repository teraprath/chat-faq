import { useEffect, useRef, useState } from 'react';
import { minTotal, pairKey, pickPair, total } from './pairing.js';
import { useTwitchChat } from './useTwitchChat.js';

const EMPTY = { players: [], pairs: {}, round: 0, current: null, open: true, visible: true };

export default function Overlay({ channel }) {
  const storageKey = `chat-faq-overlay-${channel}`;
  const [game, setGame] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (saved) return saved;
    } catch {
      // Ignore broken or blocked storage
    }
    const streamer = { id: channel, name: channel, active: true, base: 0, asked: 0, answered: 0, last: 0 };
    return { ...EMPTY, players: [streamer] };
  });
  const [reel, setReel] = useState(null);
  const gameRef = useRef(game);
  gameRef.current = game;
  const undo = useRef(null);
  const timer = useRef(null);

  useEffect(() => {
    document.body.classList.add('overlay-body');
    return () => clearInterval(timer.current);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(game));
    } catch {
      // Storage is optional
    }
  }, [game, storageKey]);

  // Adds a new player or brings a paused one back
  const join = (name) =>
    setGame((g) => {
      const old = g.players.find((p) => p.id === name);
      if (old?.active) return g;
      const min = minTotal(g.players);
      const player = old
        ? { ...old, active: true, last: g.round, base: old.base + Math.max(0, min - total(old)) }
        : { id: name, name, active: true, base: min, asked: 0, answered: 0, last: g.round };
      return { ...g, players: [...g.players.filter((p) => p.id !== name), player] };
    });

  const pause = (name) =>
    setGame((g) => ({ ...g, players: g.players.map((p) => (p.id === name ? { ...p, active: false } : p)) }));

  const spin = () => {
    if (timer.current) return;
    const { players, pairs, round } = gameRef.current;
    const result = pickPair(players, pairs, round + 1);
    if (!result) return;
    const names = players.filter((p) => p.active).map((p) => p.name);
    const random = () => names[Math.floor(Math.random() * names.length)];
    let ticks = 0;
    setGame((g) => ({ ...g, visible: true }));

    timer.current = setInterval(() => {
      ticks += 1;
      if (ticks < 30) {
        setReel([random(), random()]);
        return;
      }
      clearInterval(timer.current);
      timer.current = null;
      setReel(null);
      undo.current = gameRef.current;
      const { asker, answerer } = result;
      const key = pairKey(asker, answerer);
      setGame((g) => ({
        ...g,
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
    const before = undo.current;
    if (!before || timer.current) return;
    undo.current = null;
    setGame((g) => ({
      ...g,
      round: before.round,
      current: before.current,
      pairs: before.pairs,
      players: g.players.map((p) => {
        const old = before.players.find((o) => o.id === p.id);
        return old ? { ...p, asked: old.asked, answered: old.answered, last: old.last } : p;
      }),
    }));
  };

  const connected = useTwitchChat(channel, ({ user, text, isMod }) => {
    const [command, argument = ''] = text.toLowerCase().split(/\s+/);
    const target = argument.replace('@', '');

    if (command === '!join' && gameRef.current.open) join(user);
    if (command === '!leave') pause(user);
    if (!isMod) return;

    if (command === '!spin') spin();
    if (command === '!undo') revert();
    if (command === '!add' && /^\w+$/.test(target)) join(target);
    if (command === '!remove') pause(target);
    if (command === '!open') setGame((g) => ({ ...g, open: true }));
    if (command === '!close') setGame((g) => ({ ...g, open: false }));
    if (command === '!hide') setGame((g) => ({ ...g, visible: false }));
    if (command === '!show') setGame((g) => ({ ...g, visible: true }));
    if (command === '!reset' && !timer.current) {
      undo.current = null;
      setGame((g) => ({
        ...g,
        round: 0,
        pairs: {},
        current: null,
        // Removes all chatters, only the streamer stays
        players: [{ id: channel, name: channel, active: true, base: 0, asked: 0, answered: 0, last: 0 }],
      }));
    }
  });

  if (!game.visible) return null;

  const pairShown = reel || game.current;
  const count = game.players.filter((p) => p.active).length;

  return (
    <div className="overlay">
      <div className="badge">
        <b>Chat FAQ</b>
        <span>{game.open ? 'Mitmachen mit !join' : 'Anmeldung geschlossen'}</span>
        <span>{count} dabei{!connected && ', Chat getrennt'}</span>
      </div>
      {pairShown && (
        <div className={reel ? 'duo spinning' : 'duo'}>
          <div className="bubble ask"><span>fragt</span><strong>{pairShown[0]}</strong></div>
          <div className="bubble answer"><span>antwortet</span><strong>{pairShown[1]}</strong></div>
        </div>
      )}
    </div>
  );
}
