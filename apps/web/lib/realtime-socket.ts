import { io, type Socket } from 'socket.io-client';
import { API_URL } from './api';

let accessToken: string | null = null;
let sharedSocket: Socket | null = null;

function socketAuth() {
  return accessToken ? { token: accessToken } : {};
}

export function setRealtimeAccessToken(token: string | null): void {
  if (accessToken === token) return;
  accessToken = token;
  if (!sharedSocket) return;

  sharedSocket.auth = socketAuth();
  if (sharedSocket.connected) {
    sharedSocket.disconnect();
  }
  if (token) {
    sharedSocket.connect();
  }
}

export function getRealtimeSocket(): Socket {
  if (!sharedSocket) {
    sharedSocket = io(API_URL, {
      autoConnect: false,
      auth: socketAuth(),
    });
  }
  if (accessToken && !sharedSocket.connected && !sharedSocket.active) {
    sharedSocket.connect();
  }
  return sharedSocket;
}
