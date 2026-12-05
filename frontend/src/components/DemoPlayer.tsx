import { useEffect, useMemo, useRef, useState } from "react";
import { Download, ExternalLink, Play, TriangleAlert } from "lucide-react";

interface Chapter {
  at: number;
  title: string;
}

/**
 * Where the demo files live. In a build, this resolves from the location of the script itself (../demo/ next to assets/),
 * so the video keeps playing when the site is served from a sub-path, without a trailing slash, from an IPFS gateway,
 * a Cloudflare / GitHub / Netlify page or a plain folder. Only the dev server falls back to the Vite base.
 */
function resolveBase(): string {
  try {
    const here: string = import.meta.url;
    if (!import.meta.env.DEV && here.startsWith("http")) return new URL("../demo/", here).href;
  } catch {
    /* fall through */
  }
  return new URL(`${import.meta.env.BASE_URL}demo/`, document.baseURI).href;
}

/** An optional hosted copy (VITE_DEMO_URL): a YouTube / Vimeo / Loom link, or a direct video file. */
function embedFor(raw: string | undefined): { kind: "iframe" | "file"; src: string } | null {
  const url = raw?.trim();
  if (!url) return null;
  const yt = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{6,})/i);
  if (yt) return { kind: "iframe", src: `https://www.youtube-nocookie.com/embed/${yt[1]}?rel=0` };
  const vimeo = url.match(/vimeo\.com\/(?:video\/)?(\d+)/i);
  if (vimeo) return { kind: "iframe", src: `https://player.vimeo.com/video/${vimeo[1]}` };
  const loom = url.match(/loom\.com\/(?:share|embed)\/([\w]+)/i);
  if (loom) return { kind: "iframe", src: `https://www.loom.com/embed/${loom[1]}` };
  return { kind: "file", src: url };
}

const fmt = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;

/**
 * The recorded walkthrough (frontend/tests/e2e/demo-video.mjs: the real app and the real contract on the mock chain, with
 * captions in the picture). Plays from this site's own files (or from VITE_DEMO_URL); the chapter list jumps to a moment,
 * the captions are also offered as a text track, and if the browser or the host cannot play the file the player says so
 * and offers the file itself.
 */
export function DemoPlayer({ chapters = true }: { chapters?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  const base = useMemo(resolveBase, []);
  const hosted = useMemo(() => embedFor(import.meta.env.VITE_DEMO_URL as string | undefined), []);
  const [list, setList] = useState<Chapter[]>([]);
  const [now, setNow] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!chapters || hosted?.kind === "iframe") return;
    let alive = true;
    fetch(`${base}chapters.json`)
      .then((r) => (r.ok ? r.json() : []))
      .then((c: Chapter[]) => alive && setList(Array.isArray(c) ? c : []))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [chapters, base, hosted]);
  const active = list.reduce((acc, c, i) => (c.at <= now + 0.3 ? i : acc), -1);
  const mp4 = hosted?.kind === "file" ? hosted.src : `${base}leash-walkthrough.mp4`;
  const webm = `${base}leash-walkthrough.webm`;

  if (hosted?.kind === "iframe") {
    return (
      <div className="demo" data-testid="demo-player">
        <div className="demo__frame">
          <iframe src={hosted.src} title="Leash walkthrough" allow="accelerometer; autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen loading="lazy" referrerPolicy="strict-origin-when-cross-origin" />
        </div>
      </div>
    );
  }

  return (
    <div className="demo" data-testid="demo-player">
      <div className="demo__main">
        <div className="demo__frame">
          <video
            ref={ref}
            className="demo__video"
            controls
            preload="metadata"
            playsInline
            poster={`${base}leash-walkthrough.jpg`}
            onTimeUpdate={(e) => setNow(e.currentTarget.currentTime)}
            onError={() => setFailed(true)}
            data-testid="demo-video"
          >
            <source src={mp4} type="video/mp4" onError={() => undefined} />
            {hosted?.kind !== "file" && <source src={webm} type="video/webm" onError={() => setFailed(true)} />}
            <track kind="captions" src={`${base}leash-walkthrough.vtt`} srcLang="en" label="English" />
          </video>
          {failed && (
            <div className="demo__fallback" role="alert">
              <TriangleAlert size={20} aria-hidden />
              <p>This browser or host could not play the video inline. Open the file directly instead.</p>
              <div className="demo__fallback-actions">
                <a href={mp4} target="_blank" rel="noreferrer">
                  <ExternalLink size={14} aria-hidden /> Open MP4
                </a>
                <a href={mp4} download>
                  <Download size={14} aria-hidden /> Download
                </a>
              </div>
            </div>
          )}
        </div>
        <p className="demo__links">
          <a href={`${base}index.html`} target="_blank" rel="noreferrer">
            <ExternalLink size={13} aria-hidden /> Standalone player
          </a>
          <a href={mp4} download>
            <Download size={13} aria-hidden /> Download MP4
          </a>
        </p>
      </div>
      {list.length > 0 && (
        <ol className="demo__chapters" aria-label="Chapters">
          {list.map((c, i) => (
            <li key={c.at}>
              <button
                type="button"
                className={i === active ? "is-active" : undefined}
                onClick={() => {
                  const v = ref.current;
                  if (!v) return;
                  v.currentTime = c.at;
                  void v.play();
                }}
              >
                <span className="mono">{fmt(c.at)}</span>
                <span>{c.title}</span>
                <Play size={12} aria-hidden />
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
