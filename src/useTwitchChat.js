import { useEffect, useRef, useState } from 'react';

// Reads a Twitch chat anonymously (no login needed) and reports every message
export function useTwitchChat(channel, onMessage) {
  const [connected, setConnected] = useState(false);
  const callback = useRef(onMessage);
  callback.current = onMessage;

  useEffect(() => {
    if (!channel) return undefined;
    let ws;
    let retry;
    let closed = false;

    const connect = () => {
      ws = new WebSocket('wss://irc-ws.chat.twitch.tv:443');
      ws.onopen = () => {
        ws.send('CAP REQ :twitch.tv/tags');
        ws.send(`NICK justinfan${Math.floor(Math.random() * 90000) + 10000}`);
        ws.send(`JOIN #${channel}`);
        setConnected(true);
      };
      ws.onmessage = (event) => {
        for (const line of event.data.split('\r\n')) {
          if (line.startsWith('PING')) ws.send('PONG :tmi.twitch.tv');
          const match = line.match(/^(?:@(\S+) )?:(\w+)!\S+ PRIVMSG #\S+ :(.*)$/);
          if (!match) continue;
          const [, tags = '', user, text] = match;
          const isMod = /badges=[^;]*broadcaster\//.test(tags) || /(^|;)mod=1(;|$)/.test(tags);
          callback.current({ user, text: text.trim(), isMod });
        }
      };
      // Reconnect automatically, the overlay runs unattended during the stream
      ws.onclose = () => {
        setConnected(false);
        if (!closed) retry = setTimeout(connect, 3000);
      };
    };
    connect();

    return () => {
      closed = true;
      clearTimeout(retry);
      ws.close();
    };
  }, [channel]);

  return connected;
}
