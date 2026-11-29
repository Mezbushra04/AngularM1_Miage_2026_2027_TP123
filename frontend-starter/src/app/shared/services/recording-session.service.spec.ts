import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { RecorderService } from '../audio/recorder.service';
import { JamService } from './jam.service';
import { MAX_RECORDING_SECONDS, RecordingSessionService } from './recording-session.service';
import { RecordingService } from './recording.service';

describe('RecordingSessionService', () => {
  let session: RecordingSessionService;
  let recorder: { start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn>; supported: boolean; elapsed: ReturnType<typeof import('@angular/core').signal<number>> };
  let api: { upload: ReturnType<typeof vi.fn> };
  const clip = { blob: new Blob(['son']), durationSec: 30, mimeType: 'audio/webm' };

  beforeEach(async () => {
    vi.useFakeTimers();
    const { signal } = await import('@angular/core');
    recorder = { start: vi.fn(() => true), stop: vi.fn(async () => clip), supported: true, elapsed: signal(0) };
    api = { upload: vi.fn(() => of({})) };
    TestBed.configureTestingModule({
      providers: [
        { provide: RecorderService, useValue: recorder },
        { provide: RecordingService, useValue: api },
      ],
    });
    session = TestBed.inject(RecordingSessionService);
  });

  afterEach(() => vi.useRealTimers());

  it('démarre l\'enregistrement', () => {
    session.toggle();
    expect(session.status()).toBe('recording');
    expect(recorder.start).toHaveBeenCalled();
  });

  it('prévient si le navigateur ne peut pas enregistrer', () => {
    recorder.start.mockReturnValue(false);
    session.toggle();

    expect(session.status()).toBe('idle');
    expect(session.message()?.kind).toBe('error');
  });

  it('terminer envoie l\'enregistrement avec un titre automatique, sans partenaire', async () => {
    session.start();
    await session.finish();

    const [sentClip, title, shareWith] = api.upload.mock.calls[0];
    expect(sentClip).toBe(clip);
    expect(title).toMatch(/^Jam du \d{2}\/\d{2} à \d{2}:\d{2}$/);
    expect(shareWith).toBeNull();
    expect(session.status()).toBe('idle');
    expect(session.message()).toEqual({ text: 'Enregistrement sauvegardé.', kind: 'ok' });
  });

  it('partage avec le partenaire du jam, nommé dans le titre et le message', async () => {
    TestBed.inject(JamService).partner.set({ id: 'u9', name: 'Léa' });
    session.start();
    await session.finish();

    const [, title, shareWith] = api.upload.mock.calls[0];
    expect(title).toContain('avec Léa');
    expect(shareWith).toBe('u9');
    expect(session.message()?.text).toContain('partagé avec Léa');
  });

  it('ne partage pas si la case est décochée', async () => {
    TestBed.inject(JamService).partner.set({ id: 'u9', name: 'Léa' });
    session.shareWithPartner.set(false);
    session.start();
    await session.finish();

    expect(api.upload.mock.calls[0][2]).toBeNull();
    expect(session.message()?.text).toBe('Enregistrement sauvegardé.');
  });

  it('partage encore avec le partenaire parti avant la fin de l\'enregistrement', async () => {
    const jam = TestBed.inject(JamService);
    jam.partner.set({ id: 'u9', name: 'Léa' });
    session.start();
    jam.partner.set(null);
    await session.finish();

    expect(api.upload.mock.calls[0][2]).toBe('u9');
  });

  it('un enregistrement vide n\'est pas envoyé', async () => {
    recorder.stop.mockResolvedValue({ ...clip, blob: new Blob([]) });
    session.start();
    await session.finish();

    expect(api.upload).not.toHaveBeenCalled();
    expect(session.status()).toBe('idle');
    expect(session.message()?.kind).toBe('error');
  });

  it('affiche l\'erreur du serveur si l\'envoi échoue', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    api.upload.mockReturnValue(throwError(() => ({ error: { message: 'Format audio non accepté' } })));
    session.start();
    await session.finish();

    expect(session.status()).toBe('idle');
    expect(session.message()).toEqual({ text: 'Format audio non accepté', kind: 'error' });
  });

  it('s\'arrête tout seul à la durée maximale', async () => {
    session.start();
    vi.advanceTimersByTime(MAX_RECORDING_SECONDS * 1000 + 10);
    await vi.advanceTimersByTimeAsync(0);

    expect(recorder.stop).toHaveBeenCalled();
    expect(api.upload).toHaveBeenCalled();
  });

  it('le message disparaît après quelques secondes', async () => {
    session.start();
    await session.finish();
    expect(session.message()).not.toBeNull();

    vi.advanceTimersByTime(9000);
    expect(session.message()).toBeNull();
  });

  it('ne termine pas deux fois et ne redémarre pas pendant la sauvegarde', async () => {
    session.start();
    const done = session.finish();
    await session.finish();
    session.toggle();
    await done;

    expect(recorder.stop).toHaveBeenCalledTimes(1);
  });
});
