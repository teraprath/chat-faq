import { useEffect, useRef, useState } from 'react';

// Reads a Twitch chat anonymously (no login needed) and reports everyone who types !join
export function useTwitchJoin(channel, onJoin) {
  const [connected, setConnected] = useState(false);
  const callback = useRef(onJoin);
  callback.current = onJoin;

  useEffect(() => {
    if (!channel) return undefined;
    const ws = new WebSocket('wss://irc-ws.chat.twitch.tv:443');

    ws.onopen = () => {
      ws.send(`NICK justinfan${Math.floor(Math.random() * 90000) + 10000}`);
      ws.send(`JOIN #${channel}`);
      setConnected(true);
    };
    ws.onmessage = (event) => {
      for (const line of event.data.split('\r\n')) {
        if (line.startsWith('PING')) ws.send('PONG :tmi.twitch.tv');
        const match = line.match(/:(\w+)!\S+ PRIVMSG #\S+ :!join\b/i);
        if (match) callback.current(match[1]);
      }
    };
    ws.onclose = () => setConnected(false);

    return () => ws.close();
  }, [channel]);

  return connected;
}
