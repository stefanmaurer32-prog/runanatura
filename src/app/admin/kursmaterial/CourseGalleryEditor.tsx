'use client';

import { useState } from 'react';
import MediaPicker from '../../../components/MediaPicker';
import { courseGalleryLimit, courseLimits, type CourseGalleryImage } from '../../../lib/course-curriculum';
import styles from '../../mitglieder/members.module.css';

export default function CourseGalleryEditor({ images, onChange }: {
  images: CourseGalleryImage[];
  onChange: (images: CourseGalleryImage[]) => void;
}) {
  const [notice, setNotice] = useState('');
  const full = images.length >= courseGalleryLimit;

  function move(index: number, direction: -1 | 1) {
    const next = [...images];
    const target = index + direction;
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  }

  return <fieldset className={styles.courseOutlineEditor}>
    <legend>Bilder der Galerie</legend>
    <small>Wähle mindestens ein Bild und beschreibe, was darauf zu sehen ist.</small>
    {images.map((image, index) => <div key={image.url} className={styles.courseBlockEditor}>
      <img src={image.url} alt={image.alt} className={styles.courseBlockImage} loading="lazy" />
      <label>Bildbeschreibung {index + 1}
        <input required maxLength={courseLimits.title} value={image.alt}
          onChange={event => onChange(images.map((item, position) =>
            position === index ? { ...item, alt: event.target.value } : item))} />
      </label>
      <div className={styles.materialActions}>
        <button type="button" className={styles.secondary} disabled={index === 0} onClick={() => move(index, -1)}
          aria-label={`Bild ${index + 1} nach oben`}>Nach oben</button>
        <button type="button" className={styles.secondary} disabled={index === images.length - 1} onClick={() => move(index, 1)}
          aria-label={`Bild ${index + 1} nach unten`}>Nach unten</button>
        <button type="button" className={styles.secondary} onClick={() => {
          setNotice('');
          onChange(images.filter((_, position) => position !== index));
        }} aria-label={`Bild ${index + 1} aus der Galerie entfernen`}>Entfernen</button>
      </div>
    </div>)}
    {!full && <MediaPicker value="" onChange={(url, media) => {
      if (images.some(image => image.url === url)) {
        setNotice('Dieses Bild ist bereits in der Galerie.');
        return;
      }
      setNotice('');
      onChange([...images, { url, alt: (media?.title?.trim() ?? '').slice(0, courseLimits.title) }]);
    }} />}
    {full && <small>Die Galerie enthält die maximale Anzahl von {courseGalleryLimit} Bildern.</small>}
    {notice && <p role="status">{notice}</p>}
  </fieldset>;
}
