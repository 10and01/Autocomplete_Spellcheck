import React from 'react';

export default function EventWidget({ events }) {
  const list = (events || []).slice(-8).reverse();

  return (
    <div className="panel">
      <div className="panel-title">Realtime Events</div>
      {list.length === 0 ? (
        <div className="panel-empty">No events yet.</div>
      ) : (
        <div className="events">
          {list.map((event, index) => (
            <div key={`${event.ts}-${index}`} className={`event ${event.level}`}>
              <div className="event-message">{event.message}</div>
              <div className="event-meta">{new Date(event.ts).toLocaleTimeString()}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
