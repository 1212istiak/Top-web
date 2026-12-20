import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties, type ElementType } from "react";
import { useLang } from "@/hooks/use-lang";
import { prefersReducedMotion, useMotionProfile } from "@/lib/motion";

type Props = {
  text: string;
  as?: ElementType;
  className?: string;
  style?: CSSProperties;
  /** "right": fade in + slide from the left to its place. "down": fade in + slide down. */
  variant?: "right" | "down";
  /** wait this long (ms) before the first piece appears */
  delay?: number;
  /** gap between pieces in ms; shrinks automatically for long text */
  step?: number;
};

// English text arrives one letter at a time. Bengali arrives one word at a
// time, because cutting a Bengali word into separate letters breaks the joined
// letter shapes. The animation re-runs whenever the language or text changes.
export function AnimatedText({
  text,
  as: Tag = "span",
  className,
  style,
  variant = "right",
  delay = 0,
  step = 32,
}: Props) {
  const [lang] = useLang();
  const profile = useMotionProfile();
  const rootRef = useRef<HTMLElement | null>(null);
  const [shown, setShown] = useState(false);
  const reduce = prefersReducedMotion();
  const byWord = lang === "bn";
  const animKey = `${lang}:${text}`;

  const words = useMemo(() => text.split(/\s+/).filter(Boolean), [text]);
  const units = byWord ? words.length : text.replace(/\s+/g, "").length;
  // keep the whole reveal under about a second, however long the text is
  const gap = Math.max(8, Math.min(byWord ? step * 3 : step, 900 / Math.max(units, 1)));

  useEffect(() => {
    setShown(false);
    const el = rootRef.current;
    if (!el || reduce || typeof IntersectionObserver === "undefined") {
      setShown(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setShown(true);
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [animKey, reduce]);

  let counter = 0;
  const unitStyle = (): CSSProperties => ({ ["--i" as string]: counter++ });

  return (
    <Tag
      ref={rootRef as never}
      key={animKey}
      aria-label={text}
      className={`tvr-anim ${shown ? "tvr-shown" : ""} ${className ?? ""}`}
      data-variant={variant}
      style={{
        ...style,
        ["--tvr-speed" as string]: profile.speed,
        ["--tvr-dist" as string]: profile.distance,
        ["--tvr-step" as string]: `${gap}ms`,
        ["--tvr-base" as string]: `${delay}ms`,
      }}
    >
      <span aria-hidden="true">
        {words.map((word, wi) => (
          <Fragment key={wi}>
          <span className="tvr-word">
            {byWord ? (
              <span className="tvr-unit" style={unitStyle()}>
                {word}
              </span>
            ) : (
              Array.from(word).map((ch, ci) => (
                <span key={ci} className="tvr-unit" style={unitStyle()}>
                  {ch}
                </span>
              ))
            )}
          </span>
          {/* the space lives outside the word box, or the inline-block swallows it */}
          {wi < words.length - 1 ? " " : null}
          </Fragment>
        ))}
      </span>
    </Tag>
  );
}
