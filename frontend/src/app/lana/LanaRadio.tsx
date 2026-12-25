"use client";

import { useState } from "react";

const tracks = [
  { id: "ZFWC4SiZBao", title: "Ultraviolence", playlist: "RDZFWC4SiZBao" },
  { id: "OTm67027slI", title: "Without You (Live at Amoeba)" },
];

export default function LanaRadio() {
  const [track, setTrack] = useState(tracks[0]);
  const list = track.playlist ? `&list=${track.playlist}` : "";
  const watchUrl = `https://www.youtube.com/watch?v=${track.id}${list}`;
  const embedUrl = `https://www.youtube-nocookie.com/embed/${track.id}?autoplay=1&mute=1&playsinline=1&rel=0${list}`;

  return (
    <section className="lana-room" aria-labelledby="lana-radio-title">
      <div className="lana-room-head">
        <div>
          <p className="lana-kicker">now playing</p>
          <h2 id="lana-radio-title">The radio edit</h2>
        </div>
        <a href={watchUrl} target="_blank" rel="noreferrer" aria-label={`Open ${track.title} on YouTube`}>
          open on youtube ↗
        </a>
      </div>
      <div className="lana-tracks" role="group" aria-label="Choose a track">
        {tracks.map((item) => (
          <button key={item.id} type="button" aria-pressed={track.id === item.id} aria-controls="lana-player" onClick={() => setTrack(item)}>
            {item.title}
          </button>
        ))}
      </div>
      <div className="lana-frame" id="lana-player">
        <iframe
          key={track.id}
          src={embedUrl}
          title={`Lana Del Rey — ${track.title}`}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>
      <p className="lana-note">Autoplay starts muted — tap the player for sound.</p>
    </section>
  );
}
