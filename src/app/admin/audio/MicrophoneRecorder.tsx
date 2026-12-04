'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';

import { AUDIO_UPLOAD_LIMIT, audioDurationLabel } from '../../../lib/meditation-format';
import styles from '../../mitglieder/members.module.css';

type Phase = 'idle' | 'requesting' | 'recording' | 'paused' | 'preparing' | 'review' | 'saving';

type Capture = {
  recorder: MediaRecorder;
  chunks: Blob[];
  size: number;
  elapsed: number;
  activeSince: number | null;
};

type RecordedAudio = { id: string; file: File; url: string; seconds: number; retry: boolean };

function capturedTime(capture: Capture) {
  return capture.elapsed + (capture.activeSince === null ? 0 : performance.now() - capture.activeSince);
}

function releaseMicrophone(capture: Capture) {
  for (const track of capture.recorder.stream.getTracks()) track.stop();
}

function microphoneError(error: unknown) {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError') return 'Die Mikrofonfreigabe fehlt. Erlaube den Zugriff im Browser und versuche es erneut.';
    if (error.name === 'NotFoundError') return 'Es wurde kein Mikrofon gefunden. Schliesse ein Mikrofon an und versuche es erneut.';
    if (error.name === 'NotReadableError') return 'Das Mikrofon ist gerade nicht verfügbar. Prüfe, ob es von einer anderen App verwendet wird.';
  }
  return 'Die Aufnahme konnte nicht gestartet werden.';
}

export default function MicrophoneRecorder({ children }: { children: ReactNode }) {
  const capture = useRef<Capture | null>(null);
  const preview = useRef<string | null>(null);
  const alive = useRef(false);
  const allowNavigation = useRef(false);
  const [phase, setPhase] = useState<Phase>('idle');
  const [voiceFilter, setVoiceFilter] = useState(true);
  const [seconds, setSeconds] = useState(0);
  const [notice, setNotice] = useState('');
  const [recording, setRecording] = useState<RecordedAudio | null>(null);

  function endCapture(active: Capture) {
    if (active.recorder.state === 'inactive') return;
    active.elapsed = capturedTime(active);
    active.activeSince = null;
    setPhase('preparing');
    active.recorder.stop();
    releaseMicrophone(active);
  }

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      const active = capture.current;
      capture.current = null;
      if (active) {
        if (active.recorder.state !== 'inactive') active.recorder.stop();
        releaseMicrophone(active);
      }
      if (preview.current) URL.revokeObjectURL(preview.current);
    };
  }, []);

  useEffect(() => {
    if (phase !== 'recording') return;
    const timer = window.setInterval(() => {
      const active = capture.current;
      if (active) setSeconds(Math.floor(capturedTime(active) / 1000));
    }, 250);
    return () => window.clearInterval(timer);
  }, [phase]);

  useEffect(() => {
    if (!recording && !['recording', 'paused', 'preparing'].includes(phase)) return;
    const protect = (event: BeforeUnloadEvent) => {
      if (allowNavigation.current) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', protect);
    return () => window.removeEventListener('beforeunload', protect);
  }, [phase, recording]);

  async function start() {
    if (phase !== 'idle') return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setNotice('Dieser Browser unterstützt hier keine Mikrofonaufnahme. Nutze «Eigene Meditation hochladen» für eine vorhandene Datei.');
      return;
    }

    const mimeType = ['audio/webm;codecs=opus', 'audio/mp4;codecs=mp4a.40.2', 'audio/mp4']
      .find(type => MediaRecorder.isTypeSupported(type));
    if (!mimeType) {
      setNotice('Dieser Browser bietet kein passendes Aufnahmeformat. Nutze den Datei-Upload oder einen anderen Browser.');
      return;
    }

    setPhase('requesting');
    setNotice('');
    setSeconds(0);
    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: false,
        audio: {
          channelCount: { ideal: 1 },
          echoCancellation: voiceFilter,
          noiseSuppression: voiceFilter,
          autoGainControl: false
        }
      });
      if (!alive.current) {
        for (const track of stream.getTracks()) track.stop();
        return;
      }

      const recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 96000 });
      const active: Capture = { recorder, chunks: [], size: 0, elapsed: 0, activeSince: null };
      capture.current = active;

      recorder.ondataavailable = event => {
        if (capture.current !== active || !event.data.size) return;
        active.chunks.push(event.data);
        active.size += event.data.size;
        if (active.size >= AUDIO_UPLOAD_LIMIT - 512 * 1024 && recorder.state !== 'inactive') {
          endCapture(active);
          setNotice('Die Aufnahme wurde am Dateilimit beendet.');
        }
      };

      recorder.onstop = async () => {
        releaseMicrophone(active);
        if (!alive.current || capture.current !== active) return;
        capture.current = null;
        const elapsed = capturedTime(active);
        if (!active.size) {
          setPhase('idle');
          setNotice('Die Aufnahme war leer. Starte nochmals eine Aufnahme.');
          return;
        }

        setPhase('preparing');
        const isWebm = mimeType.startsWith('audio/webm');
        const type = isWebm ? 'audio/webm' : 'audio/mp4';
        const raw = new Blob(active.chunks, { type });
        active.chunks.length = 0;
        let ready = raw;
        if (isWebm && raw.size <= AUDIO_UPLOAD_LIMIT) {
          try {
            const { fixWebmDuration } = await import('@fix-webm-duration/fix');
            ready = await fixWebmDuration(raw, Math.max(1, elapsed), { logger: false });
          } catch {
            setNotice('Die Dauer konnte in der Vorschau nicht ergänzt werden.');
          }
        }
        if (!alive.current) return;

        const file = new File([ready], `runa-meditation.${isWebm ? 'webm' : 'm4a'}`, { type });
        const url = URL.createObjectURL(file);
        preview.current = url;
        const recordedSeconds = Math.max(1, Math.ceil(elapsed / 1000));
        setRecording({ id: crypto.randomUUID(), file, url, seconds: recordedSeconds, retry: false });
        setSeconds(recordedSeconds);
        setPhase('review');
        if (file.size > AUDIO_UPLOAD_LIMIT) {
          setNotice('Die Aufnahme ist zu gross zum Speichern. Du kannst sie als Datei herunterladen.');
        }
      };

      recorder.onerror = () => {
        if (capture.current !== active) return;
        capture.current = null;
        releaseMicrophone(active);
        setPhase('idle');
        setNotice('Die Mikrofonaufnahme wurde unterbrochen. Prüfe das Mikrofon und starte erneut.');
      };

      recorder.start(1000);
      active.activeSince = performance.now();
      setPhase('recording');
    } catch (error) {
      capture.current = null;
      for (const track of stream?.getTracks() ?? []) track.stop();
      if (!alive.current) return;
      setPhase('idle');
      setNotice(microphoneError(error));
    }
  }

  function pauseOrResume() {
    const active = capture.current;
    if (!active) return;
    if (active.recorder.state === 'recording') {
      active.elapsed = capturedTime(active);
      active.activeSince = null;
      active.recorder.pause();
      setPhase('paused');
    } else if (active.recorder.state === 'paused') {
      active.recorder.resume();
      active.activeSince = performance.now();
      setPhase('recording');
    }
  }

  function discard() {
    if (!recording || !window.confirm('Diese ungespeicherte Aufnahme verwerfen?')) return;
    URL.revokeObjectURL(recording.url);
    preview.current = null;
    setRecording(null);
    setPhase('idle');
    setSeconds(0);
    setNotice('');
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!recording || phase !== 'review' || recording.file.size > AUDIO_UPLOAD_LIMIT) return;
    const form = new FormData(event.currentTarget);
    form.set('id', recording.id);
    form.set('audio', recording.file);
    form.set('recordedSeconds', String(recording.seconds));
    if (recording.retry) form.set('operation', 'retry');
    setNotice('');
    setPhase('saving');

    try {
      const response = await fetch('/admin/audio/hochladen', { method: 'POST', body: form });
      const destination = response.url ? new URL(response.url) : null;
      const status = destination?.searchParams.get('meldung');
      if (response.ok && destination?.origin === window.location.origin && destination.pathname === '/admin/audio' && status === 'entwurf') {
        allowNavigation.current = true;
        window.location.replace(destination.pathname + destination.search + '#audio-' + recording.id);
        return;
      }
      if (status === 'upload-fortsetzen') {
        setRecording({ ...recording, retry: true });
        setNotice('Der Entwurf ist angelegt. Speichere die Aufnahme nochmals, um die Übertragung fortzusetzen.');
      } else if (response.status === 403) {
        setNotice('Der Upload wurde abgewiesen. Lade die Aufnahme als Datei herunter und prüfe deine Anmeldung im Adminbereich.');
      } else if (status === 'upload-ungueltig') {
        setNotice('Die Aufnahme konnte nicht gespeichert werden. Lade sie als Datei herunter oder versuche eine neue Aufnahme.');
      } else {
        setNotice('Das Speichern konnte nicht bestätigt werden. Versuche es erneut oder lade die Aufnahme als Datei herunter.');
      }
    } catch {
      setNotice('Die Verbindung wurde unterbrochen. Die Aufnahme ist hier noch verfügbar. Versuche das Speichern erneut.');
    }
    setPhase('review');
  }

  return (
    <section className={styles.profile} aria-labelledby="microphone-heading">
      <h2 id="microphone-heading">Meditation aufnehmen</h2>
      <p>Höre die Aufnahme an und speichere sie anschliessend als Entwurf.</p>

      <fieldset className={styles.microphoneSettings} disabled={phase !== 'idle'}>
        <legend>Mikrofonmodus</legend>
        <label><input type="radio" name="microphoneMode" checked={voiceFilter} onChange={() => setVoiceFilter(true)} /> Stimme mit Geräuschunterdrückung</label>
        <label><input type="radio" name="microphoneMode" checked={!voiceFilter} onChange={() => setVoiceFilter(false)} /> Klang und Umgebung</label>
      </fieldset>

      <div className={styles.materialActions}>
        {phase === 'idle' && <button type="button" className={styles.primary} onClick={start}>Aufnahme starten</button>}
        {phase === 'requesting' && <p role="status">Warte auf die Mikrofonfreigabe …</p>}
        {(phase === 'recording' || phase === 'paused') && (
          <>
            <strong>{phase === 'paused' ? 'Pausiert' : 'Aufnahme läuft'} · {audioDurationLabel(seconds)}</strong>
            <button type="button" className={styles.secondary} onClick={pauseOrResume}>
              {phase === 'paused' ? 'Aufnahme fortsetzen' : 'Aufnahme pausieren'}
            </button>
            <button type="button" className={styles.primary} onClick={() => { if (capture.current) endCapture(capture.current); }}>Aufnahme stoppen</button>
          </>
        )}
        {phase === 'preparing' && <p role="status">Die Hörvorschau wird vorbereitet …</p>}
      </div>

      {notice && <p className={styles.notice} role="status">{notice}</p>}
      {recording && (
        <>
          <div className={styles.audioControls}>
            <h3>Hörvorschau · {audioDurationLabel(seconds)}</h3>
            <audio controls preload="metadata" src={recording.url} className={styles.audioPlayer} aria-label="Eigene Aufnahme anhören" />
            <div className={styles.materialActions}>
              <a href={recording.url} download={recording.file.name}>Aufnahme herunterladen</a>
              <button type="button" className={styles.secondary} onClick={discard} disabled={phase === 'saving'}>Aufnahme verwerfen</button>
            </div>
          </div>
          <form onSubmit={save} className={styles.microphoneDraft}>
            {children}
            <button type="submit" className={styles.primary} disabled={phase === 'saving' || recording.file.size > AUDIO_UPLOAD_LIMIT}>
              {phase === 'saving' ? 'Wird gespeichert …' : recording.retry ? 'Übertragung fortsetzen' : 'Aufnahme als Entwurf speichern'}
            </button>
          </form>
        </>
      )}
    </section>
  );
}
