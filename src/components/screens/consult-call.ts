'use client';

import { useEffect, useState } from 'react';

type CallDescription = { type: 'offer' | 'answer'; sdp: string };
type CallIce = { candidate: string; sdpMid: string | null; sdpMLineIndex: number | null };
type CallSignal = {
  method?: string;
  offer?: CallDescription | null;
  answer?: CallDescription | null;
  caregiverCandidates?: CallIce[];
  vetCandidates?: CallIce[];
};

const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };

async function readSignal(roomId: string) {
  const response = await fetch(`/api/consult/rooms/${encodeURIComponent(roomId)}/call`, { cache: 'no-store' });
  if (!response.ok) return null;
  return (await response.json()) as CallSignal;
}

async function sendSignal(roomId: string, body: unknown) {
  await fetch(`/api/consult/rooms/${encodeURIComponent(roomId)}/call`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }).catch(() => undefined);
}

export function useConsultMethod(roomId: string) {
  const [method, setMethod] = useState('');
  useEffect(() => {
    if (!roomId) return;
    let stop = false;
    const pull = () => {
      void readSignal(roomId).then((signal) => {
        if (!stop && signal?.method) setMethod(signal.method);
      });
    };
    pull();
    const timer = window.setInterval(pull, 1000);
    return () => {
      stop = true;
      window.clearInterval(timer);
    };
  }, [roomId]);
  return method;
}

export function useConsultCall(roomId: string, role: 'caregiver' | 'vet', active: boolean) {
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);

  useEffect(() => {
    if (!roomId || !active) return;
    let cancel = false;
    let timer = 0;
    const remote = new MediaStream();
    const pc = new RTCPeerConnection(ICE);
    const applied = new Set<string>();
    let published = false;
    const queued: RTCIceCandidateInit[] = [];
    const publish = (candidate: RTCIceCandidateInit) => {
      void sendSignal(roomId, { kind: 'candidate', candidate });
    };
    const flush = () => {
      published = true;
      queued.splice(0).forEach(publish);
    };
    pc.ontrack = (event) => {
      const tracks = event.streams[0]?.getTracks() ?? [event.track];
      tracks.forEach((track) => {
        if (!remote.getTracks().includes(track)) remote.addTrack(track);
      });
      if (!cancel) setRemoteStream(new MediaStream(remote.getTracks()));
    };
    pc.onicecandidate = (event) => {
      if (!event.candidate) return;
      const payload = event.candidate.toJSON();
      if (!published) {
        queued.push(payload);
        return;
      }
      publish(payload);
    };

    const pull = async () => {
      const signal = await readSignal(roomId);
      if (cancel || !signal || pc.connectionState === 'closed') return;
      if (role === 'caregiver' && signal.answer?.sdp && !pc.currentRemoteDescription) {
        await pc.setRemoteDescription(signal.answer).catch(() => undefined);
      }
      if (role === 'vet' && signal.offer?.sdp && !pc.currentRemoteDescription) {
        await pc.setRemoteDescription(signal.offer).catch(() => undefined);
        if (!pc.localDescription && pc.remoteDescription) {
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await sendSignal(roomId, { kind: 'answer', description: pc.localDescription });
          flush();
        }
      }
      const incoming = role === 'caregiver' ? signal.vetCandidates : signal.caregiverCandidates;
      if (!pc.remoteDescription || !incoming) return;
      for (const item of incoming) {
        if (applied.has(item.candidate)) continue;
        applied.add(item.candidate);
        await pc.addIceCandidate(item).catch(() => undefined);
      }
    };

    void (async () => {
      try {
        const media = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        if (cancel) {
          media.getTracks().forEach((track) => track.stop());
          return;
        }
        setLocalStream(media);
        media.getTracks().forEach((track) => pc.addTrack(track, media));
      } catch {
        if (pc.getTransceivers().length === 0) {
          pc.addTransceiver('video', { direction: 'recvonly' });
          pc.addTransceiver('audio', { direction: 'recvonly' });
        }
      }
      if (cancel) return;
      if (role === 'caregiver') {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await sendSignal(roomId, { kind: 'offer', description: pc.localDescription });
        flush();
      }
      if (cancel) return;
      await pull();
      timer = window.setInterval(() => {
        void pull().catch(() => undefined);
      }, 700);
    })().catch(() => undefined);

    return () => {
      cancel = true;
      window.clearInterval(timer);
      pc.close();
      setLocalStream((current) => {
        current?.getTracks().forEach((track) => track.stop());
        return null;
      });
      setRemoteStream(null);
    };
  }, [roomId, role, active]);

  return { localStream, remoteStream };
}
