import type { Metadata } from "next";
import Image from "next/image";
import LanaRadio from "./LanaRadio";

export const metadata: Metadata = {
  title: "lana / after hours",
  description: "For the woman who wears melancholy like diamonds.",
};

const CSS = `
.lana-page{--lana-cream:#f5ead9;--lana-rose:#d98a94;--lana-wine:#5b2333;--lana-ink:#1b1118;min-height:100vh;background:radial-gradient(1200px 650px at 18% -8%,#7a3a4d 0%,transparent 62%),radial-gradient(900px 600px at 92% 12%,#9b664f 0%,transparent 58%),linear-gradient(180deg,#2a1621 0%,#170e15 60%,#100a0f 100%);color:var(--lana-cream);font-family:Georgia,"Times New Roman",serif;overflow:hidden;position:relative}
.lana-page::before{content:"";position:fixed;inset:0;pointer-events:none;z-index:5;opacity:.16;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.55'/%3E%3C/svg%3E");mix-blend-mode:soft-light}
.lana-wrap{position:relative;z-index:1;width:min(1120px,calc(100% - 2rem));margin-inline:auto;padding-top:1.5rem}
.lana-top{display:flex;align-items:center;justify-content:space-between;gap:1rem;font-family:ui-sans-serif,system-ui,sans-serif;font-size:.68rem;letter-spacing:.28em;text-transform:uppercase;color:#e8c9c1}
.lana-mark{display:inline-flex;align-items:center;gap:.55rem}
.lana-mark::before{content:"";width:6px;height:6px;border-radius:999px;background:var(--lana-rose);box-shadow:0 0 12px var(--lana-rose)}
.lana-back{color:inherit;text-decoration:none;border-bottom:1px solid rgba(245,234,217,.35);padding-bottom:.15rem}
.lana-back:hover{color:#fff;border-color:#fff}
.lana-hero{position:relative;margin-top:1.5rem;min-height:clamp(320px,46vw,520px);border-radius:28px;overflow:hidden;border:1px solid rgba(245,234,217,.16);box-shadow:0 40px 100px -50px #000}
.lana-hero img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;filter:saturate(.78) contrast(1.04)}
.lana-hero::after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(20,8,14,.82) 0%,rgba(20,8,14,.28) 58%,rgba(20,8,14,.5) 100%),linear-gradient(0deg,rgba(20,8,14,.78),transparent 55%)}
.lana-hero-copy{position:absolute;z-index:1;inset-inline:clamp(1.25rem,5vw,3.5rem);bottom:clamp(1.5rem,5vw,3rem);max-width:640px}
.lana-kicker{margin:0 0 .8rem;font-family:ui-sans-serif,system-ui,sans-serif;font-size:.66rem;letter-spacing:.32em;text-transform:uppercase;color:#e8a9ad}
.lana-hero h1{margin:0;font-size:clamp(2.1rem,6vw,4.6rem);font-weight:400;line-height:.98;letter-spacing:-.035em;text-shadow:0 12px 40px rgba(0,0,0,.5)}
.lana-hero h1 em{font-style:italic;color:#f0b7b6}
.lana-hero p:last-child{margin:1rem 0 0;font-family:ui-sans-serif,system-ui,sans-serif;font-size:.82rem;line-height:1.6;color:#e9d7cd}
.lana-room{margin-top:1.25rem;border-radius:26px;border:1px solid rgba(245,234,217,.14);background:linear-gradient(145deg,rgba(245,234,217,.09),rgba(245,234,217,.02));box-shadow:inset 0 1px 0 rgba(255,255,255,.12),0 30px 70px -45px #000;padding:clamp(1rem,3vw,1.75rem)}
.lana-room-head{display:flex;align-items:flex-end;justify-content:space-between;gap:1rem;margin-bottom:1rem}
.lana-room h2{margin:0;font-size:clamp(1.5rem,3vw,2.2rem);font-weight:400;letter-spacing:-.02em}
.lana-room-head a{flex:none;font-family:ui-sans-serif,system-ui,sans-serif;font-size:.68rem;letter-spacing:.16em;text-transform:uppercase;color:#e8a9ad;text-decoration:none;border-bottom:1px solid rgba(232,169,173,.45);padding-bottom:.2rem}
.lana-room-head a:hover{color:#fff;border-color:#fff}
.lana-tracks{display:flex;flex-wrap:wrap;gap:.5rem;margin-bottom:1rem}
.lana-tracks button{padding:.45rem .9rem;border:1px solid rgba(245,234,217,.3);border-radius:999px;background:transparent;color:var(--lana-cream);font:500 .8rem/1.4 ui-sans-serif,system-ui,sans-serif;cursor:pointer}
.lana-tracks button:hover,.lana-tracks button:focus-visible{border-color:var(--lana-rose)}
.lana-tracks button[aria-pressed="true"]{background:#e8b6b5;border-color:#e8b6b5;color:var(--lana-ink)}
.lana-frame{position:relative;width:100%;aspect-ratio:16/9;border-radius:18px;overflow:hidden;background:#0a070a;box-shadow:0 18px 50px -24px #000}
.lana-frame iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
.lana-note{margin:.75rem 0 0;font-family:ui-sans-serif,system-ui,sans-serif;font-size:.68rem;color:rgba(245,234,217,.6);letter-spacing:.04em}
.lana-footer{max-width:1400px;margin-inline:auto}
.lana-footer img{display:block;width:100%;height:auto}
@media(max-width:720px){.lana-room-head{align-items:flex-start;flex-direction:column}.lana-hero h1{font-size:clamp(2rem,10vw,3.2rem)}}
`;

export default function LanaPage() {
  return (
    <main className="lana-page">
      <style>{CSS}</style>
      <div className="lana-wrap">
        <header className="lana-top">
          <span className="lana-mark">shh · lana</span>
          <a className="lana-back" href="/">← back to the meter</a>
        </header>

        <section className="lana-hero">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/lana/lana-hero.svg" alt="A faded motel at dusk under a rose-colored sky" />
          <div className="lana-hero-copy">
            <h1>For the woman who wears melancholy like <em>diamonds</em>.</h1>
            <p>Heaven in her eyes, tragedy on her lips. A goddess even the gods would write poetry for.</p>
          </div>
        </section>

        <LanaRadio />
      </div>

      <footer className="lana-footer">
        <Image src="/lana/rose-footer.png" alt="" width={2172} height={724} sizes="(max-width: 1400px) 100vw, 1400px" />
      </footer>
    </main>
  );
}
