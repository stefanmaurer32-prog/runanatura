'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { SoundOption } from '../../../../../lib/sound-library';
import styles from '../../../../mitglieder/members.module.css';
import { uploadAudioDraft } from '../../audio-draft-upload';
import { clipProblem, initialClipDraft, PROCESSING_LIMIT_MINUTES, readClipDraft, type ClipDraft } from './audio-clip';
import { inspectRecording, processRecording, type AudioPreset, type RecordingWaveform } from './audio-processing';
import AudioTimeline from './AudioTimeline';
import StudioWork from './StudioWork';
import type { StudioState, StudioSettings } from './studio-state';

type Preview = { id: string; file: File; url: string; retry: boolean; trackId: string | null; localOnly: boolean };

export default function AudioProcessingForm({
  sourceUrl, sourceSeconds, sourceId, sourceVersion, sounds, inherited, workStates, children
}: {
  sourceUrl: string;
  sourceSeconds: number | null;
  sourceId: string;
  sourceVersion: string;
  sounds: SoundOption[];
  inherited: string | null;
  workStates: StudioState[] | null;
  children: ReactNode;
}) {
  const task = useRef<AbortController | null>(null);
  const allowNavigation = useRef(false);
  const previewUrl = useRef<string | null>(null);
  const originalPlayer = useRef<HTMLAudioElement>(null);
  const previewPlayer = useRef<HTMLAudioElement>(null);
  const sourceFile = useRef<Blob | null>(null);
  const musicInput = useRef<HTMLInputElement>(null);
  const excerptEnd = useRef<number | null>(null);

  const [preset, setPreset] = useState<AudioPreset>('voice');
  const [selected, setSelected] = useState('');
  const [music, setMusic] = useState<File | null>(null);
  const [musicLevel, setMusicLevel] = useState(12);
  const [sourceLevelDb, setSourceLevelDb] = useState(0);
  const [duckingDb, setDuckingDb] = useState(0);
  const [progress, setProgress] = useState<number | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [waveformError, setWaveformError] = useState('');
  const [waveform, setWaveform] = useState<RecordingWaveform | null>(null);
  const [position, setPosition] = useState(0);
  const [clipDraft, setClipDraft] = useState(initialClipDraft);

  const libraryTrack = sounds.find(track=>track.id===selected);
  const hasMusic = Boolean(music || libraryTrack);
  const sourceLevelLabel = preset === 'voice' && !inherited ? 'Stimmpegel' : 'Pegel der Originalaufnahme';
  const busy = progress !== null || saving || analyzing;
  const tooLong = (sourceSeconds ?? 0) > PROCESSING_LIMIT_MINUTES * 60;
  const clip = readClipDraft(clipDraft);
  const rangeProblem = waveform ? clipProblem(clip, waveform.duration) : null;
  const settings: StudioSettings = {
    clip_start: clip.start, clip_end: clip.end, fade_in: clip.fadeIn, fade_out: clip.fadeOut,
    preset, source_level_db: sourceLevelDb, music_level: musicLevel, ducking_db: duckingDb,
    music_track_id: libraryTrack?.id ?? null
  };
  const saveProblem = tooLong ? `Arbeitsstände sind für Aufnahmen bis ${PROCESSING_LIMIT_MINUTES} Minuten verfügbar.`
    : rangeProblem ?? (music ? 'Wähle die Musik aus der Klangbibliothek oder entferne die lokale Datei, um den Arbeitsstand zu speichern.' : null);

  useEffect(() => () => {
    task.current?.abort();
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
  }, []);

  useEffect(() => {
    if (!preview) return;
    function protect(event: BeforeUnloadEvent) {
      if (allowNavigation.current) return;
      event.preventDefault();
      event.returnValue = '';
    }
    window.addEventListener('beforeunload', protect);
    return () => window.removeEventListener('beforeunload', protect);
  }, [preview]);

  function clearPreview() {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    previewUrl.current = null;
    setPreview(null);
  }

  function removeLocalMusic() {
    if (musicInput.current) musicInput.current.value = '';
    setMusic(null);
    clearPreview();
  }

  function restoreWork(state: StudioState) {
    if (busy || tooLong || state.source_version !== sourceVersion) return 'Dieser Arbeitsstand gehört zu einer früheren Audiodatei.';
    originalPlayer.current?.pause();
    setError('');
    setWaveformError('');
    removeLocalMusic();
    setClipDraft({
      start: String(state.clip_start),
      end: state.clip_end === null ? '' : String(state.clip_end),
      fadeIn: String(state.fade_in),
      fadeOut: String(state.fade_out)
    });
    const track = sounds.find(item => item.id === state.music_track_id);
    setSelected(track?.id ?? '');
    setPreset(state.preset);
    setSourceLevelDb(state.source_level_db);
    setMusicLevel(state.music_level);
    setDuckingDb(state.ducking_db);
    if (!waveform && (state.clip_start > 0 || state.clip_end !== null || state.fade_in > 0 || state.fade_out > 0)) {
      void loadTimeline();
    }
    const opened = `«${state.name}» wurde geöffnet.`;
    return state.music_track_id && !track ? opened + ' Der bisherige Musiktitel ist derzeit nicht verfügbar.' : opened;
  }

  function changeClip(field?: keyof ClipDraft, value = '') {
    if (excerptEnd.current !== null) originalPlayer.current?.pause();
    setClipDraft(previous => field ? { ...previous, [field]: value } : initialClipDraft);
    setError('');
    clearPreview();
  }

  function updatePosition(player: HTMLAudioElement) {
    setPosition(player.currentTime);
    if (excerptEnd.current !== null && player.currentTime >= excerptEnd.current) {
      player.pause();
    }
  }

  async function listenToExcerpt() {
    const player = originalPlayer.current;
    if (!player || !waveform || rangeProblem || busy) return;
    setWaveformError('');
    try {
      player.currentTime = clip.start;
      excerptEnd.current = clip.end ?? waveform.duration;
      await player.play();
    } catch {
      excerptEnd.current = null;
      setWaveformError('Der Ausschnitt konnte gerade nicht abgespielt werden.');
    }
  }

  async function loadTimeline() {
    if (task.current || busy || tooLong) return;
    const controller = new AbortController();
    task.current = controller;
    setAnalyzing(true);
    setWaveformError('');
    try {
      const result = await inspectRecording(sourceUrl, sourceSeconds, controller.signal);
      controller.signal.throwIfAborted();
      sourceFile.current = result.file;
      setWaveform(result.waveform);
    } catch (problem) {
      if (!controller.signal.aborted) {
        setWaveformError(problem instanceof Error && !(problem instanceof DOMException)
          ? problem.message : 'Die Wellenform konnte nicht erstellt werden.');
      }
    } finally {
      if (task.current === controller) {
        task.current = null;
        setAnalyzing(false);
      }
    }
  }

  async function prepare() {
    if (task.current || busy || tooLong || rangeProblem) return;
    setError('');
    originalPlayer.current?.pause();
    previewPlayer.current?.pause();
    const controller = new AbortController();
    task.current = controller;
    setProgress(0);
    try {
      let background = music;
      if (libraryTrack && musicLevel>0) {
        const response=await fetch(`/admin/audio/klangbibliothek/${libraryTrack.id}/datei`,{cache:'no-store',signal:controller.signal});
        if (!response.ok) throw new Error('Die Klangdatei konnte nicht geladen werden.');
        background=new File([await response.blob()],libraryTrack.title);
      }
      const file = await processRecording({
        sourceUrl, sourceSeconds, sourceFile: sourceFile.current, clip, music:background,
        sourceLevelDb, musicLevel: musicLevel / 100, duckingDb, preset,
        signal: controller.signal, onProgress: setProgress
      });
      if (controller.signal.aborted) return;
      clearPreview();
      const url = URL.createObjectURL(file);
      previewUrl.current = url;
      setPreview({ id: crypto.randomUUID(), file, url, retry: false,
        trackId:libraryTrack && musicLevel>0?libraryTrack.id:null, localOnly:Boolean(music && musicLevel>0) });
    } catch (problem) {
      if (!controller.signal.aborted) {
        setError(problem instanceof Error && !(problem instanceof DOMException)
          ? problem.message : 'Die Aufnahme konnte im Browser nicht bearbeitet werden.');
      }
    } finally {
      if (task.current === controller) {
        task.current = null;
        setProgress(null);
      }
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!preview || preview.localOnly || saving || progress !== null) return;

    const form = new FormData(event.currentTarget);
    form.set('sourceEntry',sourceId);
    if (preview.trackId) form.set('soundTrack',preview.trackId);
    setError('');
    setSaving(true);
    try {
      const result = await uploadAudioDraft(form, preview);
      if (result.status === 'saved') {
        allowNavigation.current = true;
        window.location.replace(result.redirectTo);
        return;
      }
      if (result.status === 'retry') {
        setPreview({ ...preview, retry: true });
        setError('Der Entwurf ist angelegt. Setze den Upload mit derselben Vorschau fort.');
      } else if (result.status === 'license') {
        setError('Die Lizenzfreigabe hat sich geändert. Prüfe sie in der Klangbibliothek.');
      } else if (result.status === 'denied') {
        setError('Der Upload wurde abgewiesen. Lade die Vorschau als Datei herunter und prüfe deine Anmeldung.');
      } else {
        setError('Der Entwurf konnte nicht gespeichert werden. Die Vorschau steht weiter zum Herunterladen bereit.');
      }
    } catch {
      setError('Die Verbindung wurde unterbrochen. Du kannst den Upload erneut versuchen.');
    }
    setSaving(false);
  }

  return (
    <>
      <section className={styles.profile} aria-labelledby="source-heading">
        <h2 id="source-heading">Originalaufnahme</h2>
        <audio ref={originalPlayer} controls preload="metadata" src={sourceUrl} className={styles.audioPlayer}
          aria-label="Originalaufnahme anhören" onPlay={() => previewPlayer.current?.pause()}
          onTimeUpdate={event => updatePosition(event.currentTarget)} onPause={() => { excerptEnd.current = null; }}/>
        {!tooLong && (waveform ? (
          <AudioTimeline waveform={waveform} draft={clipDraft} position={position} problem={rangeProblem}
            disabled={busy} onChange={changeClip} onListen={listenToExcerpt} onReset={() => changeClip()}/>
        ) : (
          <div className={styles.materialActions}>
            <button type="button" className={styles.secondary} disabled={busy} onClick={loadTimeline}>
              {analyzing ? 'Wellenform wird geladen …' : 'Wellenform und Schnitt öffnen'}
            </button>
            {analyzing && <button type="button" className={styles.secondary} onClick={() => task.current?.abort()}>Abbrechen</button>}
          </div>
        ))}
        {waveformError && <p className={styles.notice} role="alert">{waveformError}</p>}
      </section>

      <section className={styles.profile} aria-labelledby="processing-heading">
        <h2 id="processing-heading">Bearbeitung</h2>
        <fieldset className={styles.microphoneSettings} disabled={busy || tooLong}>
          <legend>Aufnahmeart</legend>
          <label>
            <input type="radio" name="preset" checked={preset === 'voice'} onChange={() => { setPreset('voice'); clearPreview(); }} />
            Stimme · Pegel und tiefe Störgeräusche
          </label>
          <label>
            <input type="radio" name="preset" checked={preset === 'ambient'} onChange={() => { setPreset('ambient'); clearPreview(); }} />
            Klang und Umgebung · Pegel angleichen
          </label>
        </fieldset>

        <div className={styles.processingMusic}>
          <label>
            <span>{sourceLevelLabel} · {sourceLevelDb > 0 ? '+' : ''}{sourceLevelDb} dB</span>
            <input type="range" aria-label={sourceLevelLabel} aria-valuetext={`${sourceLevelDb} Dezibel`}
              min={-12} max={6} value={sourceLevelDb} disabled={busy || tooLong}
              onChange={event => { setSourceLevelDb(event.target.valueAsNumber); clearPreview(); }} />
          </label>
        </div>

        <div className={styles.processingMusic}>
          {inherited ? <p>Enthaltener Klang · {inherited}</p> : (
            <>
              <p><a href="/admin/audio/klangbibliothek">Klangbibliothek verwalten</a></p>
              <label>
                <span>Hintergrundmusik aus der Klangbibliothek</span>
                <select value={selected} disabled={busy || tooLong}
                  onChange={e=>{setSelected(e.target.value);setMusic(null);clearPreview();}}>
                  <option value="">Ohne Hintergrundmusik</option>
                  {sounds.map(track=><option key={track.id} value={track.id}>{track.title}{track.artist?` · ${track.artist}`:''} · {track.category}</option>)}
                </select>
              </label>
              {libraryTrack && (
                <>
                  <audio controls preload="none" className={styles.audioPlayer} src={`/admin/audio/klangbibliothek/${libraryTrack.id}/datei`}
                    aria-label="Ausgewählte Hintergrundmusik anhören"/>
                  {!libraryTrack.paid && <p>Dieser Titel ist für frei zugängliche Meditationen freigegeben.</p>}
                </>
              )}
              {!selected && <label>
                <span>Hintergrundmusik (optional)</span>
                <input ref={musicInput} type="file" accept=".mp3,.m4a,.wav,.ogg,.flac,.webm,audio/*" disabled={busy || tooLong}
                  onChange={event => { setMusic(event.target.files?.[0] ?? null); clearPreview(); }} />
              </label>}
              {music && <button type="button" className={styles.secondary} disabled={busy} onClick={removeLocalMusic}>Lokale Datei entfernen</button>}
              {!selected && <p>Lokale Dateien lassen sich als Vorschau mischen. Importiere den Titel für das Speichern in Runa Natura zuerst mit Lizenzangaben in die Klangbibliothek.</p>}
            </>
          )}
          {hasMusic && (
            <>
              <p>Kurze Musikstücke werden mit weichen Übergängen wiederholt.</p>
              <label>
                <span>Musiklautstärke · {musicLevel} %</span>
                <input type="range" min={0} max={35} value={musicLevel} disabled={busy || tooLong}
                  onChange={event => { setMusicLevel(event.target.valueAsNumber); clearPreview(); }} />
              </label>
              {preset === 'voice' && musicLevel > 0 && (
                <div className={styles.processingMusic}>
                  <label>Musik beim Sprechen absenken
                    <select value={duckingDb} disabled={busy || tooLong} aria-describedby="music-ducking-hint"
                      onChange={event => { setDuckingDb(Number(event.target.value)); clearPreview(); }}>
                      <option value={0}>Aus</option>
                      <option value={6}>Sanft · 6 dB</option>
                      <option value={10}>Mittel · 10 dB</option>
                      <option value={15}>Stark · 15 dB</option>
                    </select>
                  </label>
                  <p id="music-ducking-hint" className={styles.scriptHint}>
                    Die Musik wird bei höherem Stimmpegel leiser und kehrt in längeren Sprechpausen sanft zurück.
                  </p>
                </div>
              )}
            </>
          )}
        </div>

        <div className={styles.materialActions}>
          <button type="button" className={styles.primary} disabled={busy || tooLong || Boolean(rangeProblem)} onClick={prepare}>Vorschau erstellen</button>
          {progress !== null && (
            <>
              <progress value={progress} max={100} aria-label="Vorschau wird erstellt" />
              <button type="button" className={styles.secondary} onClick={() => task.current?.abort()}>Abbrechen</button>
            </>
          )}
        </div>
        {tooLong && <p>Die Tonbearbeitung ist für Aufnahmen bis {PROCESSING_LIMIT_MINUTES} Minuten verfügbar.</p>}
        {error && <p className={styles.notice} role="alert">{error}</p>}
      </section>

      <StudioWork entryId={sourceId} sourceVersion={sourceVersion} settings={settings} initialStates={workStates}
        disabled={busy} saveProblem={saveProblem} onRestore={restoreWork}/>

      {preview && (
        <section className={styles.profile} aria-labelledby="processed-heading">
          <h2 id="processed-heading">Bearbeitete Hörvorschau</h2>
          <audio ref={previewPlayer} controls preload="metadata" src={preview.url} className={styles.audioPlayer}
            aria-label="Bearbeitete Aufnahme anhören" onPlay={() => originalPlayer.current?.pause()} />
          <p><a href={preview.url} download={preview.file.name}>MP3 herunterladen</a></p>
          {preview.localOnly ? <p>Zum Speichern in Runa Natura wähle den Hintergrund aus der Klangbibliothek.</p> : <form onSubmit={save}>
            {children}
            <button type="submit" className={styles.primary} disabled={busy}>
              {saving ? 'Wird gespeichert …' : preview.retry ? 'Übertragung fortsetzen' : 'Als neuen Entwurf speichern'}
            </button>
          </form>}
        </section>
      )}
      <details className={styles.savedPreview}>
        <summary>Hinweise zum MP3-Encoder</summary>
        <p>Die Tonbearbeitung verwendet LAME und lamejs von Alex Zhukov und den Projektmitwirkenden. Der Encoder wird als separates, unverändertes Modul geladen.</p>
        <p className={styles.materialActions}>
          <a href="https://lame.sourceforge.io/" target="_blank" rel="noreferrer">LAME-Projekt</a>
          <a href="https://github.com/shijinyu/lamejs/tree/1fb0ef5fa177413107e2e107d054a9b994e3f79c" target="_blank" rel="noreferrer">Quellcode des Encoders</a>
          <a href="/lizenzen/lgpl-3.0.txt">LGPL 3.0</a>
          <a href="/lizenzen/gpl-3.0.txt">GPL 3.0</a>
        </p>
      </details>
    </>
  );
}
