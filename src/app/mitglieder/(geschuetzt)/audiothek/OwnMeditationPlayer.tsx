'use client';

import { useEffect, useRef, useState } from 'react';
import { audioDurationLabel } from '../../../../lib/meditation-format';
import styles from '../../members.module.css';

const speeds = [0.75, 1, 1.25, 1.5, 2];
const sleepOptions = [0, 5, 10, 15, 30, 60];

export default function OwnMeditationPlayer({
  id, title, start, duration, savePosition, onComplete
}: {
  id: string;
  title: string;
  start: number;
  duration: number | null;
  savePosition: (seconds: number) => void;
  onComplete?: () => void;
}) {
  const audio = useRef<HTMLAudioElement>(null);
  const position = useRef(start);
  const dirty = useRef(false);
  const lastSaved = useRef(0);
  const saveRef = useRef(savePosition);
  const startedAt = useRef(start);
  const deadline = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [speed, setSpeed] = useState(1);
  const [sleep, setSleep] = useState(0);

  useEffect(() => { saveRef.current = savePosition; }, [savePosition]);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
    if (dirty.current) saveRef.current(position.current);
  }, []);

  function save() {
    lastSaved.current = Date.now();
    dirty.current = false;
    saveRef.current(position.current);
  }

  function pauseIfDue() {
    if (!deadline.current || Date.now() < deadline.current) return;
    audio.current?.pause();
    deadline.current = 0;
    setSleep(0);
  }

  function setSleepTimer(minutes: number) {
    if (timer.current) clearTimeout(timer.current);
    setSleep(minutes);
    deadline.current = minutes ? Date.now() + minutes * 60000 : 0;
    timer.current = minutes ? setTimeout(pauseIfDue, minutes * 60000) : null;
  }

  return (
    <section className={styles.audioControls} aria-label={`Player für ${title}`}>
      <audio
        ref={audio}
        controls
        autoPlay
        preload="metadata"
        className={styles.audioPlayer}
        aria-label={title}
        src={`/mitglieder/audiothek/${id}/audio`}
        onLoadedMetadata={event => {
          const element = event.currentTarget;
          if (startedAt.current > 0 && startedAt.current < element.duration - 1) {
            element.currentTime = startedAt.current;
          }
        }}
        onTimeUpdate={event => {
          if (event.currentTarget.ended) return;
          position.current = Math.floor(event.currentTarget.currentTime);
          dirty.current = true;
          pauseIfDue();
          if (Date.now() - lastSaved.current > 10000) save();
        }}
        onPause={event => {
          if (dirty.current && !event.currentTarget.ended) save();
        }}
        onEnded={() => { position.current = 0; save(); onComplete?.(); }}
      />
      <div className={styles.audioOptions}>
        <label>
          <span>Tempo</span>
          <select value={speed} onChange={event => {
            const next = Number(event.target.value);
            setSpeed(next);
            if (audio.current) audio.current.playbackRate = next;
          }}>
            {speeds.map(value => <option key={value} value={value}>{value}×</option>)}
          </select>
        </label>
        <label>
          <span>Einschlaftimer</span>
          <select value={sleep} onChange={event => setSleepTimer(Number(event.target.value))}>
            {sleepOptions.map(value => <option key={value} value={value}>{value ? `${value} Min.` : 'Aus'}</option>)}
          </select>
        </label>
        {startedAt.current > 0 && (
          <button type="button" className={styles.secondary} onClick={() => {
            if (audio.current) audio.current.currentTime = 0;
            position.current = 0;
            save();
          }}>
            Von Anfang an{duration ? ` · ${audioDurationLabel(duration)}` : ''}
          </button>
        )}
      </div>
    </section>
  );
}
