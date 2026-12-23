"use client";
import { useRef, useState } from "react";
import styles from "./gallery.module.css";

type Photo = { src: string; caption?: string | null };

export default function PhotoGrid({title, photos}: {title: string; photos: Photo[]}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLAnchorElement>(null);
  const [index, setIndex] = useState(0);
  const move = (step: number) => setIndex(i => (i + step + photos.length) % photos.length);
  const label = (i: number) => photos[i]?.caption || title + ": фото " + (i + 1);
  return <>
    <div className={styles.grid}>
      {photos.map(({src, caption}, i) => <figure key={src + i}>
        <a href={src} aria-haspopup="dialog" onClick={e => {
          const modal = dialog.current;
          if (!modal?.showModal || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          e.preventDefault();
          opener.current = e.currentTarget;
          setIndex(i);
          modal.showModal();
        }}>
          <img src={src} alt={label(i)} loading={i ? "lazy" : "eager"}/>
        </a>
        {caption && <figcaption>{caption}</figcaption>}
      </figure>)}
    </div>
    <dialog className={styles.viewer} ref={dialog} aria-label={title}
      onClose={() => opener.current?.focus({preventScroll:true})}
      onClick={e => {if (e.target === e.currentTarget) e.currentTarget.close();}}
      onKeyDown={e => {
        if (e.key === "ArrowLeft") move(-1);
        if (e.key === "ArrowRight") move(1);
      }}>
      <div className={styles.tools}>
        <span aria-live="polite">{index + 1} / {photos.length}</span>
        <button type="button" onClick={() => dialog.current?.close()}>Закрыть ×</button>
      </div>
      <img src={photos[index]?.src} alt={label(index)}/>
      <div className={styles.tools}>
        {photos.length > 1 && <button type="button" aria-label="Предыдущее фото" onClick={() => move(-1)}>←</button>}
        <span aria-live="polite">{photos[index]?.caption}</span>
        {photos.length > 1 && <button type="button" aria-label="Следующее фото" onClick={() => move(1)}>→</button>}
      </div>
    </dialog>
  </>;
}
