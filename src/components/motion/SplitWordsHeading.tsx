"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useReducedMotion } from "motion/react";

gsap.registerPlugin(ScrollTrigger);

export function SplitWordsHeading({
  text,
  as: Tag = "h1",
  className,
  y = 14,
  duration = 0.45,
  stagger = 0.04,
}: {
  text: string;
  as?: "h1" | "h2" | "h3";
  className?: string;
  y?: number;
  duration?: number;
  stagger?: number;
}) {
  const ref = useRef<HTMLHeadingElement | null>(null);
  const reduced = useReducedMotion();
  const words = text.trim().split(/\s+/).filter(Boolean);

  useEffect(() => {
    if (reduced || !ref.current) return;
    const ctx = gsap.context(() => {
      const els = ref.current?.querySelectorAll("[data-word]");
      if (!els?.length) return;
      gsap.from(els, {
        y,
        opacity: 0,
        duration,
        stagger,
        ease: "power3.out",
        clearProps: "transform",
        scrollTrigger: {
          trigger: ref.current,
          start: "top 90%",
          once: true,
        },
      });
    }, ref);
    return () => ctx.revert();
  }, [text, reduced, y, duration, stagger]);

  return (
    <Tag
      ref={ref}
      aria-label={text}
      className={className}
      data-vk-reveal="words"
    >
      {words.map((word, index) => (
        <span
          key={`${word}-${index}`}
          data-word=""
          aria-hidden="true"
          className="inline-block will-change-transform"
        >
          {word}
          {index < words.length - 1 ? "\u00A0" : ""}
        </span>
      ))}
    </Tag>
  );
}

