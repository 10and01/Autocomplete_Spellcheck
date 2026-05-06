export function createAppClient({ url, onSnapshot, onUpdate, onEvent, onStatus }) {
  const socket = new WebSocket(url);

  socket.onopen = () => {
    onStatus?.('connected');
  };

  socket.onclose = () => {
    onStatus?.('disconnected');
  };

  socket.onerror = () => {
    onStatus?.('error');
  };

  socket.onmessage = (event) => {
    let message;
    try {
      message = JSON.parse(event.data);
    } catch {
      return;
    }

    if (message.type === 'storage/snapshot') {
      onSnapshot?.(message.snapshot);
    }

    if (message.type === 'storage/update') {
      onUpdate?.(message.update);
    }

    if (message.type === 'event') {
      onEvent?.(message.event);
    }
  };

  return {
    send(payload) {
      if (socket.readyState === 1) {
        socket.send(JSON.stringify(payload));
      }
    },
    dispose() {
      socket.close();
    }
  };
}
