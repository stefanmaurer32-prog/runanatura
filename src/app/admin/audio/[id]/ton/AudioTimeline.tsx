'use client';

import { useEffect, useRef } from 'react';
import { maxFadeSeconds, minimumClipSeconds, readClipDraft, timelineTime, type ClipDraft } from './audio-clip';
import type { RecordingWaveform } from './audio-processing';
import styles from './timeline.module.css';
import memberStyles from '../../../../mitglieder/members.module.css';

type TimelineProps = {
  waveform: RecordingWaveform;
  draft: ClipDraft;
  problem: string | null;
  position: number;
  disabled: boolean;
  onChange: (field: keyof ClipDraft, value: string) => void;
  onListen: () => void;
  onReset: () => void;
};

export default function AudioTimeline({
  waveform, draft, problem, position, disabled, onChange, onListen, onReset
}: TimelineProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { duration, peaks } = waveform;
  const { start, end } = readClipDraft(draft);
  const cutoff = end ?? duration;
  const startAt = Number.isFinite(start) ? Math.max(0, Math.min(start, duration)) : 0;
  const endAt = Number.isFinite(cutoff) ? Math.max(0, Math.min(cutoff, duration)) : duration;
  const sliderEnd = Math.ceil(duration * 100) / 100;
  const latestStart = Math.floor(Math.max(0, endAt - minimumClipSeconds) * 100) / 100;
  const earliestEnd = Math.min(sliderEnd, Math.ceil((startAt + minimumClipSeconds) * 100) / 100);
  const played = Math.max(0, Math.min(position / duration, 1));

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext('2d');
    if (!element || !context) return;
    const { width, height } = element;
    const mid = height / 2;
    const cell = width / peaks.length;
    const selectionX = width * startAt / duration;
    const endX = width * endAt / duration;

    context.clearRect(0, 0, width, height);
    if (endX > selectionX) {
      context.fillStyle = '#e2ead9';
      context.fillRect(selectionX, 0, endX - selectionX, height);
    }
    for (let index = 0; index < peaks.length; index++) {
      const { min, max } = peaks[index];
      const x = index * cell;
      const top = mid - max * mid * 0.92;
      const bottom = mid - min * mid * 0.92;
      context.fillStyle = x + cell / 2 >= selectionX && x + cell / 2 <= endX ? '#3d5732' : '#a1ac96';
      context.fillRect(x, top, Math.max(1, cell - 1), Math.max(2, bottom - top));
    }
    if (endX > selectionX) {
      context.fillStyle = '#465d34';
      context.fillRect(selectionX, 0, 2, height);
      context.fillRect(Math.min(width - 2, endX), 0, 2, height);
    }
  }, [duration, endAt, peaks, startAt]);

  return (
    <fieldset className={styles.timeline} disabled={disabled}>
      <legend>Ausschnitt und Blenden</legend>
      <div className={styles.waveform} aria-hidden="true">
        <canvas ref={canvas} width={1200} height={180}/>
        <span className={styles.playhead} style={{ left: `${played * 99.5}%` }}/>
      </div>
      <div className={styles.ruler} aria-hidden="true">
        {[0, 0.25, 0.5, 0.75, 1].map(mark => <span key={mark}>{timelineTime(mark * duration)}</span>)}
      </div>

      <div className={styles.edges}>
        <div>
          <label>Schnittstart (Sekunden)
            <input type="number" value={draft.start} min={0} max={duration} step="0.01"
              onChange={event => onChange('start', event.target.value)}/>
          </label>
          <input type="range" aria-label="Schnittstart verschieben" aria-valuetext={timelineTime(startAt, true)}
            min={0} max={sliderEnd} step="0.01" value={startAt}
            onChange={event => onChange('start', String(Math.min(event.target.valueAsNumber, latestStart)))}/>
        </div>
        <div>
          <label>Schnittende (Sekunden)
            <input type="number" value={draft.end} min={0} max={sliderEnd} step="0.01" placeholder={duration.toFixed(2)}
              onChange={event => onChange('end', event.target.value)}/>
          </label>
          <input type="range" aria-label="Schnittende verschieben" aria-valuetext={timelineTime(endAt, true)}
            min={0} max={sliderEnd} step="0.01" value={end === null ? sliderEnd : endAt}
            onChange={event => {
              const position = Math.max(event.target.valueAsNumber, earliestEnd);
              onChange('end', position >= sliderEnd ? '' : String(position));
            }}/>
        </div>
        <label>Einblenden (Sekunden)
          <input type="number" value={draft.fadeIn} min={0} max={maxFadeSeconds} step="0.1"
            onChange={event => onChange('fadeIn', event.target.value)}/>
        </label>
        <label>Ausblenden (Sekunden)
          <input type="number" value={draft.fadeOut} min={0} max={maxFadeSeconds} step="0.1"
            onChange={event => onChange('fadeOut', event.target.value)}/>
        </label>
      </div>

      {problem ? <p className={memberStyles.notice} role="status">{problem}</p> : (
        <p className={styles.duration}>Ausschnitt {timelineTime(startAt, true)}–{timelineTime(endAt, true)}
          {' · '}{timelineTime(endAt - startAt, true)} Dauer</p>
      )}
      <div className={memberStyles.materialActions}>
        <button type="button" className={memberStyles.secondary} disabled={Boolean(problem)} onClick={onListen}>Ausschnitt im Original anhören</button>
        <button type="button" className={memberStyles.secondary} onClick={onReset}>Schnitt und Blenden zurücksetzen</button>
      </div>
    </fieldset>
  );
}
