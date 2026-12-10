# Voice and video calls

1:1 calls inside a conversation. Audio and video go browser to browser (WebRTC), or through a TURN relay when a
direct path is blocked. The server only passes the signals; nothing is recorded or stored.

## How a call goes

1. Either person taps the call buttons in the header of an open conversation (Messages page, reached from a task's "Message Buyer" link or the conversation list). The buttons are always shown so that calls can be found, but they are disabled, with a hint, unless the other person is online, and the
   server only allows a call when **both people have already sent a message** in that conversation.
2. The browser asks for the microphone (and camera) *before* ringing, so a refusal never rings the other person.
3. The realtime server (`server/lib/calls.js`) marks both people busy (in Redis, so it holds across instances) and
   rings the callee. 30 seconds without an answer is a missed call, with a notification in the bell. A callee who is
   offline gets the notification at once. Someone already on a call is "busy".
4. After "accept", the caller sends the offer, the callee answers, and both send ICE candidates
   (`call:offer`, `call:answer`, `call:ice`). Only the two people in the call can signal in it.
5. Either side hangs up (`call:end`). Closing the last tab ends the call for the other person.
6. The audio-only toggle switches the camera track off and on without renegotiating.

## STUN and TURN

`GET /api/v1/calls/ice` returns STUN servers and, if configured, a TURN server with a username that expires in an
hour and a password derived from `TURN_SECRET` (coturn's `use-auth-secret` mode). The secret never leaves the server.

Web app environment:

| Variable | Meaning |
|---|---|
| `STUN_URLS` | Comma-separated, default `stun:stun.l.google.com:19302` |
| `TURN_URLS` | For example `turn:turn.example.com:3478?transport=udp,turns:turn.example.com:5349` |
| `TURN_SECRET` | Same value as `static-auth-secret` in coturn |

Run coturn on the VPS with `deploy/coturn/turnserver.conf` (change the realm, secret and external IP, open the ports
in it). Without TURN settings only STUN is used, and calls can fail between some mobile networks.

## Not verified

Everything above is tested with fakes and real sockets, but not with real browsers and networks: a call between
mobile data and Wi-Fi, and a call that has to go through TURN, were not tried. Test both on real phones before
relying on it, and watch the relay's bandwidth.
