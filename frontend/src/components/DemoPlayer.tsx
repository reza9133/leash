import { useEffect, useRef, useState } from "react";
import { Play } from "lucide-react";

interface Chapter {
  at: number;
  title: string;
}

const base = `${import.meta.env.BASE_URL}demo/`;

const fmt = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;

/**
 * The recorded walkthrough (frontend/tests/e2e/demo-video.mjs: the real app and the real contract on the mock chain, with
 * captions in the picture). Plays from this site's own files; the chapter list jumps to a moment, and the captions are also
 * offered as a text track.
 */
export function DemoPlayer({ chapters = true }: { chapters?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [list, setList] = useState<Chapter[]>([]);
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!chapters) return;
    let alive = true;
    fetch(`${base}chapters.json`)
      .then((r) => (r.ok ? r.json() : []))
      .then((c: Chapter[]) => alive && setList(Array.isArray(c) ? c : []))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [chapters]);
  const active = list.reduce((acc, c, i) => (c.at <= now + 0.3 ? i : acc), -1);
  return (
    <div className="demo" data-testid="demo-player">
      <video ref={ref} className="demo__video" controls preload="metadata" playsInline poster={`${base}leash-walkthrough.jpg`} onTimeUpdate={(e) => setNow(e.currentTarget.currentTime)} data-testid="demo-video">
        <source src={`${base}leash-walkthrough.mp4`} type="video/mp4" />
        <source src={`${base}leash-walkthrough.webm`} type="video/webm" />
        <track kind="captions" src={`${base}leash-walkthrough.vtt`} srcLang="en" label="English" />
        Your browser cannot play this video. The walkthrough is a screen recording of the app; the documentation covers every step.
      </video>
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
